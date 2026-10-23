import { Injectable } from '@nestjs/common';
import { Prisma, ServiceOrderStatus } from '../../generated/prisma/client.js';
import { PrismaService, PrismaTx } from '../../prisma/prisma.service.js';
import { badRequest, conflict, notFound } from '../../common/errors.js';
import { paginate } from '../../common/dto/validators.js';
import { zonedRange } from '../../common/dates/business-time.js';
import { dec } from '../../common/money/money.js';
import { SERVICE_STATUS_LABEL } from '../../common/labels.js';
import { AuditService } from '../shared/audit.service.js';
import { FolioService } from '../shared/folio.service.js';
import { formatAddress } from '../shared/snapshots.js';
import { StorageService } from '../shared/storage.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  CompleteServiceOrderDto,
  CreateServiceOrderDto,
  ListServiceOrdersQueryDto,
  MaterialInputDto,
  UpdateServiceOrderDto,
} from './service-orders.dto.js';

const OPEN: ServiceOrderStatus[] = ['PENDING', 'SCHEDULED', 'IN_PROGRESS'];
const MAX_PHOTOS = 20;

const DETAIL_INCLUDE = {
  customer: { select: { id: true, name: true, phone: true } },
  sale: { select: { id: true, folio: true } },
  materials: { orderBy: { createdAt: 'asc' } },
  photos: {
    orderBy: { createdAt: 'asc' },
    select: { id: true, caption: true, mimeType: true, sizeBytes: true, createdAt: true },
  },
  warranties: { select: { id: true, folio: true, type: true, endDate: true } },
} satisfies Prisma.ServiceOrderInclude;

@Injectable()
export class ServiceOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly folios: FolioService,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
  ) {}

  async list(q: ListServiceOrdersQueryDto) {
    const where: Prisma.ServiceOrderWhereInput = {};
    if (q.status === 'open') where.status = { in: OPEN };
    else if (q.status) where.status = q.status as ServiceOrderStatus;
    if (q.type) where.type = q.type;
    if (q.customerId) where.customerId = q.customerId;
    if (q.from || q.to) {
      const r = zonedRange(
        q.from ?? '2000-01-01',
        q.to ?? '2999-12-31',
        await this.settings.timezone(),
      );
      where.scheduledAt = { gte: r.gte, lt: r.lt };
    }
    if (q.q) {
      where.OR = [
        { folio: { contains: q.q, mode: 'insensitive' } },
        { customer: { name: { contains: q.q, mode: 'insensitive' } } },
        { description: { contains: q.q, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.serviceOrder.findMany({
        where,
        // Primero las programadas más próximas; las que no tienen fecha, al final.
        orderBy: [{ scheduledAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
        select: {
          id: true,
          folio: true,
          type: true,
          status: true,
          scheduledAt: true,
          completedAt: true,
          assignedTo: true,
          serviceAddress: true,
          description: true,
          customer: { select: { id: true, name: true, phone: true } },
        },
        ...paginate(q),
      }),
      this.prisma.serviceOrder.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id },
      include: DETAIL_INCLUDE,
    });
    if (!order) throw notFound('Orden de servicio');
    return order;
  }

  history(id: string) {
    return this.audit.history('ServiceOrder', id);
  }

  async create(dto: CreateServiceOrderDto, userId: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) throw notFound('Cliente');
    if (dto.saleId) await this.assertSaleOfCustomer(dto.saleId, customer.id);
    const tz = await this.settings.timezone();
    const { materials, scheduledAt, ...fields } = dto;

    const order = await this.prisma.$transaction(async (tx) => {
      const materialRows = await this.buildMaterials(tx, materials ?? []);
      const created = await tx.serviceOrder.create({
        data: {
          ...fields,
          folio: await this.folios.next(tx, 'SERVICE_ORDER', tz),
          serviceAddress:
            dto.serviceAddress !== undefined ? dto.serviceAddress : formatAddress(customer),
          locationReferences:
            dto.locationReferences !== undefined
              ? dto.locationReferences
              : customer.locationReferences,
          scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
          status: scheduledAt ? 'SCHEDULED' : 'PENDING',
          materials: { create: materialRows },
        },
      });
      await this.audit.log(
        {
          userId,
          entityType: 'ServiceOrder',
          entityId: created.id,
          action: 'CREATED',
          data: { type: dto.type },
        },
        tx,
      );
      return created;
    });
    return this.get(order.id);
  }

  async update(id: string, dto: UpdateServiceOrderDto, userId: string) {
    const current = await this.get(id);
    this.assertOpen(current.status);
    const { materials, scheduledAt, customerId, ...fields } = dto;
    if (customerId && customerId !== current.customer.id) {
      throw badRequest(
        'CUSTOMER_IMMUTABLE',
        'No se puede cambiar el cliente de una orden. Crea una nueva.',
      );
    }
    if (dto.saleId) await this.assertSaleOfCustomer(dto.saleId, current.customer.id);
    if (scheduledAt !== undefined) {
      throw badRequest('USE_SCHEDULE', 'Para cambiar la fecha usa la acción "Reprogramar".');
    }

    await this.prisma.$transaction(async (tx) => {
      if (materials) {
        await tx.serviceOrderMaterial.deleteMany({ where: { serviceOrderId: id } });
        await tx.serviceOrderMaterial.createMany({
          data: (await this.buildMaterials(tx, materials)).map((m) => ({
            ...m,
            serviceOrderId: id,
          })),
        });
      }
      const { count } = await tx.serviceOrder.updateMany({
        where: { id, status: { in: OPEN } },
        data: fields,
      });
      if (count === 0) throw this.closed();
      await this.audit.log(
        {
          userId,
          entityType: 'ServiceOrder',
          entityId: id,
          action: 'UPDATED',
          data: { fields: Object.keys(dto) },
        },
        tx,
      );
    });
    return this.get(id);
  }

  /** Programa o reprograma. Registra la fecha anterior en el historial. */
  async schedule(
    id: string,
    scheduledAt: string,
    assignedTo: string | null | undefined,
    userId: string,
  ) {
    const current = await this.get(id);
    if (current.status !== 'PENDING' && current.status !== 'SCHEDULED') {
      throw conflict(
        'INVALID_STATUS_TRANSITION',
        `Una orden ${SERVICE_STATUS_LABEL[current.status].toLowerCase()} no se puede reprogramar.`,
      );
    }
    const date = new Date(scheduledAt);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.serviceOrder.updateMany({
        where: { id, status: { in: ['PENDING', 'SCHEDULED'] } },
        data: {
          scheduledAt: date,
          status: 'SCHEDULED',
          ...(assignedTo !== undefined && { assignedTo }),
        },
      });
      if (count === 0) throw this.closed();
      await this.audit.log(
        {
          userId,
          entityType: 'ServiceOrder',
          entityId: id,
          action: current.scheduledAt ? 'RESCHEDULED' : 'SCHEDULED',
          data: { from: current.scheduledAt?.toISOString() ?? null, to: date.toISOString() },
        },
        tx,
      );
    });
    return this.get(id);
  }

  async start(id: string, userId: string) {
    await this.transition(
      id,
      ['PENDING', 'SCHEDULED'],
      'IN_PROGRESS',
      { startedAt: new Date() },
      userId,
      'STARTED',
    );
    return this.get(id);
  }

  /** Solo se completa con confirmación explícita del usuario (`confirm: true`). */
  async complete(id: string, dto: CompleteServiceOrderDto, userId: string) {
    const completedAt = dto.completedAt ? new Date(dto.completedAt) : new Date();
    if (completedAt.getTime() > Date.now() + 5 * 60_000) {
      throw badRequest('INVALID_DATE', 'La fecha de finalización no puede estar en el futuro.');
    }
    await this.transition(
      id,
      OPEN,
      'COMPLETED',
      { completedAt, workPerformed: dto.workPerformed },
      userId,
      'COMPLETED',
    );
    return this.get(id);
  }

  async cancel(id: string, reason: string, userId: string) {
    await this.transition(
      id,
      OPEN,
      'CANCELLED',
      { cancelledAt: new Date(), cancelReason: reason },
      userId,
      'CANCELLED',
      { reason },
    );
    return this.get(id);
  }

  // ---------- Evidencias fotográficas ----------

  async addPhoto(id: string, buffer: Buffer, caption: string | null | undefined, userId: string) {
    const order = await this.get(id);
    if (order.photos.length >= MAX_PHOTOS) {
      throw badRequest('TOO_MANY_PHOTOS', `Máximo ${MAX_PHOTOS} fotos por orden.`);
    }
    const saved = await this.storage.saveImage('service-photos', buffer);
    const photo = await this.prisma.serviceOrderPhoto.create({
      data: {
        serviceOrderId: id,
        storageKey: saved.key,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        caption,
      },
    });
    await this.audit.log({
      userId,
      entityType: 'ServiceOrder',
      entityId: id,
      action: 'PHOTO_ADDED',
    });
    return {
      id: photo.id,
      caption: photo.caption,
      mimeType: photo.mimeType,
      sizeBytes: photo.sizeBytes,
      createdAt: photo.createdAt,
    };
  }

  async readPhoto(id: string, photoId: string) {
    const photo = await this.prisma.serviceOrderPhoto.findFirst({
      where: { id: photoId, serviceOrderId: id },
    });
    if (!photo) throw notFound('Foto');
    return { buffer: await this.storage.read(photo.storageKey), mimeType: photo.mimeType };
  }

  async removePhoto(id: string, photoId: string, userId: string) {
    const photo = await this.prisma.serviceOrderPhoto.findFirst({
      where: { id: photoId, serviceOrderId: id },
    });
    if (!photo) throw notFound('Foto');
    await this.prisma.serviceOrderPhoto.delete({ where: { id: photoId } });
    await this.storage.remove(photo.storageKey);
    await this.audit.log({
      userId,
      entityType: 'ServiceOrder',
      entityId: id,
      action: 'PHOTO_REMOVED',
    });
  }

  // ---------- helpers ----------

  private async buildMaterials(tx: PrismaTx, inputs: MaterialInputDto[]) {
    const ids = inputs.map((m) => m.catalogItemId).filter(Boolean) as string[];
    const items = await tx.catalogItem.findMany({ where: { id: { in: ids } } });
    return inputs.map((m, i) => {
      const item = m.catalogItemId ? items.find((c) => c.id === m.catalogItemId) : undefined;
      if (m.catalogItemId && !item)
        throw badRequest('CATALOG_ITEM_NOT_FOUND', `Material ${i + 1}: artículo no encontrado.`);
      const description = m.description ?? item?.name;
      if (!description)
        throw badRequest('MATERIAL_INCOMPLETE', `Material ${i + 1}: indica la descripción.`);
      if (dec(m.quantity).lte(0))
        throw badRequest('INVALID_QUANTITY', `Material ${i + 1}: cantidad inválida.`);
      return {
        catalogItemId: item?.id ?? null,
        description,
        quantity: m.quantity,
        unit: m.unit ?? item?.unit ?? 'pieza',
        // Copia del precio al momento: cambios futuros del catálogo no alteran el registro.
        unitPrice: m.unitPrice !== undefined ? m.unitPrice : (item?.salePrice.toFixed(2) ?? null),
      };
    });
  }

  private async assertSaleOfCustomer(saleId: string, customerId: string) {
    const sale = await this.prisma.sale.findUnique({
      where: { id: saleId },
      select: { customerId: true },
    });
    if (!sale) throw notFound('Venta');
    if (sale.customerId !== customerId) {
      throw badRequest('SALE_CUSTOMER_MISMATCH', 'La venta pertenece a otro cliente.');
    }
  }

  private assertOpen(status: ServiceOrderStatus) {
    if (!OPEN.includes(status)) throw this.closed(status);
  }

  private closed(status?: ServiceOrderStatus) {
    return conflict(
      'SERVICE_ORDER_CLOSED',
      status
        ? `La orden está ${SERVICE_STATUS_LABEL[status].toLowerCase()} y ya no se puede modificar.`
        : 'La orden cambió de estado; recarga e inténtalo de nuevo.',
    );
  }

  private async transition(
    id: string,
    from: ServiceOrderStatus[],
    to: ServiceOrderStatus,
    data: Prisma.ServiceOrderUncheckedUpdateManyInput,
    userId: string,
    action: string,
    auditData?: Prisma.InputJsonValue,
  ) {
    const current = await this.get(id);
    if (!from.includes(current.status)) {
      throw conflict(
        'INVALID_STATUS_TRANSITION',
        `No se puede pasar de "${SERVICE_STATUS_LABEL[current.status]}" a "${SERVICE_STATUS_LABEL[to]}".`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.serviceOrder.updateMany({
        where: { id, status: { in: from } },
        data: { ...data, status: to },
      });
      if (count === 0) throw this.closed();
      await this.audit.log(
        { userId, entityType: 'ServiceOrder', entityId: id, action, data: auditData },
        tx,
      );
    });
  }
}
