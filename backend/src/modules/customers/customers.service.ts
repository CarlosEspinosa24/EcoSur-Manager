import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { conflict, notFound } from '../../common/errors.js';
import { paginate } from '../../common/dto/validators.js';
import { ZERO } from '../../common/money/money.js';
import { AuditService } from '../shared/audit.service.js';
import { CreateCustomerDto, ListCustomersQueryDto, UpdateCustomerDto } from './customers.dto.js';

export const normalizePhone = (phone?: string | null) => {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length ? digits : null;
};

const HISTORY_LIMIT = 50;

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(q: ListCustomersQueryDto) {
    const where: Prisma.CustomerWhereInput = {};
    if (q.status !== 'all') where.isActive = q.status === 'active';
    if (q.q) {
      const digits = normalizePhone(q.q);
      where.OR = [
        { name: { contains: q.q, mode: 'insensitive' } },
        { email: { contains: q.q.toLowerCase() } },
        ...(digits && digits.length >= 3 ? [{ phoneNormalized: { contains: digits } }] : []),
      ];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({ where, orderBy: { name: 'asc' }, ...paginate(q) }),
      this.prisma.customer.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) throw notFound('Cliente');
    const [balance, counts] = await Promise.all([this.balance(id), this.counts(id)]);
    return { ...customer, balance, counts };
  }

  /** Saldo pendiente = suma de saldos de ventas activas. */
  async balance(customerId: string) {
    const agg = await this.prisma.sale.aggregate({
      where: { customerId, status: 'ACTIVE' },
      _sum: { balance: true },
    });
    return (agg._sum.balance ?? ZERO).toFixed(2);
  }

  private async counts(customerId: string) {
    const where = { customerId };
    const [quotes, sales, payments, serviceOrders, warranties] = await Promise.all([
      this.prisma.quote.count({ where }),
      this.prisma.sale.count({ where }),
      this.prisma.payment.count({ where }),
      this.prisma.serviceOrder.count({ where }),
      this.prisma.warranty.count({ where }),
    ]);
    return { quotes, sales, payments, serviceOrders, warranties };
  }

  /** Historial de operaciones del cliente (las más recientes primero). */
  async history(id: string) {
    await this.ensureExists(id);
    const where = { customerId: id };
    const take = HISTORY_LIMIT;
    const [quotes, sales, payments, serviceOrders, warranties] = await Promise.all([
      this.prisma.quote.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          folio: true,
          status: true,
          total: true,
          createdAt: true,
          validUntil: true,
        },
      }),
      this.prisma.sale.findMany({
        where,
        take,
        orderBy: { saleDate: 'desc' },
        select: {
          id: true,
          folio: true,
          status: true,
          paymentStatus: true,
          total: true,
          balance: true,
          saleDate: true,
        },
      }),
      this.prisma.payment.findMany({
        where,
        take,
        orderBy: { paidAt: 'desc' },
        select: {
          id: true,
          folio: true,
          amount: true,
          methodName: true,
          status: true,
          paidAt: true,
          sale: { select: { id: true, folio: true } },
        },
      }),
      this.prisma.serviceOrder.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          folio: true,
          type: true,
          status: true,
          scheduledAt: true,
          completedAt: true,
        },
      }),
      this.prisma.warranty.findMany({
        where,
        take,
        orderBy: { startDate: 'desc' },
        select: {
          id: true,
          folio: true,
          type: true,
          status: true,
          itemDescription: true,
          startDate: true,
          endDate: true,
        },
      }),
    ]);
    return { quotes, sales, payments, serviceOrders, warranties };
  }

  async create(dto: CreateCustomerDto, userId: string) {
    const { allowDuplicate, ...data } = dto;
    const phoneNormalized = normalizePhone(data.phone);
    if (!allowDuplicate) await this.assertNoDuplicates(phoneNormalized, data.email ?? null);

    const customer = await this.prisma.customer.create({
      data: { ...data, phoneNormalized },
    });
    await this.audit.log({
      userId,
      entityType: 'Customer',
      entityId: customer.id,
      action: 'CREATED',
    });
    return customer;
  }

  async update(id: string, dto: UpdateCustomerDto, userId: string) {
    const current = await this.ensureExists(id);
    const { allowDuplicate, ...data } = dto;

    const phoneChanged = data.phone !== undefined && data.phone !== current.phone;
    const emailChanged = data.email !== undefined && data.email !== current.email;
    const phoneNormalized = data.phone !== undefined ? normalizePhone(data.phone) : undefined;

    if (!allowDuplicate && (phoneChanged || emailChanged)) {
      await this.assertNoDuplicates(
        phoneChanged ? (phoneNormalized ?? null) : null,
        emailChanged ? (data.email ?? null) : null,
        id,
      );
    }

    const customer = await this.prisma.customer.update({
      where: { id },
      data: { ...data, ...(phoneNormalized !== undefined && { phoneNormalized }) },
    });
    await this.audit.log({
      userId,
      entityType: 'Customer',
      entityId: id,
      action: 'UPDATED',
      data: { fields: Object.keys(data) },
    });
    return customer;
  }

  /** Desactivar conserva todo el historial; el cliente deja de aparecer en búsquedas por defecto. */
  async setActive(id: string, isActive: boolean, userId: string) {
    await this.ensureExists(id);
    const customer = await this.prisma.customer.update({ where: { id }, data: { isActive } });
    await this.audit.log({
      userId,
      entityType: 'Customer',
      entityId: id,
      action: isActive ? 'ACTIVATED' : 'DEACTIVATED',
    });
    return customer;
  }

  async ensureExists(id: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) throw notFound('Cliente');
    return customer;
  }

  /**
   * Duplicado "evidente" = mismo teléfono (7+ dígitos) o mismo correo.
   * Nombres iguales NO bloquean: puede haber dos "Juan Pérez" distintos.
   */
  private async assertNoDuplicates(phone: string | null, email: string | null, excludeId?: string) {
    const or: Prisma.CustomerWhereInput[] = [];
    if (phone && phone.length >= 7) or.push({ phoneNormalized: phone });
    if (email) or.push({ email });
    if (!or.length) return;

    const matches = await this.prisma.customer.findMany({
      where: { OR: or, ...(excludeId && { id: { not: excludeId } }) },
      select: { id: true, name: true, phone: true, email: true, isActive: true },
      take: 5,
    });
    if (matches.length) {
      throw conflict(
        'CUSTOMER_POSSIBLE_DUPLICATE',
        'Ya existe un cliente con el mismo teléfono o correo. Revisa si es la misma persona.',
        matches,
      );
    }
  }
}
