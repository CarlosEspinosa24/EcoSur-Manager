import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { badRequest, conflict, notFound, unprocessable } from '../../common/errors.js';
import { paginate } from '../../common/dto/validators.js';
import { zonedRange } from '../../common/dates/business-time.js';
import { dec, formatMoney } from '../../common/money/money.js';
import { AuditService } from '../shared/audit.service.js';
import { FolioService } from '../shared/folio.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { CreatePaymentDto, ListPaymentsQueryDto } from './sales.dto.js';
import { lockSale, recalcSale } from './sales.service.js';

const isClientRequestConflict = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError &&
  e.code === 'P2002' &&
  JSON.stringify(e.meta ?? {}).includes('client_request_id');

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly folios: FolioService,
    private readonly settings: SettingsService,
  ) {}

  async list(q: ListPaymentsQueryDto) {
    const where: Prisma.PaymentWhereInput = {};
    if (q.saleId) where.saleId = q.saleId;
    if (q.customerId) where.customerId = q.customerId;
    if (q.paymentMethodId) where.paymentMethodId = q.paymentMethodId;
    if (q.status) where.status = q.status;
    if (q.from || q.to) {
      const r = zonedRange(
        q.from ?? '2000-01-01',
        q.to ?? '2999-12-31',
        await this.settings.timezone(),
      );
      where.paidAt = { gte: r.gte, lt: r.lt };
    }
    if (q.q) {
      where.OR = [
        { folio: { contains: q.q, mode: 'insensitive' } },
        { reference: { contains: q.q, mode: 'insensitive' } },
        { customer: { name: { contains: q.q, mode: 'insensitive' } } },
      ];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        orderBy: { paidAt: 'desc' },
        include: {
          customer: { select: { id: true, name: true } },
          sale: { select: { id: true, folio: true } },
        },
        ...paginate(q),
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true } },
        sale: { select: { id: true, folio: true, total: true, balance: true, currency: true } },
      },
    });
    if (!payment) throw notFound('Pago');
    return payment;
  }

  /**
   * Registra un pago completo o parcial.
   * - Idempotente por `clientRequestId` (reintentos no duplican el pago).
   * - Bloquea la venta para que dos pagos simultáneos no rebasen el saldo.
   */
  async create(dto: CreatePaymentDto, userId: string) {
    const existing = await this.prisma.payment.findUnique({
      where: { clientRequestId: dto.clientRequestId },
    });
    if (existing) return this.assertSameRequest(existing, dto);

    const amount = dec(dto.amount);
    if (amount.lte(0)) throw badRequest('INVALID_AMOUNT', 'El importe debe ser mayor a 0.');

    const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
    if (paidAt.getTime() > Date.now() + 5 * 60_000) {
      throw badRequest('INVALID_DATE', 'La fecha del pago no puede estar en el futuro.');
    }

    const method = await this.prisma.paymentMethod.findUnique({
      where: { id: dto.paymentMethodId },
    });
    if (!method || !method.isActive) {
      throw badRequest('PAYMENT_METHOD_INVALID', 'Método de pago no válido o inactivo.');
    }
    const tz = await this.settings.timezone();

    try {
      const payment = await this.prisma.$transaction(async (tx) => {
        const sale = await lockSale(tx, dto.saleId);
        if (sale.status !== 'ACTIVE') {
          throw conflict('SALE_CANCELLED', 'No se pueden registrar pagos en una venta cancelada.');
        }
        if (dec(sale.balance).lte(0)) {
          throw conflict('SALE_ALREADY_PAID', 'La venta ya está pagada por completo.');
        }
        if (amount.gt(sale.balance)) {
          throw unprocessable(
            'PAYMENT_EXCEEDS_BALANCE',
            `El importe excede el saldo pendiente (${formatMoney(sale.balance, sale.currency)}).`,
            { balance: sale.balance.toFixed(2) },
          );
        }

        const created = await tx.payment.create({
          data: {
            folio: await this.folios.next(tx, 'PAYMENT', tz, paidAt),
            saleId: sale.id,
            customerId: sale.customerId,
            paymentMethodId: method.id,
            methodName: method.name,
            amount: amount.toFixed(2),
            paidAt,
            reference: dto.reference,
            notes: dto.notes,
            clientRequestId: dto.clientRequestId,
          },
        });
        const updated = await recalcSale(tx, sale.id);
        await this.audit.log(
          {
            userId,
            entityType: 'Payment',
            entityId: created.id,
            action: 'CREATED',
            data: { sale: sale.folio, amount: amount.toFixed(2), method: method.name },
          },
          tx,
        );
        await this.audit.log(
          {
            userId,
            entityType: 'Sale',
            entityId: sale.id,
            action: 'PAYMENT_ADDED',
            data: {
              payment: created.folio,
              amount: amount.toFixed(2),
              balance: updated.balance.toFixed(2),
            },
          },
          tx,
        );
        return created;
      });
      return this.get(payment.id);
    } catch (e) {
      if (isClientRequestConflict(e)) {
        const again = await this.prisma.payment.findUniqueOrThrow({
          where: { clientRequestId: dto.clientRequestId },
        });
        return this.assertSameRequest(again, dto);
      }
      throw e;
    }
  }

  /** Cancela un pago (queda registrado como cancelado) y recalcula el saldo de la venta. */
  async cancel(id: string, reason: string, userId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    if (!payment) throw notFound('Pago');

    await this.prisma.$transaction(async (tx) => {
      const sale = await lockSale(tx, payment.saleId);
      const { count } = await tx.payment.updateMany({
        where: { id, status: 'VALID' },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason },
      });
      if (count === 0) throw conflict('PAYMENT_ALREADY_CANCELLED', 'El pago ya estaba cancelado.');
      const updated = await recalcSale(tx, sale.id);
      await this.audit.log(
        { userId, entityType: 'Payment', entityId: id, action: 'CANCELLED', data: { reason } },
        tx,
      );
      await this.audit.log(
        {
          userId,
          entityType: 'Sale',
          entityId: sale.id,
          action: 'PAYMENT_CANCELLED',
          data: {
            payment: payment.folio,
            amount: payment.amount.toFixed(2),
            balance: updated.balance.toFixed(2),
          },
        },
        tx,
      );
    });
    return this.get(id);
  }

  /** Un mismo clientRequestId con datos diferentes indica un error de la app, no un reintento. */
  private async assertSameRequest(
    existing: { id: string; saleId: string; amount: Prisma.Decimal },
    dto: CreatePaymentDto,
  ) {
    if (existing.saleId !== dto.saleId || !dec(existing.amount).equals(dto.amount)) {
      throw conflict(
        'IDEMPOTENCY_KEY_REUSED',
        'Este identificador de solicitud ya se usó para otro pago.',
      );
    }
    return this.get(existing.id);
  }
}
