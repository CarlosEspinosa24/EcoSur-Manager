import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, PrismaTx } from '../../prisma/prisma.service.js';
import { badRequest, conflict, notFound } from '../../common/errors.js';
import { paginate } from '../../common/dto/validators.js';
import { zonedRange } from '../../common/dates/business-time.js';
import { dec } from '../../common/money/money.js';
import { paymentStatusFor } from '../../common/pricing/pricing.js';
import { AuditService } from '../shared/audit.service.js';
import { FolioService } from '../shared/folio.service.js';
import { BuiltLine, buildLines, copyStoredLines } from '../shared/line-items.js';
import { customerSnapshot } from '../shared/snapshots.js';
import { SettingsService } from '../settings/settings.service.js';
import { CreateDirectSaleDto, ListSalesQueryDto } from './sales.dto.js';

const DETAIL_INCLUDE = {
  items: { orderBy: { position: 'asc' } },
  payments: { orderBy: { paidAt: 'desc' } },
  customer: { select: { id: true, name: true, phone: true, email: true } },
  quote: { select: { id: true, folio: true } },
  serviceOrders: { select: { id: true, folio: true, type: true, status: true, scheduledAt: true } },
  warranties: {
    select: { id: true, folio: true, type: true, itemDescription: true, endDate: true },
  },
} satisfies Prisma.SaleInclude;

const isUniqueViolation = (e: unknown, field: string) =>
  e instanceof Prisma.PrismaClientKnownRequestError &&
  e.code === 'P2002' &&
  JSON.stringify(e.meta ?? {}).includes(field);

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly folios: FolioService,
    private readonly settings: SettingsService,
  ) {}

  async list(q: ListSalesQueryDto) {
    const where: Prisma.SaleWhereInput = {};
    if (q.status) where.status = q.status;
    if (q.paymentStatus) where.paymentStatus = q.paymentStatus;
    if (q.customerId) where.customerId = q.customerId;
    if (q.from || q.to) {
      const r = zonedRange(
        q.from ?? '2000-01-01',
        q.to ?? '2999-12-31',
        await this.settings.timezone(),
      );
      where.saleDate = { gte: r.gte, lt: r.lt };
    }
    if (q.q) {
      where.OR = [
        { folio: { contains: q.q, mode: 'insensitive' } },
        { customer: { name: { contains: q.q, mode: 'insensitive' } } },
      ];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.sale.findMany({
        where,
        orderBy: { saleDate: 'desc' },
        select: {
          id: true,
          folio: true,
          status: true,
          paymentStatus: true,
          total: true,
          amountPaid: true,
          balance: true,
          currency: true,
          saleDate: true,
          customer: { select: { id: true, name: true } },
          quote: { select: { id: true, folio: true } },
        },
        ...paginate(q),
      }),
      this.prisma.sale.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string) {
    const sale = await this.prisma.sale.findUnique({ where: { id }, include: DETAIL_INCLUDE });
    if (!sale) throw notFound('Venta');
    return sale;
  }

  history(id: string) {
    return this.audit.history('Sale', id);
  }

  /**
   * Convierte una cotización aceptada en venta. Idempotente: si ya se convirtió
   * (doble toque, reintento por mala conexión), devuelve la venta existente.
   */
  async createFromQuote(quoteId: string, userId: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: { items: { orderBy: { position: 'asc' } }, customer: true, sale: true },
    });
    if (!quote) throw notFound('Cotización');
    if (quote.sale) return this.get(quote.sale.id);
    if (quote.status !== 'ACCEPTED') {
      throw conflict(
        'QUOTE_NOT_ACCEPTED',
        'Solo una cotización aceptada puede convertirse en venta. Márcala como aceptada primero.',
      );
    }

    const settings = await this.settings.get();
    try {
      const sale = await this.prisma.$transaction(async (tx) => {
        const folio = await this.folios.next(tx, 'SALE', settings.timezone);
        const created = await tx.sale.create({
          data: {
            folio,
            customerId: quote.customerId,
            quoteId: quote.id,
            currency: quote.currency,
            terms: settings.defaultSaleTerms,
            subtotal: quote.subtotal,
            discountTotal: quote.discountTotal,
            taxTotal: quote.taxTotal,
            total: quote.total,
            amountPaid: 0,
            balance: quote.total,
            paymentStatus: paymentStatusFor(quote.total, 0),
            customerSnapshot: quote.customerSnapshot ?? {
              ...customerSnapshot(quote.customer),
            },
            businessSnapshot: { ...(await this.settings.snapshot(tx)) },
            items: { create: await withUnitCosts(tx, copyStoredLines(quote.items)) },
          },
        });
        await this.audit.log(
          {
            userId,
            entityType: 'Sale',
            entityId: created.id,
            action: 'CREATED_FROM_QUOTE',
            data: { quote: quote.folio, total: quote.total.toFixed(2) },
          },
          tx,
        );
        await this.audit.log(
          {
            userId,
            entityType: 'Quote',
            entityId: quote.id,
            action: 'CONVERTED_TO_SALE',
            data: { sale: folio },
          },
          tx,
        );
        return created;
      });
      return this.get(sale.id);
    } catch (e) {
      // Dos solicitudes simultáneas: la restricción única de quote_id detuvo a la segunda.
      if (isUniqueViolation(e, 'quote_id')) {
        const existing = await this.prisma.sale.findUniqueOrThrow({ where: { quoteId } });
        return this.get(existing.id);
      }
      throw e;
    }
  }

  /** Venta directa (sin cotización). Idempotente por `clientRequestId`. */
  async createDirect(dto: CreateDirectSaleDto, userId: string) {
    const existing = await this.prisma.sale.findUnique({
      where: { clientRequestId: dto.clientRequestId },
    });
    if (existing) return this.get(existing.id);

    const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) throw notFound('Cliente');
    if (!customer.isActive) throw badRequest('CUSTOMER_INACTIVE', 'El cliente está desactivado.');

    const saleDate = dto.saleDate ? new Date(dto.saleDate) : new Date();
    if (saleDate.getTime() > Date.now() + 5 * 60_000) {
      throw badRequest('INVALID_DATE', 'La fecha de venta no puede estar en el futuro.');
    }

    const settings = await this.settings.get();
    try {
      const sale = await this.prisma.$transaction(async (tx) => {
        const { lines, totals } = await buildLines(tx, dto.items);
        const folio = await this.folios.next(tx, 'SALE', settings.timezone, saleDate);
        const created = await tx.sale.create({
          data: {
            folio,
            customerId: customer.id,
            clientRequestId: dto.clientRequestId,
            currency: settings.currency,
            saleDate,
            notes: dto.notes,
            terms: dto.terms !== undefined ? dto.terms : settings.defaultSaleTerms,
            ...totals,
            amountPaid: 0,
            balance: totals.total,
            paymentStatus: paymentStatusFor(totals.total, 0),
            customerSnapshot: { ...customerSnapshot(customer) },
            businessSnapshot: { ...(await this.settings.snapshot(tx)) },
            items: { create: await withUnitCosts(tx, lines) },
          },
        });
        await this.audit.log(
          {
            userId,
            entityType: 'Sale',
            entityId: created.id,
            action: 'CREATED_DIRECT',
            data: { total: totals.total },
          },
          tx,
        );
        return created;
      });
      return this.get(sale.id);
    } catch (e) {
      if (isUniqueViolation(e, 'client_request_id')) {
        const again = await this.prisma.sale.findUniqueOrThrow({
          where: { clientRequestId: dto.clientRequestId },
        });
        return this.get(again.id);
      }
      throw e;
    }
  }

  async cancel(id: string, reason: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      const sale = await lockSale(tx, id);
      if (sale.status === 'CANCELLED') {
        throw conflict('SALE_ALREADY_CANCELLED', 'La venta ya está cancelada.');
      }
      const validPayments = await tx.payment.count({ where: { saleId: id, status: 'VALID' } });
      if (validPayments > 0) {
        throw conflict(
          'SALE_HAS_PAYMENTS',
          'La venta tiene pagos registrados. Cancela primero cada pago (queda registro de ellos).',
        );
      }
      await tx.sale.update({
        where: { id },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason },
      });
      await this.audit.log(
        { userId, entityType: 'Sale', entityId: id, action: 'CANCELLED', data: { reason } },
        tx,
      );
    });
    return this.get(id);
  }
}

/** Bloquea la fila de la venta hasta que termine la transacción (evita carreras en pagos). */
/**
 * Copia a cada concepto el costo interno actual del catálogo (privado), para calcular la utilidad
 * de la venta aunque el costo cambie después. Los conceptos personalizados quedan sin costo.
 */
async function withUnitCosts(tx: PrismaTx, lines: BuiltLine[]) {
  const ids = [...new Set(lines.map((l) => l.catalogItemId).filter(Boolean))] as string[];
  const costs = new Map(
    (
      await tx.catalogItem.findMany({
        where: { id: { in: ids } },
        select: { id: true, cost: true },
      })
    ).map((c) => [c.id, c.cost]),
  );
  return lines.map((l) => ({
    ...l,
    unitCost: l.catalogItemId ? (costs.get(l.catalogItemId)?.toFixed(2) ?? null) : null,
  }));
}

export async function lockSale(tx: PrismaTx, saleId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM sales WHERE id = ${saleId}::uuid FOR UPDATE`;
  if (!rows.length) throw notFound('Venta');
  return tx.sale.findUniqueOrThrow({ where: { id: saleId } });
}

/** Recalcula lo pagado, el saldo y el estado de pago a partir de los pagos válidos. */
export async function recalcSale(tx: PrismaTx, saleId: string) {
  const sale = await tx.sale.findUniqueOrThrow({ where: { id: saleId } });
  const agg = await tx.payment.aggregate({
    where: { saleId, status: 'VALID' },
    _sum: { amount: true },
  });
  const paid = dec(agg._sum.amount);
  return tx.sale.update({
    where: { id: saleId },
    data: {
      amountPaid: paid.toFixed(2),
      balance: dec(sale.total).minus(paid).toFixed(2),
      paymentStatus: paymentStatusFor(sale.total, paid),
    },
  });
}
