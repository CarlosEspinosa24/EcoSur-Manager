import { Injectable } from '@nestjs/common';
import { Prisma, QuoteStatus } from '../../generated/prisma/client.js';
import { PrismaService, PrismaTx } from '../../prisma/prisma.service.js';
import { badRequest, conflict, notFound } from '../../common/errors.js';
import { paginate } from '../../common/dto/validators.js';
import {
  addDays,
  dateOnly,
  toZonedDateString,
  zonedRange,
} from '../../common/dates/business-time.js';
import { AuditService } from '../shared/audit.service.js';
import { FolioService } from '../shared/folio.service.js';
import { buildLines, BuiltLine, copyStoredLines, LineItemInputDto } from '../shared/line-items.js';
import { customerSnapshot } from '../shared/snapshots.js';
import { SettingsService } from '../settings/settings.service.js';
import { CreateQuoteDto, ListQuotesQueryDto, UpdateQuoteDto } from './quotes.dto.js';

const DETAIL_INCLUDE = {
  items: { orderBy: { position: 'asc' } },
  customer: true,
  sale: { select: { id: true, folio: true, status: true } },
  duplicatedFrom: { select: { id: true, folio: true } },
} satisfies Prisma.QuoteInclude;

/** Transiciones de estado permitidas. */
const TRANSITIONS: Record<QuoteStatus, QuoteStatus[]> = {
  DRAFT: ['SENT', 'CANCELLED'],
  SENT: ['ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED'],
  ACCEPTED: ['CANCELLED'],
  REJECTED: [],
  EXPIRED: [],
  CANCELLED: [],
};

const STATUS_LABEL: Record<QuoteStatus, string> = {
  DRAFT: 'borrador',
  SENT: 'enviada',
  ACCEPTED: 'aceptada',
  REJECTED: 'rechazada',
  EXPIRED: 'vencida',
  CANCELLED: 'cancelada',
};

@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly folios: FolioService,
    private readonly settings: SettingsService,
  ) {}

  async list(q: ListQuotesQueryDto) {
    const tz = await this.settings.timezone();
    await this.expireOverdue(tz);

    const where: Prisma.QuoteWhereInput = {};
    if (q.status) where.status = q.status;
    if (q.customerId) where.customerId = q.customerId;
    if (q.from || q.to) {
      const r = zonedRange(q.from ?? '2000-01-01', q.to ?? '2999-12-31', tz);
      where.createdAt = { gte: r.gte, lt: r.lt };
    }
    if (q.q) {
      where.OR = [
        { folio: { contains: q.q, mode: 'insensitive' } },
        { customer: { name: { contains: q.q, mode: 'insensitive' } } },
      ];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.quote.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          folio: true,
          status: true,
          total: true,
          currency: true,
          validUntil: true,
          createdAt: true,
          issuedAt: true,
          customer: { select: { id: true, name: true } },
          sale: { select: { id: true, folio: true } },
        },
        ...paginate(q),
      }),
      this.prisma.quote.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string) {
    await this.expireOverdue(await this.settings.timezone());
    const quote = await this.prisma.quote.findUnique({ where: { id }, include: DETAIL_INCLUDE });
    if (!quote) throw notFound('Cotización');
    return quote;
  }

  history(id: string) {
    return this.audit.history('Quote', id);
  }

  /**
   * Calcula importes con las mismas reglas que al guardar, sin escribir nada.
   * Así la app muestra totales en vivo sin duplicar la lógica de cálculo.
   */
  preview(items: LineItemInputDto[]) {
    return this.prisma.$transaction((tx) => buildLines(tx, items));
  }

  async create(dto: CreateQuoteDto, userId: string) {
    const settings = await this.settings.get();
    const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) throw notFound('Cliente');
    if (!customer.isActive) {
      throw badRequest('CUSTOMER_INACTIVE', 'El cliente está desactivado. Actívalo para cotizar.');
    }

    const today = toZonedDateString(new Date(), settings.timezone);
    const validUntil = dto.validUntil ?? addDays(today, settings.defaultQuoteValidityDays);
    if (validUntil < today) {
      throw badRequest('INVALID_VALIDITY', 'La vigencia no puede ser anterior a hoy.');
    }

    const quote = await this.prisma.$transaction(async (tx) => {
      const { lines, totals } = await buildLines(tx, dto.items ?? []);
      const folio = await this.folios.next(tx, 'QUOTE', settings.timezone);
      const created = await tx.quote.create({
        data: {
          folio,
          customerId: customer.id,
          currency: settings.currency,
          validUntil: dateOnly(validUntil),
          notes: dto.notes,
          terms: dto.terms !== undefined ? dto.terms : settings.defaultQuoteTerms,
          installationDetails: dto.installationDetails,
          installationAddress: dto.installationAddress,
          ...totals,
          items: { create: lines },
        },
      });
      await this.audit.log(
        {
          userId,
          entityType: 'Quote',
          entityId: created.id,
          action: 'CREATED',
          data: { folio, total: totals.total },
        },
        tx,
      );
      return created;
    });
    return this.get(quote.id);
  }

  async update(id: string, dto: UpdateQuoteDto, userId: string) {
    const current = await this.get(id);
    this.assertDraft(current.status);

    if (dto.customerId && dto.customerId !== current.customerId) {
      const c = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
      if (!c || !c.isActive) throw badRequest('CUSTOMER_INACTIVE', 'Cliente no válido o inactivo.');
    }
    if (dto.validUntil) {
      const today = toZonedDateString(new Date(), await this.settings.timezone());
      if (dto.validUntil < today) {
        throw badRequest('INVALID_VALIDITY', 'La vigencia no puede ser anterior a hoy.');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const { items, validUntil, ...fields } = dto;
      const data: Prisma.QuoteUncheckedUpdateInput = { ...fields };
      if (validUntil) data.validUntil = dateOnly(validUntil);

      if (items) {
        const { lines, totals } = await buildLines(tx, items);
        await tx.quoteItem.deleteMany({ where: { quoteId: id } });
        await tx.quoteItem.createMany({ data: lines.map((l) => ({ ...l, quoteId: id })) });
        Object.assign(data, totals);
      }

      // Actualización condicionada al estado: si otra solicitud la emitió entretanto, falla.
      const { count } = await tx.quote.updateMany({ where: { id, status: 'DRAFT' }, data });
      if (count === 0) throw this.notEditable();

      await this.audit.log(
        {
          userId,
          entityType: 'Quote',
          entityId: id,
          action: 'UPDATED',
          data: { fields: Object.keys(dto) },
        },
        tx,
      );
    });
    return this.get(id);
  }

  /** Emite la cotización: fija los datos del cliente y del negocio y pasa a "enviada". */
  async issue(id: string, userId: string) {
    const quote = await this.get(id);
    this.assertDraft(quote.status);
    if (quote.items.length === 0) {
      throw badRequest('QUOTE_EMPTY', 'Agrega al menos un concepto antes de emitir.');
    }
    const tz = await this.settings.timezone();
    if (quote.validUntil && quote.validUntil < dateOnly(toZonedDateString(new Date(), tz))) {
      throw badRequest('INVALID_VALIDITY', 'La vigencia ya pasó. Actualízala antes de emitir.');
    }

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.quote.updateMany({
        where: { id, status: 'DRAFT' },
        data: {
          status: 'SENT',
          issuedAt: new Date(),
          customerSnapshot: { ...customerSnapshot(quote.customer) },
          businessSnapshot: { ...(await this.settings.snapshot(tx)) },
        },
      });
      if (count === 0) throw this.notEditable();
      await this.audit.log(
        {
          userId,
          entityType: 'Quote',
          entityId: id,
          action: 'ISSUED',
          data: { total: quote.total.toFixed(2) },
        },
        tx,
      );
    });
    return this.get(id);
  }

  async changeStatus(id: string, status: 'ACCEPTED' | 'REJECTED', userId: string) {
    const quote = await this.get(id);
    this.assertTransition(quote.status, status);
    await this.prisma.$transaction(async (tx) => {
      await this.transition(tx, id, quote.status, status, {
        ...(status === 'ACCEPTED' ? { acceptedAt: new Date() } : { rejectedAt: new Date() }),
      });
      await this.audit.log({ userId, entityType: 'Quote', entityId: id, action: status }, tx);
    });
    return this.get(id);
  }

  async cancel(id: string, reason: string, userId: string) {
    const quote = await this.get(id);
    this.assertTransition(quote.status, 'CANCELLED');
    if (quote.sale && quote.sale.status === 'ACTIVE') {
      throw conflict(
        'QUOTE_HAS_SALE',
        `La cotización ya se convirtió en la venta ${quote.sale.folio}. Cancela la venta primero.`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await this.transition(tx, id, quote.status, 'CANCELLED', {
        cancelledAt: new Date(),
        cancelReason: reason,
      });
      await this.audit.log(
        { userId, entityType: 'Quote', entityId: id, action: 'CANCELLED', data: { reason } },
        tx,
      );
    });
    return this.get(id);
  }

  /** Crea un borrador nuevo con los mismos conceptos y precios (útil para corregir o renovar). */
  async duplicate(id: string, userId: string) {
    const source = await this.get(id);
    const settings = await this.settings.get();
    const today = toZonedDateString(new Date(), settings.timezone);

    const copy = await this.prisma.$transaction(async (tx) => {
      const lines: BuiltLine[] = copyStoredLines(source.items);
      const folio = await this.folios.next(tx, 'QUOTE', settings.timezone);
      const created = await tx.quote.create({
        data: {
          folio,
          customerId: source.customerId,
          currency: source.currency,
          validUntil: dateOnly(addDays(today, settings.defaultQuoteValidityDays)),
          notes: source.notes,
          terms: source.terms,
          installationDetails: source.installationDetails,
          installationAddress: source.installationAddress,
          subtotal: source.subtotal,
          discountTotal: source.discountTotal,
          taxTotal: source.taxTotal,
          total: source.total,
          duplicatedFromId: source.id,
          items: { create: lines },
        },
      });
      await this.audit.log(
        {
          userId,
          entityType: 'Quote',
          entityId: created.id,
          action: 'DUPLICATED',
          data: { from: source.folio },
        },
        tx,
      );
      return created;
    });
    return this.get(copy.id);
  }

  /**
   * Marca como vencidas las cotizaciones enviadas cuya vigencia ya pasó.
   * Se ejecuta al consultar, así no depende de tareas programadas.
   */
  async expireOverdue(timeZone: string) {
    const today = dateOnly(toZonedDateString(new Date(), timeZone));
    const overdue = await this.prisma.quote.findMany({
      where: { status: 'SENT', validUntil: { lt: today } },
      select: { id: true },
    });
    if (!overdue.length) return;
    const ids = overdue.map((q) => q.id);
    await this.prisma.$transaction([
      this.prisma.quote.updateMany({
        where: { id: { in: ids }, status: 'SENT' },
        data: { status: 'EXPIRED' },
      }),
      this.prisma.auditLog.createMany({
        data: ids.map((entityId) => ({ entityType: 'Quote', entityId, action: 'EXPIRED' })),
      }),
    ]);
  }

  // ---------- helpers ----------

  private assertDraft(status: QuoteStatus) {
    if (status !== 'DRAFT') throw this.notEditable(status);
  }

  private notEditable(status?: QuoteStatus) {
    return conflict(
      'QUOTE_NOT_EDITABLE',
      status
        ? `La cotización está ${STATUS_LABEL[status]}; solo los borradores se pueden modificar. Duplícala para hacer cambios.`
        : 'La cotización cambió de estado; recarga e inténtalo de nuevo.',
    );
  }

  private assertTransition(from: QuoteStatus, to: QuoteStatus) {
    if (!TRANSITIONS[from].includes(to)) {
      throw conflict(
        'INVALID_STATUS_TRANSITION',
        `No se puede cambiar una cotización ${STATUS_LABEL[from]} a ${STATUS_LABEL[to]}.`,
      );
    }
  }

  /** Cambio de estado condicionado (evita carreras entre solicitudes simultáneas). */
  private async transition(
    tx: PrismaTx,
    id: string,
    from: QuoteStatus,
    to: QuoteStatus,
    extra: Prisma.QuoteUncheckedUpdateManyInput = {},
  ) {
    const { count } = await tx.quote.updateMany({
      where: { id, status: from },
      data: { status: to, ...extra },
    });
    if (count === 0) throw this.notEditable();
  }
}
