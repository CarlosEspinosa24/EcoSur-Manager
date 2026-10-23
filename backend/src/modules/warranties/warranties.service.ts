import { Injectable } from '@nestjs/common';
import { Prisma, Warranty } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { badRequest, conflict, notFound } from '../../common/errors.js';
import { paginate } from '../../common/dto/validators.js';
import {
  addDays,
  addMonths,
  dateOnly,
  dateOnlyToString,
  toZonedDateString,
} from '../../common/dates/business-time.js';
import { AuditService } from '../shared/audit.service.js';
import { FolioService } from '../shared/folio.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  CreateClaimDto,
  CreateWarrantyDto,
  ListWarrantiesQueryDto,
  UpdateClaimDto,
  UpdateWarrantyDto,
} from './warranties.dto.js';

export type EffectiveStatus = 'VOID' | 'EXPIRED' | 'EXPIRING' | 'ACTIVE' | 'NO_END_DATE';

/** Estado calculado según fechas: no se guarda, así nunca queda desactualizado. */
export function effectiveStatus(
  w: Pick<Warranty, 'status' | 'endDate'>,
  today: string,
  expiringDays = 30,
): EffectiveStatus {
  if (w.status === 'VOID') return 'VOID';
  if (!w.endDate) return 'NO_END_DATE';
  const end = dateOnlyToString(w.endDate);
  if (end < today) return 'EXPIRED';
  if (end <= addDays(today, expiringDays)) return 'EXPIRING';
  return 'ACTIVE';
}

@Injectable()
export class WarrantiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly folios: FolioService,
    private readonly settings: SettingsService,
  ) {}

  private async today() {
    return toZonedDateString(new Date(), await this.settings.timezone());
  }

  async list(q: ListWarrantiesQueryDto) {
    const today = await this.today();
    const todayDate = dateOnly(today);
    const limit = dateOnly(addDays(today, q.expiringDays));

    const where: Prisma.WarrantyWhereInput = {};
    if (q.type) where.type = q.type;
    if (q.customerId) where.customerId = q.customerId;
    switch (q.state) {
      case 'active': // vigentes (incluye las que no tienen fecha de fin conocida)
        where.status = 'ACTIVE';
        where.OR = [{ endDate: null }, { endDate: { gte: todayDate } }];
        break;
      case 'expiring':
        where.status = 'ACTIVE';
        where.endDate = { gte: todayDate, lte: limit };
        break;
      case 'expired':
        where.status = 'ACTIVE';
        where.endDate = { lt: todayDate };
        break;
      case 'void':
        where.status = 'VOID';
        break;
    }
    if (q.q) {
      where.AND = [
        {
          OR: [
            { folio: { contains: q.q, mode: 'insensitive' } },
            { itemDescription: { contains: q.q, mode: 'insensitive' } },
            { serialNumber: { contains: q.q, mode: 'insensitive' } },
            { customer: { name: { contains: q.q, mode: 'insensitive' } } },
          ],
        },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.warranty.findMany({
        where,
        orderBy: [{ endDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
        include: { customer: { select: { id: true, name: true } } },
        ...paginate(q),
      }),
      this.prisma.warranty.count({ where }),
    ]);
    return {
      items: items.map((w) => ({
        ...w,
        effectiveStatus: effectiveStatus(w, today, q.expiringDays),
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  async get(id: string) {
    const w = await this.prisma.warranty.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        catalogItem: { select: { id: true, name: true } },
        sale: { select: { id: true, folio: true } },
        saleItem: { select: { id: true, description: true } },
        serviceOrder: { select: { id: true, folio: true } },
        claims: {
          orderBy: { reportedAt: 'desc' },
          include: { serviceOrder: { select: { id: true, folio: true } } },
        },
      },
    });
    if (!w) throw notFound('Garantía');
    return { ...w, effectiveStatus: effectiveStatus(w, await this.today()) };
  }

  history(id: string) {
    return this.audit.history('Warranty', id);
  }

  /**
   * Propuestas de garantía para los conceptos de una venta, usando SOLO los meses
   * que el negocio registró en su catálogo. El usuario las revisa antes de crearlas.
   */
  async suggestionsForSale(saleId: string) {
    const sale = await this.prisma.sale.findUnique({
      where: { id: saleId },
      include: { items: { orderBy: { position: 'asc' }, include: { catalogItem: true } } },
    });
    if (!sale) throw notFound('Venta');
    const startDate = toZonedDateString(sale.saleDate, await this.settings.timezone());
    return sale.items.flatMap((i) => {
      const c = i.catalogItem;
      if (!c) return [];
      const out = [];
      if (c.manufacturerWarrantyMonths) {
        out.push({
          type: 'MANUFACTURER' as const,
          saleItemId: i.id,
          catalogItemId: c.id,
          itemDescription: i.description,
          startDate,
          durationMonths: c.manufacturerWarrantyMonths,
          endDate: addMonths(startDate, c.manufacturerWarrantyMonths),
          coverage: c.manufacturerWarrantyNotes,
        });
      }
      if (c.serviceWarrantyMonths) {
        out.push({
          type: 'WORKMANSHIP' as const,
          saleItemId: i.id,
          catalogItemId: c.id,
          itemDescription: i.description,
          startDate,
          durationMonths: c.serviceWarrantyMonths,
          endDate: addMonths(startDate, c.serviceWarrantyMonths),
          coverage: null,
        });
      }
      return out;
    });
  }

  async create(dto: CreateWarrantyDto, userId: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) throw notFound('Cliente');
    const links = await this.validateLinks(dto.customerId, dto);
    const itemDescription = dto.itemDescription ?? links.defaultDescription;
    if (!itemDescription) {
      throw badRequest('DESCRIPTION_REQUIRED', 'Indica el producto o servicio cubierto.');
    }
    const endDate = this.resolveEndDate(dto.startDate, dto.endDate, dto.durationMonths);
    const { durationMonths: _d, endDate: _e, startDate, ...fields } = dto;
    const tz = await this.settings.timezone();

    const w = await this.prisma.$transaction(async (tx) => {
      const created = await tx.warranty.create({
        data: {
          ...fields,
          itemDescription,
          catalogItemId: dto.catalogItemId ?? links.catalogItemId,
          folio: await this.folios.next(tx, 'WARRANTY', tz),
          startDate: dateOnly(startDate),
          endDate: endDate ? dateOnly(endDate) : null,
        },
      });
      await this.audit.log(
        {
          userId,
          entityType: 'Warranty',
          entityId: created.id,
          action: 'CREATED',
          data: { type: dto.type },
        },
        tx,
      );
      return created;
    });
    return this.get(w.id);
  }

  async update(id: string, dto: UpdateWarrantyDto, userId: string) {
    const current = await this.get(id);
    if (current.status === 'VOID') throw conflict('WARRANTY_VOID', 'La garantía está anulada.');
    await this.validateLinks(current.customerId, dto);

    const { durationMonths, endDate, startDate, ...fields } = dto;
    const data: Prisma.WarrantyUncheckedUpdateInput = { ...fields };
    const start = startDate ?? dateOnlyToString(current.startDate);
    if (startDate) data.startDate = dateOnly(startDate);
    if (endDate !== undefined || durationMonths !== undefined) {
      const end = this.resolveEndDate(start, endDate, durationMonths);
      data.endDate = end ? dateOnly(end) : null;
    } else if (startDate && current.endDate && dateOnlyToString(current.endDate) < startDate) {
      throw badRequest(
        'INVALID_DATES',
        'La fecha de inicio no puede ser posterior al vencimiento.',
      );
    }

    await this.prisma.warranty.update({ where: { id }, data });
    await this.audit.log({
      userId,
      entityType: 'Warranty',
      entityId: id,
      action: 'UPDATED',
      data: { fields: Object.keys(dto) },
    });
    return this.get(id);
  }

  async void(id: string, reason: string, userId: string) {
    const { count } = await this.prisma.warranty.updateMany({
      where: { id, status: 'ACTIVE' },
      data: { status: 'VOID', voidedAt: new Date(), voidReason: reason },
    });
    if (count === 0) {
      await this.get(id); // 404 si no existe
      throw conflict('WARRANTY_VOID', 'La garantía ya estaba anulada.');
    }
    await this.audit.log({
      userId,
      entityType: 'Warranty',
      entityId: id,
      action: 'VOIDED',
      data: { reason },
    });
    return this.get(id);
  }

  // ---------- Incidencias ----------

  async addClaim(id: string, dto: CreateClaimDto, userId: string) {
    const w = await this.get(id);
    if (dto.serviceOrderId) await this.assertOrderOfCustomer(dto.serviceOrderId, w.customerId);
    const claim = await this.prisma.warrantyClaim.create({
      data: {
        warrantyId: id,
        description: dto.description,
        serviceOrderId: dto.serviceOrderId,
        reportedAt: dto.reportedAt ? new Date(dto.reportedAt) : new Date(),
      },
    });
    await this.audit.log({
      userId,
      entityType: 'Warranty',
      entityId: id,
      action: 'CLAIM_OPENED',
      data: { claimId: claim.id },
    });
    return claim;
  }

  async updateClaim(id: string, claimId: string, dto: UpdateClaimDto, userId: string) {
    const w = await this.get(id);
    const claim = w.claims.find((c) => c.id === claimId);
    if (!claim) throw notFound('Incidencia');
    if (dto.serviceOrderId) await this.assertOrderOfCustomer(dto.serviceOrderId, w.customerId);
    const closing = dto.status === 'RESOLVED' || dto.status === 'REJECTED';
    const updated = await this.prisma.warrantyClaim.update({
      where: { id: claimId },
      data: {
        ...dto,
        resolvedAt: closing ? new Date() : dto.status ? null : undefined,
      },
    });
    await this.audit.log({
      userId,
      entityType: 'Warranty',
      entityId: id,
      action: 'CLAIM_UPDATED',
      data: { claimId, status: dto.status ?? null },
    });
    return updated;
  }

  // ---------- helpers ----------

  private resolveEndDate(start: string, endDate?: string | null, months?: number) {
    if (endDate && months) {
      throw badRequest('AMBIGUOUS_END', 'Indica la fecha de vencimiento o la duración, no ambas.');
    }
    const end = months ? addMonths(start, months) : (endDate ?? null);
    if (end && end < start) {
      throw badRequest('INVALID_DATES', 'El vencimiento no puede ser anterior al inicio.');
    }
    return end;
  }

  /** Verifica que venta, concepto y orden vinculados pertenezcan al mismo cliente. */
  private async validateLinks(
    customerId: string,
    dto: {
      saleId?: string | null;
      saleItemId?: string | null;
      serviceOrderId?: string | null;
      catalogItemId?: string | null;
    },
  ) {
    let defaultDescription: string | undefined;
    let catalogItemId: string | null = null;

    if (dto.saleItemId) {
      const item = await this.prisma.saleItem.findUnique({
        where: { id: dto.saleItemId },
        include: { sale: { select: { id: true, customerId: true } } },
      });
      if (!item) throw notFound('Concepto de venta');
      if (item.sale.customerId !== customerId) throw this.mismatch();
      if (dto.saleId && dto.saleId !== item.sale.id) {
        throw badRequest('SALE_ITEM_MISMATCH', 'El concepto no pertenece a la venta indicada.');
      }
      defaultDescription = item.description;
      catalogItemId = item.catalogItemId;
    }
    if (dto.saleId) {
      const sale = await this.prisma.sale.findUnique({
        where: { id: dto.saleId },
        select: { customerId: true },
      });
      if (!sale) throw notFound('Venta');
      if (sale.customerId !== customerId) throw this.mismatch();
    }
    if (dto.serviceOrderId) await this.assertOrderOfCustomer(dto.serviceOrderId, customerId);
    if (dto.catalogItemId) {
      const c = await this.prisma.catalogItem.findUnique({ where: { id: dto.catalogItemId } });
      if (!c) throw notFound('Producto o servicio');
      defaultDescription ??= [c.name, c.brand, c.model].filter(Boolean).join(' ');
    }
    return { defaultDescription, catalogItemId };
  }

  private async assertOrderOfCustomer(orderId: string, customerId: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id: orderId },
      select: { customerId: true },
    });
    if (!order) throw notFound('Orden de servicio');
    if (order.customerId !== customerId) throw this.mismatch();
  }

  private mismatch() {
    return badRequest('CUSTOMER_MISMATCH', 'El registro vinculado pertenece a otro cliente.');
  }
}
