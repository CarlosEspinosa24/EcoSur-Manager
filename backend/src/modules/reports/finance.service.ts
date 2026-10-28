import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { notFound } from '../../common/errors.js';
import { dateOnly, dateOnlyToString } from '../../common/dates/business-time.js';
import { dec, round2, ZERO } from '../../common/money/money.js';
import { ReportsService } from './reports.service.js';

const money = (v: Prisma.Decimal | null | undefined) => round2(v ?? ZERO).toFixed(2);

/** Porcentaje con un decimal (12.3), o null si no hay base para calcularlo. */
const percent = (part: Prisma.Decimal, whole: Prisma.Decimal) =>
  whole.isZero() ? null : part.div(whole).times(100).toDecimalPlaces(1).toNumber();

const NO_METHOD = 'Sin indicar';

/**
 * Finanzas: gastos, utilidad y flujo de efectivo.
 * - Utilidad (devengada): ventas del periodo sin impuestos − costo de lo vendido − gastos de operación.
 *   Las compras de mercancía no se restan como gasto: su costo entra al venderse (costo del catálogo).
 * - Flujo de efectivo: pagos recibidos (entradas) − gastos pagados (salidas), incluidas las compras.
 */
@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: ReportsService,
  ) {}

  /** Gastos válidos del periodo: por día/mes, por categoría y por método de pago. */
  async expenses(from: string | undefined, to: string | undefined, groupBy: 'day' | 'month') {
    const p = await this.reports.period(from, to);
    const unit = groupBy === 'month' ? 'month' : 'day';
    const f = dateOnly(p.from);
    const t = dateOnly(p.to);
    const [rows, byCategory, byMethod] = await Promise.all([
      this.prisma.$queryRaw<{ period: Date; count: bigint; total: Prisma.Decimal }[]>`
        SELECT date_trunc(${unit}, expense_date::timestamp) AS period,
               COUNT(*) AS count, SUM(amount) AS total
        FROM expenses
        WHERE status = 'VALID' AND expense_date >= ${p.from}::date AND expense_date <= ${p.to}::date
        GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<
        {
          id: string;
          name: string;
          is_merchandise: boolean;
          count: bigint;
          total: Prisma.Decimal;
        }[]
      >`
        SELECT c.id, c.name, c.is_merchandise, COUNT(*) AS count, SUM(e.amount) AS total
        FROM expenses e JOIN expense_categories c ON c.id = e.category_id
        WHERE e.status = 'VALID' AND e.expense_date >= ${p.from}::date AND e.expense_date <= ${p.to}::date
        GROUP BY c.id, c.name, c.is_merchandise
        ORDER BY total DESC, c.name`,
      this.prisma.expense.groupBy({
        by: ['methodName'],
        where: { status: 'VALID', expenseDate: { gte: f, lte: t } },
        _sum: { amount: true },
        _count: true,
        orderBy: { methodName: 'asc' },
      }),
    ]);
    const categories = byCategory.map((c) => ({
      categoryId: c.id,
      name: c.name,
      isMerchandise: c.is_merchandise,
      count: Number(c.count),
      total: money(c.total),
    }));
    const sumOf = (list: typeof categories) => list.reduce((a, c) => a.plus(c.total), ZERO);
    return {
      period: { from: p.from, to: p.to },
      items: rows.map((r) => ({
        period: periodLabel(r.period, groupBy),
        count: Number(r.count),
        total: money(r.total),
      })),
      byCategory: categories,
      byMethod: byMethod.map((m) => ({
        method: m.methodName ?? NO_METHOD,
        count: m._count,
        total: money(m._sum.amount),
      })),
      totals: {
        count: categories.reduce((a, c) => a + c.count, 0),
        total: sumOf(categories).toFixed(2),
        operating: sumOf(categories.filter((c) => !c.isMerchandise)).toFixed(2),
        merchandise: sumOf(categories.filter((c) => c.isMerchandise)).toFixed(2),
      },
    };
  }

  /** Gastos válidos del periodo, uno por renglón (para exportar a CSV). */
  async expenseRows(from?: string, to?: string) {
    const p = await this.reports.period(from, to);
    const rows = await this.prisma.expense.findMany({
      where: { status: 'VALID', expenseDate: { gte: dateOnly(p.from), lte: dateOnly(p.to) } },
      orderBy: [{ expenseDate: 'asc' }, { folio: 'asc' }],
      include: {
        category: { select: { name: true } },
        sale: { select: { folio: true } },
        serviceOrder: { select: { folio: true } },
      },
    });
    return {
      period: { from: p.from, to: p.to },
      rows: rows.map((e) => ({
        date: dateOnlyToString(e.expenseDate),
        folio: e.folio,
        category: e.category.name,
        description: e.description,
        supplier: e.supplier,
        method: e.methodName ?? NO_METHOD,
        reference: e.reference,
        amount: e.amount.toFixed(2),
        sale: e.sale?.folio ?? '',
        serviceOrder: e.serviceOrder?.folio ?? '',
      })),
    };
  }

  /** Estado de resultados simple del periodo. */
  async profit(from?: string, to?: string) {
    const p = await this.reports.period(from, to);
    const [sales, cost, expenses] = await Promise.all([
      this.prisma.sale.aggregate({
        where: { status: 'ACTIVE', saleDate: { gte: p.gte, lt: p.lt } },
        _sum: { subtotal: true, discountTotal: true, taxTotal: true, total: true },
        _count: true,
      }),
      this.prisma.$queryRaw<
        {
          cost: Prisma.Decimal | null;
          products_without_cost: bigint;
          services_without_cost: bigint;
          revenue_without_cost: Prisma.Decimal | null;
        }[]
      >`
        SELECT SUM(si.quantity * COALESCE(si.unit_cost, ci.cost)) AS cost,
               COUNT(*) FILTER (WHERE si.item_type = 'PRODUCT'
                                  AND COALESCE(si.unit_cost, ci.cost) IS NULL) AS products_without_cost,
               COUNT(*) FILTER (WHERE si.item_type = 'SERVICE'
                                  AND COALESCE(si.unit_cost, ci.cost) IS NULL) AS services_without_cost,
               SUM(si.subtotal - si.discount_amount)
                 FILTER (WHERE si.item_type = 'PRODUCT'
                           AND COALESCE(si.unit_cost, ci.cost) IS NULL) AS revenue_without_cost
        FROM sale_items si
        JOIN sales s ON s.id = si.sale_id
        LEFT JOIN catalog_items ci ON ci.id = si.catalog_item_id
        WHERE s.status = 'ACTIVE' AND s.sale_date >= ${p.gte} AND s.sale_date < ${p.lt}`,
      this.prisma.$queryRaw<
        {
          id: string;
          name: string;
          is_merchandise: boolean;
          count: bigint;
          total: Prisma.Decimal;
        }[]
      >`
        SELECT c.id, c.name, c.is_merchandise, COUNT(*) AS count, SUM(e.amount) AS total
        FROM expenses e JOIN expense_categories c ON c.id = e.category_id
        WHERE e.status = 'VALID' AND e.expense_date >= ${p.from}::date AND e.expense_date <= ${p.to}::date
        GROUP BY c.id, c.name, c.is_merchandise
        ORDER BY total DESC, c.name`,
    ]);

    const revenue = dec(sales._sum.subtotal).minus(dec(sales._sum.discountTotal));
    const costOfSales = round2(cost[0]?.cost ?? ZERO);
    const grossProfit = revenue.minus(costOfSales);
    const operating = expenses.filter((e) => !e.is_merchandise);
    const operatingTotal = operating.reduce((a, e) => a.plus(e.total), ZERO);
    const merchandiseTotal = expenses
      .filter((e) => e.is_merchandise)
      .reduce((a, e) => a.plus(e.total), ZERO);
    const netProfit = grossProfit.minus(operatingTotal);

    return {
      period: { from: p.from, to: p.to },
      sales: {
        count: sales._count,
        revenue: money(revenue),
        discounts: money(sales._sum.discountTotal),
        tax: money(sales._sum.taxTotal),
        total: money(sales._sum.total),
      },
      costOfSales: {
        total: costOfSales.toFixed(2),
        productsWithoutCost: Number(cost[0]?.products_without_cost ?? 0),
        servicesWithoutCost: Number(cost[0]?.services_without_cost ?? 0),
        revenueWithoutCost: money(cost[0]?.revenue_without_cost),
      },
      grossProfit: money(grossProfit),
      grossMargin: percent(grossProfit, revenue),
      expenses: {
        operating: money(operatingTotal),
        byCategory: operating.map((e) => ({
          categoryId: e.id,
          name: e.name,
          count: Number(e.count),
          total: money(e.total),
        })),
        merchandisePurchases: money(merchandiseTotal),
      },
      netProfit: money(netProfit),
      netMargin: percent(netProfit, revenue),
    };
  }

  /** Entradas (pagos válidos) y salidas (gastos válidos) por día o mes, con saldo acumulado. */
  async cashFlow(from: string | undefined, to: string | undefined, groupBy: 'day' | 'month') {
    const p = await this.reports.period(from, to);
    const unit = groupBy === 'month' ? 'month' : 'day';
    const f = dateOnly(p.from);
    const t = dateOnly(p.to);
    const [inRows, outRows, inByMethod, outByMethod] = await Promise.all([
      this.prisma.$queryRaw<{ period: Date; total: Prisma.Decimal }[]>`
        SELECT date_trunc(${unit}, paid_at AT TIME ZONE ${p.tz}) AS period, SUM(amount) AS total
        FROM payments
        WHERE status = 'VALID' AND paid_at >= ${p.gte} AND paid_at < ${p.lt}
        GROUP BY 1`,
      this.prisma.$queryRaw<{ period: Date; total: Prisma.Decimal }[]>`
        SELECT date_trunc(${unit}, expense_date::timestamp) AS period, SUM(amount) AS total
        FROM expenses
        WHERE status = 'VALID' AND expense_date >= ${p.from}::date AND expense_date <= ${p.to}::date
        GROUP BY 1`,
      this.prisma.payment.groupBy({
        by: ['methodName'],
        where: { status: 'VALID', paidAt: { gte: p.gte, lt: p.lt } },
        _sum: { amount: true },
      }),
      this.prisma.expense.groupBy({
        by: ['methodName'],
        where: { status: 'VALID', expenseDate: { gte: f, lte: t } },
        _sum: { amount: true },
      }),
    ]);

    const periods = new Map<string, { inflow: Prisma.Decimal; outflow: Prisma.Decimal }>();
    const entry = (label: string) => {
      const e = periods.get(label) ?? { inflow: ZERO, outflow: ZERO };
      periods.set(label, e);
      return e;
    };
    for (const r of inRows) entry(periodLabel(r.period, groupBy)).inflow = dec(r.total);
    for (const r of outRows) entry(periodLabel(r.period, groupBy)).outflow = dec(r.total);

    let running = ZERO;
    const items = [...periods.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, e]) => {
        const net = e.inflow.minus(e.outflow);
        running = running.plus(net);
        return {
          period,
          inflow: money(e.inflow),
          outflow: money(e.outflow),
          net: money(net),
          cumulative: money(running),
        };
      });

    const methods = new Map<string, { inflow: Prisma.Decimal; outflow: Prisma.Decimal }>();
    const method = (name: string | null) => {
      const key = name ?? NO_METHOD;
      const m = methods.get(key) ?? { inflow: ZERO, outflow: ZERO };
      methods.set(key, m);
      return m;
    };
    for (const m of inByMethod) method(m.methodName).inflow = dec(m._sum.amount);
    for (const m of outByMethod)
      method(m.methodName).outflow = method(m.methodName).outflow.plus(dec(m._sum.amount));

    const inflow = items.reduce((a, r) => a.plus(r.inflow), ZERO);
    const outflow = items.reduce((a, r) => a.plus(r.outflow), ZERO);
    return {
      period: { from: p.from, to: p.to },
      items,
      byMethod: [...methods.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, m]) => ({
          method: name,
          inflow: money(m.inflow),
          outflow: money(m.outflow),
          net: money(m.inflow.minus(m.outflow)),
        })),
      totals: { inflow: money(inflow), outflow: money(outflow), net: money(inflow.minus(outflow)) },
    };
  }

  /**
   * Utilidad de una venta: importe sin impuestos − costo de sus conceptos − gastos ligados a la venta
   * o a sus órdenes de servicio (las compras de mercancía se muestran, pero no se restan).
   */
  async saleProfit(saleId: string) {
    const sale = await this.prisma.sale.findUnique({
      where: { id: saleId },
      include: { items: { include: { catalogItem: { select: { cost: true } } } } },
    });
    if (!sale) throw notFound('Venta');

    let cost = ZERO;
    let productsWithoutCost = 0;
    for (const item of sale.items) {
      const unitCost = item.unitCost ?? item.catalogItem?.cost ?? null;
      if (unitCost === null) {
        if (item.itemType === 'PRODUCT') productsWithoutCost += 1;
        continue;
      }
      cost = cost.plus(dec(item.quantity).times(unitCost));
    }
    cost = round2(cost);

    const expenses = await this.prisma.expense.findMany({
      where: { status: 'VALID', OR: [{ saleId }, { serviceOrder: { saleId } }] },
      orderBy: { expenseDate: 'asc' },
      select: {
        id: true,
        folio: true,
        description: true,
        amount: true,
        expenseDate: true,
        category: { select: { name: true, isMerchandise: true } },
        serviceOrder: { select: { id: true, folio: true } },
      },
    });
    const operating = expenses
      .filter((e) => !e.category.isMerchandise)
      .reduce((a, e) => a.plus(e.amount), ZERO);
    const merchandise = expenses
      .filter((e) => e.category.isMerchandise)
      .reduce((a, e) => a.plus(e.amount), ZERO);

    const revenue = dec(sale.subtotal).minus(sale.discountTotal);
    const profit = revenue.minus(cost).minus(operating);
    return {
      saleId: sale.id,
      status: sale.status,
      revenue: money(revenue),
      cost: cost.toFixed(2),
      productsWithoutCost,
      expenses: {
        operating: money(operating),
        merchandisePurchases: money(merchandise),
        items: expenses.map((e) => ({ ...e, amount: e.amount.toFixed(2) })),
      },
      profit: money(profit),
      margin: percent(profit, revenue),
    };
  }
}

function periodLabel(d: Date, groupBy: 'day' | 'month') {
  // date_trunc sobre un timestamp sin zona: se lee en UTC tal cual.
  const iso = d.toISOString();
  return groupBy === 'month' ? iso.slice(0, 7) : iso.slice(0, 10);
}
