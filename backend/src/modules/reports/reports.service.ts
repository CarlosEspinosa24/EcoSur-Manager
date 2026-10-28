import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { badRequest } from '../../common/errors.js';
import {
  addDays,
  dateOnly,
  toZonedDateString,
  zonedMonthBounds,
  zonedRange,
} from '../../common/dates/business-time.js';
import { dec, ZERO } from '../../common/money/money.js';
import { SettingsService } from '../settings/settings.service.js';

interface Period {
  from: string;
  to: string;
  gte: Date;
  lt: Date;
  tz: string;
}

const money = (v: Prisma.Decimal | null | undefined) => (v ?? ZERO).toFixed(2);

/**
 * Indicadores y reportes calculados directamente con SQL sobre los datos reales.
 * "Vendido" = ventas activas registradas. "Cobrado" = pagos válidos recibidos.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async period(from?: string, to?: string): Promise<Period> {
    const tz = await this.settings.timezone();
    const month = zonedMonthBounds(new Date(), tz);
    const f = from ?? month.from;
    const t = to ?? month.to;
    if (f > t) throw badRequest('INVALID_PERIOD', 'La fecha inicial debe ser anterior a la final.');
    return { from: f, to: t, tz, ...zonedRange(f, t, tz) };
  }

  // ---------- Dashboard ----------

  async dashboard(from?: string, to?: string) {
    const p = await this.period(from, to);
    const today = toZonedDateString(new Date(), p.tz);
    const todayRange = zonedRange(today, today, p.tz);
    const todayDate = dateOnly(today);

    const salesIn = (gte: Date, lt: Date) =>
      this.prisma.sale.aggregate({
        where: { status: 'ACTIVE', saleDate: { gte, lt } },
        _sum: { total: true },
        _count: true,
      });
    const paymentsIn = (gte: Date, lt: Date) =>
      this.prisma.payment.aggregate({
        where: { status: 'VALID', paidAt: { gte, lt } },
        _sum: { amount: true },
        _count: true,
      });

    const expensesIn = (from: string, to: string) =>
      this.prisma.expense.aggregate({
        where: { status: 'VALID', expenseDate: { gte: dateOnly(from), lte: dateOnly(to) } },
        _sum: { amount: true },
        _count: true,
      });

    const [
      salesToday,
      salesPeriod,
      collectedToday,
      collectedPeriod,
      quoteGroups,
      acceptedPendingSale,
      receivables,
      openOrders,
      scheduledInstallations,
      upcoming,
      expiring,
      expensesToday,
      expensesPeriod,
    ] = await Promise.all([
      salesIn(todayRange.gte, todayRange.lt),
      salesIn(p.gte, p.lt),
      paymentsIn(todayRange.gte, todayRange.lt),
      paymentsIn(p.gte, p.lt),
      this.prisma.quote.groupBy({
        by: ['status'],
        _count: true,
        where: { status: { in: ['DRAFT', 'SENT', 'ACCEPTED'] } },
      }),
      this.prisma.quote.count({ where: { status: 'ACCEPTED', sale: null } }),
      this.prisma.sale.aggregate({
        where: { status: 'ACTIVE', balance: { gt: 0 } },
        _sum: { balance: true },
        _count: true,
      }),
      this.prisma.serviceOrder.groupBy({
        by: ['status'],
        _count: true,
        where: { status: { in: ['PENDING', 'SCHEDULED', 'IN_PROGRESS'] } },
      }),
      this.prisma.serviceOrder.count({
        where: { type: 'INSTALLATION', status: 'SCHEDULED', scheduledAt: { gte: todayRange.gte } },
      }),
      this.prisma.serviceOrder.findMany({
        where: {
          status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
          scheduledAt: { gte: todayRange.gte },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 5,
        select: {
          id: true,
          folio: true,
          type: true,
          status: true,
          scheduledAt: true,
          customer: { select: { id: true, name: true } },
        },
      }),
      this.prisma.warranty.count({
        where: { status: 'ACTIVE', endDate: { gte: todayDate, lte: dateOnly(addDays(today, 30)) } },
      }),
      expensesIn(today, today),
      expensesIn(p.from, p.to),
    ]);

    const quoteCount = (s: string) => quoteGroups.find((g) => g.status === s)?._count ?? 0;
    const orderCount = (s: string) => openOrders.find((g) => g.status === s)?._count ?? 0;

    return {
      period: { from: p.from, to: p.to, today },
      sales: {
        today: { count: salesToday._count, total: money(salesToday._sum.total) },
        period: { count: salesPeriod._count, total: money(salesPeriod._sum.total) },
      },
      collected: {
        today: { count: collectedToday._count, total: money(collectedToday._sum.amount) },
        period: { count: collectedPeriod._count, total: money(collectedPeriod._sum.amount) },
      },
      quotes: {
        draft: quoteCount('DRAFT'),
        pending: quoteCount('SENT'),
        accepted: quoteCount('ACCEPTED'),
        acceptedPendingSale,
      },
      receivables: { salesCount: receivables._count, balance: money(receivables._sum.balance) },
      services: {
        pending: orderCount('PENDING'),
        scheduled: orderCount('SCHEDULED'),
        inProgress: orderCount('IN_PROGRESS'),
        scheduledInstallations,
        upcoming,
      },
      warranties: { expiringIn30Days: expiring },
      expenses: {
        today: { count: expensesToday._count, total: money(expensesToday._sum.amount) },
        period: { count: expensesPeriod._count, total: money(expensesPeriod._sum.amount) },
      },
      /** Flujo neto del periodo: cobrado − gastos pagados (incluye compras de mercancía). */
      netCashFlow: dec(collectedPeriod._sum.amount)
        .minus(dec(expensesPeriod._sum.amount))
        .toFixed(2),
    };
  }

  // ---------- Reportes ----------

  /** Ventas registradas por día o mes (ventas activas; las canceladas se reportan aparte). */
  async sales(from: string | undefined, to: string | undefined, groupBy: 'day' | 'month') {
    const p = await this.period(from, to);
    const unit = groupBy === 'month' ? 'month' : 'day';
    const rows = await this.prisma.$queryRaw<
      { period: Date; count: bigint; total: Prisma.Decimal; balance: Prisma.Decimal }[]
    >`
      SELECT date_trunc(${unit}, sale_date AT TIME ZONE ${p.tz}) AS period,
             COUNT(*) AS count, SUM(total) AS total, SUM(balance) AS balance
      FROM sales
      WHERE status = 'ACTIVE' AND sale_date >= ${p.gte} AND sale_date < ${p.lt}
      GROUP BY 1 ORDER BY 1`;
    const cancelled = await this.prisma.sale.aggregate({
      where: { status: 'CANCELLED', saleDate: { gte: p.gte, lt: p.lt } },
      _count: true,
      _sum: { total: true },
    });
    const items = rows.map((r) => ({
      period: periodLabel(r.period, groupBy),
      count: Number(r.count),
      total: money(r.total),
      pendingBalance: money(r.balance),
    }));
    return {
      period: { from: p.from, to: p.to },
      items,
      totals: {
        count: items.reduce((a, r) => a + r.count, 0),
        total: items.reduce((a, r) => a.plus(r.total), ZERO).toFixed(2),
        pendingBalance: items.reduce((a, r) => a.plus(r.pendingBalance), ZERO).toFixed(2),
      },
      cancelled: { count: cancelled._count, total: money(cancelled._sum.total) },
    };
  }

  /** Ingresos efectivamente cobrados (pagos válidos), por periodo y por método. */
  async income(from: string | undefined, to: string | undefined, groupBy: 'day' | 'month') {
    const p = await this.period(from, to);
    const unit = groupBy === 'month' ? 'month' : 'day';
    const [rows, byMethod] = await Promise.all([
      this.prisma.$queryRaw<{ period: Date; count: bigint; total: Prisma.Decimal }[]>`
        SELECT date_trunc(${unit}, paid_at AT TIME ZONE ${p.tz}) AS period,
               COUNT(*) AS count, SUM(amount) AS total
        FROM payments
        WHERE status = 'VALID' AND paid_at >= ${p.gte} AND paid_at < ${p.lt}
        GROUP BY 1 ORDER BY 1`,
      this.prisma.payment.groupBy({
        by: ['methodName'],
        where: { status: 'VALID', paidAt: { gte: p.gte, lt: p.lt } },
        _sum: { amount: true },
        _count: true,
        orderBy: { methodName: 'asc' },
      }),
    ]);
    const items = rows.map((r) => ({
      period: periodLabel(r.period, groupBy),
      count: Number(r.count),
      total: money(r.total),
    }));
    return {
      period: { from: p.from, to: p.to },
      items,
      byMethod: byMethod.map((m) => ({
        method: m.methodName,
        count: m._count,
        total: money(m._sum.amount),
      })),
      totals: {
        count: items.reduce((a, r) => a + r.count, 0),
        total: items.reduce((a, r) => a.plus(r.total), ZERO).toFixed(2),
      },
    };
  }

  /** Saldos por cobrar agrupados por cliente (ventas activas con saldo). */
  async receivables() {
    const sales = await this.prisma.sale.findMany({
      where: { status: 'ACTIVE', balance: { gt: 0 } },
      orderBy: { saleDate: 'asc' },
      select: {
        id: true,
        folio: true,
        saleDate: true,
        total: true,
        balance: true,
        paymentStatus: true,
        customer: { select: { id: true, name: true, phone: true } },
      },
    });
    const byCustomer = new Map<
      string,
      {
        customer: { id: string; name: string; phone: string | null };
        salesCount: number;
        balance: Prisma.Decimal;
        oldestSaleDate: Date;
      }
    >();
    for (const s of sales) {
      const entry = byCustomer.get(s.customer.id) ?? {
        customer: s.customer,
        salesCount: 0,
        balance: ZERO,
        oldestSaleDate: s.saleDate,
      };
      entry.salesCount += 1;
      entry.balance = entry.balance.plus(s.balance);
      byCustomer.set(s.customer.id, entry);
    }
    const customers = [...byCustomer.values()]
      .sort((a, b) => b.balance.comparedTo(a.balance))
      .map((c) => ({ ...c, balance: c.balance.toFixed(2) }));
    return {
      customers,
      sales,
      totals: {
        salesCount: sales.length,
        balance: sales.reduce((a, s) => a.plus(s.balance), ZERO).toFixed(2),
      },
    };
  }

  /** Productos y servicios más vendidos (por importe neto de descuentos). */
  async topItems(from: string | undefined, to: string | undefined, limit: number) {
    const p = await this.period(from, to);
    const rows = await this.prisma.$queryRaw<
      {
        catalog_item_id: string | null;
        description: string;
        item_type: string;
        quantity: Prisma.Decimal;
        revenue: Prisma.Decimal;
        sales: bigint;
      }[]
    >`
      SELECT si.catalog_item_id,
             COALESCE(ci.name, si.description) AS description,
             si.item_type::text AS item_type,
             SUM(si.quantity) AS quantity,
             SUM(si.subtotal - si.discount_amount) AS revenue,
             COUNT(DISTINCT si.sale_id) AS sales
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      LEFT JOIN catalog_items ci ON ci.id = si.catalog_item_id
      WHERE s.status = 'ACTIVE' AND s.sale_date >= ${p.gte} AND s.sale_date < ${p.lt}
      GROUP BY si.catalog_item_id, COALESCE(ci.name, si.description), si.item_type
      ORDER BY revenue DESC
      LIMIT ${limit}`;
    return {
      period: { from: p.from, to: p.to },
      items: rows.map((r) => ({
        catalogItemId: r.catalog_item_id,
        description: r.description,
        itemType: r.item_type,
        quantity: dec(r.quantity).toString(),
        revenue: money(r.revenue),
        salesCount: Number(r.sales),
      })),
    };
  }

  /** Cotizaciones creadas en el periodo por estado y tasa de conversión. */
  async quotes(from?: string, to?: string) {
    const p = await this.period(from, to);
    const where = { createdAt: { gte: p.gte, lt: p.lt } };
    const [groups, converted] = await Promise.all([
      this.prisma.quote.groupBy({ by: ['status'], where, _count: true, _sum: { total: true } }),
      this.prisma.quote.count({ where: { ...where, sale: { isNot: null } } }),
    ]);
    const total = groups.reduce((a, g) => a + g._count, 0);
    const issued = groups.filter((g) => g.status !== 'DRAFT').reduce((a, g) => a + g._count, 0);
    return {
      period: { from: p.from, to: p.to },
      byStatus: groups.map((g) => ({
        status: g.status,
        count: g._count,
        total: money(g._sum.total),
      })),
      totals: {
        count: total,
        issued,
        convertedToSale: converted,
        conversionRate: issued ? Math.round((converted / issued) * 1000) / 10 : 0,
      },
    };
  }

  /** Órdenes de servicio: completadas en el periodo y pendientes actuales. */
  async serviceOrders(from?: string, to?: string) {
    const p = await this.period(from, to);
    const [completed, open, cancelled] = await Promise.all([
      this.prisma.serviceOrder.groupBy({
        by: ['type'],
        where: { status: 'COMPLETED', completedAt: { gte: p.gte, lt: p.lt } },
        _count: true,
      }),
      this.prisma.serviceOrder.groupBy({
        by: ['status', 'type'],
        where: { status: { in: ['PENDING', 'SCHEDULED', 'IN_PROGRESS'] } },
        _count: true,
      }),
      this.prisma.serviceOrder.count({
        where: { status: 'CANCELLED', cancelledAt: { gte: p.gte, lt: p.lt } },
      }),
    ]);
    return {
      period: { from: p.from, to: p.to },
      completedByType: completed.map((g) => ({ type: g.type, count: g._count })),
      open: open.map((g) => ({ status: g.status, type: g.type, count: g._count })),
      totals: {
        completed: completed.reduce((a, g) => a + g._count, 0),
        open: open.reduce((a, g) => a + g._count, 0),
        cancelled,
      },
    };
  }
}

function periodLabel(d: Date, groupBy: 'day' | 'month') {
  // date_trunc(... AT TIME ZONE tz) devuelve la hora local "sin zona": se lee en UTC tal cual.
  const iso = d.toISOString();
  return groupBy === 'month' ? iso.slice(0, 7) : iso.slice(0, 10);
}

/** Número simple (p. ej. un importe "-150.00"): se exporta tal cual para que Excel lo sume. */
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;
/**
 * Inicio peligroso de una celda (inyección de fórmulas, OWASP "CSV Injection"): = + - @ y sus
 * variantes de ancho completo, también tras espacios o caracteres de control/invisibles que Excel
 * ignora, y un tabulador o retorno de carro inicial.
 */
const FORMULA_START = /^[\s\p{Cc}\p{Cf}\u00a0\u2000-\u200f\u2028\u2029\u3000]*[=+\-@\uff1d\uff0b\uff0d\uff20]|^[\t\r]/u;

/**
 * Neutraliza un texto que Excel tomaría como fórmula anteponiendo un apóstrofo: Excel lo muestra como
 * texto. Afecta, por ejemplo, a un teléfono "+52 55 1234 5678" (sin esto, Excel muestra #¿NOMBRE?)
 * o a un nombre "=HIPERVINCULO(…)". Los importes negativos ("-150.00") no se tocan.
 */
export function neutralizeFormula(s: string): string {
  if (s.startsWith('-') && PLAIN_NUMBER.test(s)) return s;
  return FORMULA_START.test(s) ? `'${s}` : s;
}

/**
 * Convierte filas a CSV (separador coma, comillas dobles, BOM para que Excel lea acentos).
 * Los textos que Excel interpretaría como fórmula se neutralizan (ver neutralizeFormula).
 */
export function toCsv(rows: Record<string, unknown>[], columns: { key: string; label: string }[]) {
  const toText = (v: unknown): string => {
    if (typeof v === 'string') return neutralizeFormula(v);
    if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return `${v}`;
    if (v === null || v === undefined) return '';
    return neutralizeFormula(JSON.stringify(v));
  };
  const escape = (v: unknown) => {
    const s = toText(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => escape(c.label)).join(',')];
  for (const r of rows) lines.push(columns.map((c) => escape(r[c.key])).join(','));
  return '﻿' + lines.join('\r\n');
}
