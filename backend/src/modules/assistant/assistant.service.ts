import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { addDays, dateOnly, toZonedDateString } from '../../common/dates/business-time.js';
import {
  formatDate,
  formatDateOnly,
  QUOTE_STATUS_LABEL,
  SERVICE_STATUS_LABEL,
  SERVICE_TYPE_LABEL,
} from '../../common/labels.js';
import { formatMoney } from '../../common/money/money.js';
import { FinanceService } from '../reports/finance.service.js';
import { ReportsService } from '../reports/reports.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { AssistantPeriod, detectIntent, detectPeriod, Intent } from './assistant.intents.js';

export interface AssistantLink {
  kind: 'sale' | 'customer' | 'serviceOrder' | 'warranty' | 'quote';
  id: string;
}

export interface AssistantAnswer {
  intent: Intent | null;
  title: string;
  /** null en respuestas que no dependen de fechas (saldos, órdenes abiertas, garantías). */
  period: AssistantPeriod | null;
  summary: string;
  facts: { label: string; value: string }[];
  items: { title: string; subtitle?: string; value?: string; link?: AssistantLink }[];
  /** Aviso adicional (p. ej. ventas sin costo registrado). */
  note?: string;
}

const LIST_LIMIT = 10;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Asistente de preguntas rápidas: solo lee. Reutiliza los cálculos de reportes y finanzas, así que sus
 * cifras siempre coinciden con las pantallas de Inicio y Reportes.
 */
@Injectable()
export class AssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: ReportsService,
    private readonly finance: FinanceService,
    private readonly settings: SettingsService,
  ) {}

  async answer(question: string): Promise<AssistantAnswer> {
    const tz = await this.settings.timezone();
    const today = toZonedDateString(new Date(), tz);
    const intent = detectIntent(question);
    const p = detectPeriod(question, today);
    switch (intent) {
      case 'summary':
        return this.summary(p);
      case 'sales':
        return this.sales(p);
      case 'collected':
        return this.collected(p);
      case 'receivables':
        return this.receivables();
      case 'expenses':
        return this.expenses(p);
      case 'profit':
        return this.profit(p);
      case 'cashFlow':
        return this.cashFlow(p);
      case 'topItems':
        return this.topItems(p);
      case 'quotes':
        return this.quotes(p);
      case 'serviceOrders':
        return this.serviceOrders(tz);
      case 'warranties':
        return this.warranties(today);
      default:
        return {
          intent: null,
          title: 'No entendí la pregunta',
          period: null,
          summary:
            'Puedo responder sobre ventas, cobros, saldos por cobrar, gastos, utilidad, flujo de efectivo, lo más vendido, cotizaciones, órdenes de servicio y garantías. Prueba con una de las preguntas sugeridas.',
          facts: [],
          items: [],
        };
    }
  }

  private async summary(p: AssistantPeriod): Promise<AssistantAnswer> {
    const d = await this.reports.dashboard(p.from, p.to);
    const openOrders = d.services.pending + d.services.scheduled + d.services.inProgress;
    return {
      intent: 'summary',
      title: `Resumen ${p.label}`,
      period: p,
      summary: `${cap(p.label)} vendiste ${formatMoney(d.sales.period.total)} y cobraste ${formatMoney(d.collected.period.total)}. Te deben ${formatMoney(d.receivables.balance)} en total.`,
      facts: [
        { label: 'Vendido', value: formatMoney(d.sales.period.total) },
        { label: 'Cobrado', value: formatMoney(d.collected.period.total) },
        { label: 'Gastos', value: formatMoney(d.expenses.period.total) },
        { label: 'Flujo neto', value: formatMoney(d.netCashFlow) },
        { label: 'Por cobrar (total)', value: formatMoney(d.receivables.balance) },
        { label: 'Órdenes abiertas', value: String(openOrders) },
        { label: 'Cotizaciones por responder', value: String(d.quotes.pending) },
        { label: 'Garantías por vencer (30 días)', value: String(d.warranties.expiringIn30Days) },
      ],
      items: [],
    };
  }

  private async sales(p: AssistantPeriod): Promise<AssistantAnswer> {
    const [r, latest] = await Promise.all([
      this.reports.sales(p.from, p.to, 'day'),
      this.reports.period(p.from, p.to).then((range) =>
        this.prisma.sale.findMany({
          where: { status: 'ACTIVE', saleDate: { gte: range.gte, lt: range.lt } },
          orderBy: { saleDate: 'desc' },
          take: LIST_LIMIT,
          select: {
            id: true,
            folio: true,
            saleDate: true,
            total: true,
            balance: true,
            customer: { select: { name: true } },
          },
        }),
      ),
    ]);
    const tz = await this.settings.timezone();
    return {
      intent: 'sales',
      title: `Ventas ${p.label}`,
      period: p,
      summary: r.totals.count
        ? `${cap(p.label)} registraste ${plural(r.totals.count, 'venta', 'ventas')} por ${formatMoney(r.totals.total)}.`
        : `${cap(p.label)} no hay ventas registradas.`,
      facts: [
        { label: 'Total vendido', value: formatMoney(r.totals.total) },
        { label: 'Ventas', value: String(r.totals.count) },
        { label: 'Saldo pendiente de esas ventas', value: formatMoney(r.totals.pendingBalance) },
        ...(r.cancelled.count
          ? [
              {
                label: 'Canceladas',
                value: `${r.cancelled.count} (${formatMoney(r.cancelled.total)})`,
              },
            ]
          : []),
      ],
      items: latest.map((s) => ({
        title: `${s.folio} · ${s.customer.name}`,
        subtitle: `${formatDate(s.saleDate, tz)}${s.balance.gt(0) ? ` · debe ${formatMoney(s.balance)}` : ''}`,
        value: formatMoney(s.total),
        link: { kind: 'sale', id: s.id },
      })),
    };
  }

  private async collected(p: AssistantPeriod): Promise<AssistantAnswer> {
    const r = await this.reports.income(p.from, p.to, 'day');
    return {
      intent: 'collected',
      title: `Cobrado ${p.label}`,
      period: p,
      summary: r.totals.count
        ? `${cap(p.label)} cobraste ${formatMoney(r.totals.total)} en ${plural(r.totals.count, 'pago', 'pagos')}.`
        : `${cap(p.label)} no hay pagos registrados.`,
      facts: r.byMethod.map((m) => ({
        label: m.method,
        value: `${formatMoney(m.total)} (${plural(m.count, 'pago', 'pagos')})`,
      })),
      items: [],
    };
  }

  private async receivables(): Promise<AssistantAnswer> {
    const r = await this.reports.receivables();
    return {
      intent: 'receivables',
      title: 'Saldos por cobrar',
      period: null,
      summary: r.customers.length
        ? `Te deben ${formatMoney(r.totals.balance)} entre ${plural(r.customers.length, 'cliente', 'clientes')} (${plural(r.totals.salesCount, 'venta', 'ventas')}).`
        : 'Nadie te debe: todas las ventas están pagadas.',
      facts: [],
      items: r.customers.slice(0, LIST_LIMIT).map((c) => ({
        title: c.customer.name,
        subtitle: `${plural(c.salesCount, 'venta', 'ventas')} · desde el ${formatDateOnly(c.oldestSaleDate)}`,
        value: formatMoney(c.balance),
        link: { kind: 'customer', id: c.customer.id },
      })),
      note:
        r.customers.length > LIST_LIMIT
          ? `Muestro los ${LIST_LIMIT} saldos más altos. La lista completa está en Reportes → Saldos.`
          : undefined,
    };
  }

  private async expenses(p: AssistantPeriod): Promise<AssistantAnswer> {
    const r = await this.finance.expenses(p.from, p.to, 'day');
    return {
      intent: 'expenses',
      title: `Gastos ${p.label}`,
      period: p,
      summary: r.totals.count
        ? `${cap(p.label)} gastaste ${formatMoney(r.totals.total)} en ${plural(r.totals.count, 'gasto', 'gastos')}.`
        : `${cap(p.label)} no hay gastos registrados.`,
      facts: r.totals.count
        ? [
            { label: 'Gastos de operación', value: formatMoney(r.totals.operating) },
            { label: 'Compras de mercancía', value: formatMoney(r.totals.merchandise) },
          ]
        : [],
      items: [...r.byCategory]
        .sort((a, b) => Number(b.total) - Number(a.total))
        .map((c) => ({
          title: c.name,
          subtitle: plural(c.count, 'gasto', 'gastos'),
          value: formatMoney(c.total),
        })),
    };
  }

  private async profit(p: AssistantPeriod): Promise<AssistantAnswer> {
    const r = await this.finance.profit(p.from, p.to);
    const withoutCost = r.costOfSales.productsWithoutCost + r.costOfSales.servicesWithoutCost;
    return {
      intent: 'profit',
      title: `Utilidad ${p.label}`,
      period: p,
      summary: r.sales.count
        ? `${cap(p.label)} tu utilidad neta es de ${formatMoney(r.netProfit)}${r.netMargin === null ? '' : ` (${r.netMargin}% de las ventas)`}.`
        : Number(r.expenses.operating) > 0
          ? `${cap(p.label)} no hay ventas, pero sí ${formatMoney(r.expenses.operating)} de gastos de operación: la utilidad neta es de ${formatMoney(r.netProfit)}.`
          : `${cap(p.label)} no hay ventas ni gastos registrados.`,
      facts: [
        { label: 'Ventas sin impuestos', value: formatMoney(r.sales.revenue) },
        { label: 'Costo de lo vendido', value: `− ${formatMoney(r.costOfSales.total)}` },
        { label: 'Utilidad bruta', value: formatMoney(r.grossProfit) },
        { label: 'Gastos de operación', value: `− ${formatMoney(r.expenses.operating)}` },
        { label: 'Utilidad neta', value: formatMoney(r.netProfit) },
      ],
      items: [],
      note: withoutCost
        ? `${plural(withoutCost, 'concepto vendido no tiene', 'conceptos vendidos no tienen')} costo registrado: la utilidad real es menor. Agrega el costo en el Catálogo.`
        : undefined,
    };
  }

  private async cashFlow(p: AssistantPeriod): Promise<AssistantAnswer> {
    const r = await this.finance.cashFlow(p.from, p.to, 'day');
    return {
      intent: 'cashFlow',
      title: `Flujo de efectivo ${p.label}`,
      period: p,
      summary: `${cap(p.label)} entraron ${formatMoney(r.totals.inflow)} y salieron ${formatMoney(r.totals.outflow)}: el flujo neto es de ${formatMoney(r.totals.net)}.`,
      facts: [
        { label: 'Entradas (cobros)', value: formatMoney(r.totals.inflow) },
        { label: 'Salidas (gastos)', value: `− ${formatMoney(r.totals.outflow)}` },
        { label: 'Neto', value: formatMoney(r.totals.net) },
      ],
      items: r.byMethod.map((m) => ({
        title: m.method,
        subtitle: `Entró ${formatMoney(m.inflow)} · salió ${formatMoney(m.outflow)}`,
        value: formatMoney(m.net),
      })),
    };
  }

  private async topItems(p: AssistantPeriod): Promise<AssistantAnswer> {
    const r = await this.reports.topItems(p.from, p.to, 5);
    return {
      intent: 'topItems',
      title: `Lo más vendido ${p.label}`,
      period: p,
      summary: r.items.length
        ? `${cap(p.label)} lo que más vendiste fue ${r.items[0].description} (${formatMoney(r.items[0].revenue)}).`
        : `${cap(p.label)} no hay ventas registradas.`,
      facts: [],
      items: r.items.map((i) => ({
        title: i.description,
        subtitle: `${i.quantity} · en ${plural(i.salesCount, 'venta', 'ventas')}`,
        value: formatMoney(i.revenue),
      })),
    };
  }

  private async quotes(p: AssistantPeriod): Promise<AssistantAnswer> {
    const [r, pending] = await Promise.all([
      this.reports.quotes(p.from, p.to),
      this.prisma.quote.findMany({
        where: { status: { in: ['SENT', 'ACCEPTED'] }, sale: null },
        orderBy: { createdAt: 'desc' },
        take: LIST_LIMIT,
        select: {
          id: true,
          folio: true,
          status: true,
          total: true,
          validUntil: true,
          customer: { select: { name: true } },
        },
      }),
    ]);
    return {
      intent: 'quotes',
      title: 'Cotizaciones',
      period: p,
      summary: `${cap(p.label)} hiciste ${plural(r.totals.count, 'cotización', 'cotizaciones')}; ${plural(r.totals.convertedToSale, 'se convirtió', 'se convirtieron')} en venta (${r.totals.conversionRate}% de las emitidas).`,
      facts: r.byStatus.map((s) => ({
        label: QUOTE_STATUS_LABEL[s.status] ?? s.status,
        value: `${s.count} (${formatMoney(s.total)})`,
      })),
      items: pending.map((q) => ({
        title: `${q.folio} · ${q.customer.name}`,
        subtitle: `${QUOTE_STATUS_LABEL[q.status]}, sin venta${q.validUntil ? ` · vigente hasta el ${formatDateOnly(q.validUntil)}` : ''}`,
        value: formatMoney(q.total),
        link: { kind: 'quote', id: q.id },
      })),
      note: pending.length
        ? 'Abajo: cotizaciones enviadas o aceptadas que aún no son venta.'
        : undefined,
    };
  }

  private async serviceOrders(tz: string): Promise<AssistantAnswer> {
    const open = await this.prisma.serviceOrder.findMany({
      where: { status: { in: ['PENDING', 'SCHEDULED', 'IN_PROGRESS'] } },
      orderBy: [{ scheduledAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      select: {
        id: true,
        folio: true,
        type: true,
        status: true,
        scheduledAt: true,
        customer: { select: { name: true } },
      },
    });
    const count = (s: string) => open.filter((o) => o.status === s).length;
    return {
      intent: 'serviceOrders',
      title: 'Órdenes de servicio abiertas',
      period: null,
      summary: open.length
        ? `Tienes ${plural(open.length, 'orden abierta', 'órdenes abiertas')}: ${count('PENDING')} sin programar, ${count('SCHEDULED')} programadas y ${count('IN_PROGRESS')} en proceso.`
        : 'No tienes órdenes de servicio pendientes.',
      facts: [],
      items: open.slice(0, LIST_LIMIT).map((o) => ({
        title: `${o.folio} · ${o.customer.name}`,
        subtitle: `${SERVICE_TYPE_LABEL[o.type]} · ${SERVICE_STATUS_LABEL[o.status]}${o.scheduledAt ? ` · ${formatDate(o.scheduledAt, tz)}` : ''}`,
        link: { kind: 'serviceOrder', id: o.id },
      })),
      note:
        open.length > LIST_LIMIT
          ? `Muestro las ${LIST_LIMIT} más próximas. Todas están en la pestaña Servicios.`
          : undefined,
    };
  }

  private async warranties(today: string): Promise<AssistantAnswer> {
    const limit = addDays(today, 30);
    const expiring = await this.prisma.warranty.findMany({
      where: { status: 'ACTIVE', endDate: { gte: dateOnly(today), lte: dateOnly(limit) } },
      orderBy: { endDate: 'asc' },
      select: {
        id: true,
        folio: true,
        itemDescription: true,
        endDate: true,
        customer: { select: { name: true } },
      },
    });
    return {
      intent: 'warranties',
      title: 'Garantías por vencer',
      period: null,
      summary: expiring.length
        ? `En los próximos 30 días ${expiring.length === 1 ? 'vence una garantía' : `vencen ${expiring.length} garantías`}. Buen momento para ofrecer mantenimiento.`
        : 'Ninguna garantía vence en los próximos 30 días.',
      facts: [],
      items: expiring.slice(0, LIST_LIMIT).map((w) => ({
        title: w.itemDescription,
        subtitle: `${w.folio} · ${w.customer.name}${w.endDate ? ` · vence el ${formatDateOnly(w.endDate)}` : ''}`,
        link: { kind: 'warranty', id: w.id },
      })),
      note:
        expiring.length > LIST_LIMIT
          ? `Muestro las ${LIST_LIMIT} que vencen primero. Todas están en Más → Garantías.`
          : undefined,
    };
  }
}

/** "este mes" → "Este mes" (inicio de oración). */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
