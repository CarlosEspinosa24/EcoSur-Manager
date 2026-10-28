import { Injectable } from '@nestjs/common';
import { Expense, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { badRequest, conflict, notFound } from '../../common/errors.js';
import { paginate } from '../../common/dto/validators.js';
import {
  dateOnly,
  dateOnlyToString,
  parseDateString,
  toZonedDateString,
} from '../../common/dates/business-time.js';
import { dec, ZERO } from '../../common/money/money.js';
import { AuditService } from '../shared/audit.service.js';
import { FolioService } from '../shared/folio.service.js';
import { StorageService } from '../shared/storage.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  CreateExpenseCategoryDto,
  CreateExpenseDto,
  ListExpensesQueryDto,
  UpdateExpenseCategoryDto,
  UpdateExpenseDto,
} from './expenses.dto.js';

const DETAIL_INCLUDE = {
  category: { select: { id: true, name: true, isMerchandise: true } },
  sale: { select: { id: true, folio: true, customer: { select: { id: true, name: true } } } },
  serviceOrder: {
    select: { id: true, folio: true, type: true, customer: { select: { id: true, name: true } } },
  },
} satisfies Prisma.ExpenseInclude;

const isClientRequestConflict = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError &&
  e.code === 'P2002' &&
  JSON.stringify(e.meta ?? {}).includes('client_request_id');

/** Mediodía UTC del día indicado: el folio toma el año correcto en cualquier zona de América. */
const noonOf = (date: string) => {
  const { year, month, day } = parseDateString(date);
  return new Date(Date.UTC(year, month - 1, day, 12));
};

/** Gastos y compras del negocio: se registran, se corrigen y se cancelan (nunca se borran). */
@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly folios: FolioService,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
  ) {}

  async list(q: ListExpensesQueryDto) {
    const where: Prisma.ExpenseWhereInput = {};
    if (q.status) where.status = q.status;
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.paymentMethodId) where.paymentMethodId = q.paymentMethodId;
    if (q.saleId) where.saleId = q.saleId;
    if (q.serviceOrderId) where.serviceOrderId = q.serviceOrderId;
    if (q.from || q.to) {
      where.expenseDate = {
        ...(q.from ? { gte: dateOnly(q.from) } : {}),
        ...(q.to ? { lte: dateOnly(q.to) } : {}),
      };
    }
    if (q.q) {
      where.OR = [
        { folio: { contains: q.q, mode: 'insensitive' } },
        { description: { contains: q.q, mode: 'insensitive' } },
        { supplier: { contains: q.q, mode: 'insensitive' } },
        { reference: { contains: q.q, mode: 'insensitive' } },
        { category: { name: { contains: q.q, mode: 'insensitive' } } },
      ];
    }
    // La suma solo considera gastos válidos, salvo que se pidan expresamente los cancelados.
    const sumWhere: Prisma.ExpenseWhereInput = q.status ? where : { ...where, status: 'VALID' };
    const [items, total, sum] = await this.prisma.$transaction([
      this.prisma.expense.findMany({
        where,
        orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
        include: { category: { select: { id: true, name: true, isMerchandise: true } } },
        ...paginate(q),
      }),
      this.prisma.expense.count({ where }),
      this.prisma.expense.aggregate({ where: sumWhere, _sum: { amount: true } }),
    ]);
    return {
      items,
      total,
      page: q.page,
      pageSize: q.pageSize,
      totalAmount: (sum._sum.amount ?? ZERO).toFixed(2),
    };
  }

  async get(id: string) {
    const expense = await this.prisma.expense.findUnique({
      where: { id },
      include: DETAIL_INCLUDE,
    });
    if (!expense) throw notFound('Gasto');
    return expense;
  }

  history(id: string) {
    return this.audit.history('Expense', id);
  }

  /** Registra un gasto. Idempotente por `clientRequestId` (un reintento no lo duplica). */
  async create(dto: CreateExpenseDto, userId: string) {
    const existing = await this.prisma.expense.findUnique({
      where: { clientRequestId: dto.clientRequestId },
    });
    if (existing) return this.assertSameRequest(existing, dto);

    const tz = await this.settings.timezone();
    const amount = this.validAmount(dto.amount);
    const date = this.validDate(dto.expenseDate ?? toZonedDateString(new Date(), tz), tz);
    await this.validCategory(dto.categoryId, true);
    const method = dto.paymentMethodId ? await this.validMethod(dto.paymentMethodId) : null;
    await this.validLinks(dto.saleId, dto.serviceOrderId);

    try {
      const expense = await this.prisma.$transaction(async (tx) => {
        const created = await tx.expense.create({
          data: {
            folio: await this.folios.next(tx, 'EXPENSE', tz, noonOf(date)),
            categoryId: dto.categoryId,
            description: dto.description,
            amount: amount.toFixed(2),
            expenseDate: dateOnly(date),
            paymentMethodId: method?.id ?? null,
            methodName: method?.name ?? null,
            supplier: dto.supplier,
            reference: dto.reference,
            notes: dto.notes,
            saleId: dto.saleId ?? null,
            serviceOrderId: dto.serviceOrderId ?? null,
            clientRequestId: dto.clientRequestId,
          },
        });
        await this.audit.log(
          {
            userId,
            entityType: 'Expense',
            entityId: created.id,
            action: 'CREATED',
            data: { amount: amount.toFixed(2), date, description: dto.description },
          },
          tx,
        );
        return created;
      });
      return this.get(expense.id);
    } catch (e) {
      if (isClientRequestConflict(e)) {
        const again = await this.prisma.expense.findUniqueOrThrow({
          where: { clientRequestId: dto.clientRequestId },
        });
        return this.assertSameRequest(again, dto);
      }
      throw e;
    }
  }

  /** Corrige un gasto válido. La bitácora guarda el valor anterior y el nuevo de cada campo. */
  async update(id: string, dto: UpdateExpenseDto, userId: string) {
    const current = await this.prisma.expense.findUnique({ where: { id } });
    if (!current) throw notFound('Gasto');
    if (current.status !== 'VALID') {
      throw conflict('EXPENSE_CANCELLED', 'Un gasto cancelado ya no se puede modificar.');
    }

    const tz = await this.settings.timezone();
    const data: Prisma.ExpenseUncheckedUpdateInput = {};
    if (dto.amount !== undefined) data.amount = this.validAmount(dto.amount).toFixed(2);
    if (dto.expenseDate !== undefined)
      data.expenseDate = dateOnly(this.validDate(dto.expenseDate, tz));
    if (dto.categoryId !== undefined && dto.categoryId !== current.categoryId) {
      await this.validCategory(dto.categoryId, true);
      data.categoryId = dto.categoryId;
    }
    if (dto.paymentMethodId !== undefined && dto.paymentMethodId !== current.paymentMethodId) {
      const method = dto.paymentMethodId ? await this.validMethod(dto.paymentMethodId) : null;
      data.paymentMethodId = method?.id ?? null;
      data.methodName = method?.name ?? null;
    }
    if (dto.saleId !== undefined || dto.serviceOrderId !== undefined) {
      await this.validLinks(dto.saleId, dto.serviceOrderId);
      if (dto.saleId !== undefined) data.saleId = dto.saleId;
      if (dto.serviceOrderId !== undefined) data.serviceOrderId = dto.serviceOrderId;
    }
    if (dto.description !== undefined) data.description = dto.description;
    for (const field of ['supplier', 'reference', 'notes'] as const) {
      if (dto[field] !== undefined) data[field] = dto[field];
    }

    const changes = changedFields(current, data);
    if (!Object.keys(changes).length) return this.get(id);

    await this.prisma.$transaction(async (tx) => {
      // Solo si sigue válido: una cancelación simultánea gana.
      const { count } = await tx.expense.updateMany({ where: { id, status: 'VALID' }, data });
      if (count === 0) {
        throw conflict('EXPENSE_CANCELLED', 'Un gasto cancelado ya no se puede modificar.');
      }
      await this.audit.log(
        { userId, entityType: 'Expense', entityId: id, action: 'UPDATED', data: { changes } },
        tx,
      );
    });
    return this.get(id);
  }

  /** Cancela un gasto: deja de sumar en reportes, pero queda registrado con su motivo. */
  async cancel(id: string, reason: string, userId: string) {
    const expense = await this.prisma.expense.findUnique({ where: { id } });
    if (!expense) throw notFound('Gasto');
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.expense.updateMany({
        where: { id, status: 'VALID' },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason },
      });
      if (count === 0) throw conflict('EXPENSE_ALREADY_CANCELLED', 'El gasto ya estaba cancelado.');
      await this.audit.log(
        {
          userId,
          entityType: 'Expense',
          entityId: id,
          action: 'CANCELLED',
          data: { reason, amount: expense.amount.toFixed(2) },
        },
        tx,
      );
    });
    return this.get(id);
  }

  // ---------- Comprobante (foto del ticket o factura) ----------

  async setReceipt(id: string, buffer: Buffer, userId: string) {
    const expense = await this.get(id);
    if (expense.status !== 'VALID') {
      throw conflict('EXPENSE_CANCELLED', 'Un gasto cancelado ya no se puede modificar.');
    }
    const saved = await this.storage.saveImage('expense-receipts', buffer);
    await this.prisma.expense.update({ where: { id }, data: { receiptPath: saved.key } });
    if (expense.receiptPath) await this.storage.remove(expense.receiptPath);
    await this.audit.log({
      userId,
      entityType: 'Expense',
      entityId: id,
      action: expense.receiptPath ? 'RECEIPT_REPLACED' : 'RECEIPT_ADDED',
    });
    return this.get(id);
  }

  async readReceipt(id: string) {
    const expense = await this.get(id);
    if (!expense.receiptPath) throw notFound('Comprobante');
    const buffer = await this.storage.read(expense.receiptPath);
    return {
      buffer,
      mimeType: this.storage.detectImage(buffer)?.mime ?? 'application/octet-stream',
    };
  }

  async removeReceipt(id: string, userId: string) {
    const expense = await this.get(id);
    if (!expense.receiptPath) return;
    if (expense.status !== 'VALID') {
      throw conflict('EXPENSE_CANCELLED', 'Un gasto cancelado ya no se puede modificar.');
    }
    await this.prisma.expense.update({ where: { id }, data: { receiptPath: null } });
    await this.storage.remove(expense.receiptPath);
    await this.audit.log({
      userId,
      entityType: 'Expense',
      entityId: id,
      action: 'RECEIPT_REMOVED',
    });
  }

  // ---------- Categorías ----------

  listCategories(includeInactive = false) {
    return this.prisma.expenseCategory.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async createCategory(dto: CreateExpenseCategoryDto, userId: string) {
    await this.assertCategoryNameFree(dto.name);
    const c = await this.prisma.expenseCategory.create({ data: dto });
    await this.audit.log({
      userId,
      entityType: 'ExpenseCategory',
      entityId: c.id,
      action: 'CREATED',
      data: { ...dto },
    });
    return c;
  }

  async updateCategory(id: string, dto: UpdateExpenseCategoryDto, userId: string) {
    if (!(await this.prisma.expenseCategory.findUnique({ where: { id } }))) {
      throw notFound('Categoría');
    }
    if (dto.name) await this.assertCategoryNameFree(dto.name, id);
    const c = await this.prisma.expenseCategory.update({ where: { id }, data: dto });
    await this.audit.log({
      userId,
      entityType: 'ExpenseCategory',
      entityId: id,
      action: 'UPDATED',
      data: { ...dto },
    });
    return c;
  }

  // ---------- Validaciones ----------

  private validAmount(value: string) {
    const amount = dec(value);
    if (amount.lte(0)) throw badRequest('INVALID_AMOUNT', 'El importe debe ser mayor a 0.');
    return amount;
  }

  /** La fecha no puede ser posterior a hoy (en la zona horaria del negocio). */
  private validDate(date: string, tz: string) {
    if (date > toZonedDateString(new Date(), tz)) {
      throw badRequest('INVALID_DATE', 'La fecha del gasto no puede estar en el futuro.');
    }
    return date;
  }

  private async validCategory(id: string, mustBeActive: boolean) {
    const category = await this.prisma.expenseCategory.findUnique({ where: { id } });
    if (!category || (mustBeActive && !category.isActive)) {
      throw badRequest('EXPENSE_CATEGORY_INVALID', 'Categoría de gasto no válida o inactiva.');
    }
    return category;
  }

  private async validMethod(id: string) {
    const method = await this.prisma.paymentMethod.findUnique({ where: { id } });
    if (!method || !method.isActive) {
      throw badRequest('PAYMENT_METHOD_INVALID', 'Método de pago no válido o inactivo.');
    }
    return method;
  }

  private async validLinks(saleId?: string | null, serviceOrderId?: string | null) {
    if (saleId && !(await this.prisma.sale.findUnique({ where: { id: saleId } }))) {
      throw notFound('Venta');
    }
    if (
      serviceOrderId &&
      !(await this.prisma.serviceOrder.findUnique({ where: { id: serviceOrderId } }))
    ) {
      throw notFound('Orden de servicio');
    }
  }

  private async assertCategoryNameFree(name: string, exceptId?: string) {
    const same = await this.prisma.expenseCategory.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (same) throw conflict('EXPENSE_CATEGORY_EXISTS', `Ya existe la categoría "${same.name}".`);
  }

  /** Un mismo clientRequestId con datos diferentes indica un error de la app, no un reintento. */
  private async assertSameRequest(existing: Expense, dto: CreateExpenseDto) {
    if (existing.categoryId !== dto.categoryId || !dec(existing.amount).equals(dto.amount)) {
      throw conflict(
        'IDEMPOTENCY_KEY_REUSED',
        'Este identificador de solicitud ya se usó para otro gasto.',
      );
    }
    return this.get(existing.id);
  }
}

/** Campos que cambian de verdad, con su valor anterior y nuevo (texto legible para la bitácora). */
function changedFields(current: Expense, data: Prisma.ExpenseUncheckedUpdateInput) {
  const show = (v: unknown): string | null => {
    if (v === null || v === undefined) return null;
    if (v instanceof Date) return dateOnlyToString(v);
    if (v instanceof Prisma.Decimal) return v.toString();
    return typeof v === 'string' ? v : JSON.stringify(v);
  };
  const changes: Record<string, { from: string | null; to: string | null }> = {};
  for (const [key, value] of Object.entries(data)) {
    const before = show(current[key as keyof Expense]);
    const after = key === 'amount' ? dec(value as string).toFixed(2) : show(value);
    const beforeNorm = key === 'amount' && before !== null ? dec(before).toFixed(2) : before;
    if (beforeNorm !== after) changes[key] = { from: beforeNorm, to: after };
  }
  return changes;
}
