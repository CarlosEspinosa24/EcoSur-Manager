import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import {
  Banner,
  Button,
  Card,
  DateField,
  Divider,
  ErrorState,
  KeyValue,
  ListItem,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Segmented,
  Text,
} from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { shareCsv } from '@/lib/documents';
import { dateOnly, minusMoney, money, monthStart, qty, todayString } from '@/lib/format';
import { QUOTE_STATUS, SERVICE_STATUS, SERVICE_TYPE } from '@/lib/labels';
import { colors, radius, spacing } from '@/theme';

type Tab = 'sales' | 'profit' | 'receivables' | 'other';

interface Row_ { period: string; count: number; total: string }
interface SalesReport { items: (Row_ & { pendingBalance: string })[]; totals: { count: number; total: string; pendingBalance: string }; cancelled: { count: number; total: string } }
interface IncomeReport { items: Row_[]; byMethod: { method: string; count: number; total: string }[]; totals: { count: number; total: string } }
interface Receivables { customers: { customer: { id: string; name: string; phone: string | null }; salesCount: number; balance: string; oldestSaleDate: string }[]; totals: { salesCount: number; balance: string } }
interface TopItems { items: { description: string; itemType: string; quantity: string; revenue: string; salesCount: number }[] }
interface QuotesReport { byStatus: { status: string; count: number; total: string }[]; totals: { count: number; issued: number; convertedToSale: number; conversionRate: number } }
interface ProfitReport {
  sales: { count: number; revenue: string; discounts: string; tax: string; total: string };
  costOfSales: { total: string; productsWithoutCost: number; servicesWithoutCost: number; revenueWithoutCost: string };
  grossProfit: string;
  grossMargin: number | null;
  expenses: { operating: string; byCategory: { categoryId: string; name: string; count: number; total: string }[]; merchandisePurchases: string };
  netProfit: string;
  netMargin: number | null;
}
interface CashFlowReport {
  items: { period: string; inflow: string; outflow: string; net: string; cumulative: string }[];
  byMethod: { method: string; inflow: string; outflow: string; net: string }[];
  totals: { inflow: string; outflow: string; net: string };
}
interface ExpensesReport {
  byCategory: { categoryId: string; name: string; isMerchandise: boolean; count: number; total: string }[];
  totals: { count: number; total: string; operating: string; merchandise: string };
}
interface OrdersReport { completedByType: { type: string; count: number }[]; open: { status: string; type: string; count: number }[]; totals: { completed: number; open: number; cancelled: number } }

export default function ReportsScreen() {
  const [tab, setTab] = useState<Tab>('sales');
  const [from, setFrom] = useState<string | null>(monthStart());
  const [to, setTo] = useState<string | null>(todayString());
  const [groupBy, setGroupBy] = useState<'day' | 'month'>('day');
  const period = { from: from ?? undefined, to: to ?? undefined };

  const sales = useQuery({ queryKey: ['reports', 'sales', period, groupBy], queryFn: () => api.get<SalesReport>('/reports/sales', { ...period, groupBy }), enabled: tab === 'sales' });
  const income = useQuery({ queryKey: ['reports', 'income', period, groupBy], queryFn: () => api.get<IncomeReport>('/reports/income', { ...period, groupBy }), enabled: tab === 'sales' });
  const receivables = useQuery({ queryKey: ['reports', 'receivables'], queryFn: () => api.get<Receivables>('/reports/receivables'), enabled: tab === 'receivables' });
  const profit = useQuery({ queryKey: ['reports', 'profit', period], queryFn: () => api.get<ProfitReport>('/reports/profit', period), enabled: tab === 'profit' });
  const cashFlow = useQuery({ queryKey: ['reports', 'cash-flow', period, groupBy], queryFn: () => api.get<CashFlowReport>('/reports/cash-flow', { ...period, groupBy }), enabled: tab === 'profit' });
  const expenses = useQuery({ queryKey: ['reports', 'expenses', period], queryFn: () => api.get<ExpensesReport>('/reports/expenses', period), enabled: tab === 'profit' });
  const top = useQuery({ queryKey: ['reports', 'top', period], queryFn: () => api.get<TopItems>('/reports/top-items', period), enabled: tab === 'other' });
  const quotes = useQuery({ queryKey: ['reports', 'quotes', period], queryFn: () => api.get<QuotesReport>('/reports/quotes', period), enabled: tab === 'other' });
  const orders = useQuery({ queryKey: ['reports', 'orders', period], queryFn: () => api.get<OrdersReport>('/reports/service-orders', period), enabled: tab === 'other' });

  const exportCsv = async (path: string, name: string, extra: Record<string, string> = {}) => {
    try {
      await shareCsv(`${path}${buildQuery({ ...period, ...extra, format: 'csv' })}`, `${name}.csv`);
    } catch (e) {
      showError(errorMessage(e));
    }
  };

  const refetchAll = () => [sales, income, profit, cashFlow, expenses, receivables, top, quotes, orders].forEach((q) => q.isFetched && void q.refetch());

  return (
    <Screen onRefresh={refetchAll} refreshing={false}>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'sales', label: 'Ventas' },
          { value: 'profit', label: 'Utilidad' },
          { value: 'receivables', label: 'Saldos' },
          { value: 'other', label: 'Más' },
        ]}
      />
      {tab !== 'receivables' && (
        <Card>
          <Row>
            <View style={{ flex: 1 }}><DateField label="Desde" value={from} onChange={setFrom} /></View>
            <View style={{ flex: 1 }}><DateField label="Hasta" value={to} onChange={setTo} /></View>
          </Row>
          {(tab === 'sales' || tab === 'profit') && (
            <Segmented value={groupBy} onChange={setGroupBy} options={[{ value: 'day', label: 'Por día' }, { value: 'month', label: 'Por mes' }]} />
          )}
        </Card>
      )}

      {tab === 'sales' && (
        <>
          <SectionTitle action={<Button compact variant="ghost" icon="download-outline" title="CSV" onPress={() => void exportCsv('/reports/sales', 'ventas', { groupBy })} />}>
            Ventas registradas
          </SectionTitle>
          <ReportBody q={sales}>
            {(d) => (
              <Card>
                <KeyValue label="Ventas" value={String(d.totals.count)} />
                <KeyValue label="Total vendido" value={money(d.totals.total)} strong />
                <KeyValue label="De eso, aún por cobrar" value={money(d.totals.pendingBalance)} />
                {d.cancelled.count > 0 && <KeyValue label="Canceladas (no suman)" value={`${d.cancelled.count} · ${money(d.cancelled.total)}`} />}
                <Divider />
                <Bars rows={d.items.map((r) => ({ label: r.period, value: Number(r.total), text: money(r.total) }))} groupBy={groupBy} />
              </Card>
            )}
          </ReportBody>

          <SectionTitle action={<Button compact variant="ghost" icon="download-outline" title="CSV" onPress={() => void exportCsv('/reports/income', 'ingresos', { groupBy })} />}>
            Ingresos cobrados
          </SectionTitle>
          <ReportBody q={income}>
            {(d) => (
              <Card>
                <KeyValue label="Pagos recibidos" value={String(d.totals.count)} />
                <KeyValue label="Total cobrado" value={money(d.totals.total)} strong />
                {d.byMethod.map((m) => <KeyValue key={m.method} label={m.method} value={money(m.total)} />)}
                <Divider />
                <Bars rows={d.items.map((r) => ({ label: r.period, value: Number(r.total), text: money(r.total) }))} groupBy={groupBy} />
              </Card>
            )}
          </ReportBody>
          <Text variant="small">Una venta a crédito cuenta como vendida, pero solo los pagos recibidos cuentan como cobrados.</Text>
        </>
      )}

      {tab === 'profit' && (
        <>
          <SectionTitle action={<Button compact variant="ghost" icon="download-outline" title="CSV" onPress={() => void exportCsv('/reports/profit', 'utilidad')} />}>
            Utilidad del periodo
          </SectionTitle>
          <ReportBody q={profit}>
            {(d) => (
              <Card>
                <KeyValue label={`Ventas sin impuestos (${d.sales.count})`} value={money(d.sales.revenue)} />
                <KeyValue label="Costo de lo vendido" value={minusMoney(d.costOfSales.total)} />
                <KeyValue label={`Utilidad bruta${pct(d.grossMargin)}`} value={money(d.grossProfit)} strong />
                <Divider />
                {d.expenses.byCategory.map((c) => <AmountRow key={c.categoryId} label={c.name} value={minusMoney(c.total)} />)}
                <KeyValue label="Gastos de operación" value={minusMoney(d.expenses.operating)} strong />
                <Divider />
                <KeyValue
                  label={`Utilidad neta${pct(d.netMargin)}`}
                  value={<Text variant="money" style={{ color: Number(d.netProfit) < 0 ? colors.danger : colors.brand }}>{money(d.netProfit)}</Text>}
                  strong
                />
                {d.costOfSales.productsWithoutCost > 0 && (
                  <Banner
                    tone="warning"
                    text={`${d.costOfSales.productsWithoutCost} producto(s) vendido(s) sin costo registrado (${money(d.costOfSales.revenueWithoutCost)} en ventas): la utilidad real es menor. Captura el costo en el catálogo.`}
                  />
                )}
                {Number(d.expenses.merchandisePurchases) > 0 && (
                  <Text variant="small">Compras de mercancía del periodo: {money(d.expenses.merchandisePurchases)} (cuentan en el flujo de efectivo, no aquí).</Text>
                )}
                {Number(d.sales.tax) > 0 && <Text variant="small">Impuestos cobrados en las ventas: {money(d.sales.tax)} (no son utilidad).</Text>}
              </Card>
            )}
          </ReportBody>

          <SectionTitle action={<Button compact variant="ghost" icon="download-outline" title="CSV" onPress={() => void exportCsv('/reports/cash-flow', 'flujo_efectivo', { groupBy })} />}>
            Flujo de efectivo
          </SectionTitle>
          <ReportBody q={cashFlow}>
            {(d) => (
              <Card>
                <KeyValue label="Entradas (pagos recibidos)" value={money(d.totals.inflow)} />
                <KeyValue label="Salidas (gastos y compras)" value={minusMoney(d.totals.outflow)} />
                <KeyValue
                  label="Flujo neto"
                  value={<Text variant="money" style={{ color: Number(d.totals.net) < 0 ? colors.danger : colors.brand }}>{money(d.totals.net)}</Text>}
                  strong
                />
                {d.byMethod.length > 0 && <Divider />}
                {d.byMethod.map((m) => (
                  <View key={m.method} style={{ gap: 2 }}>
                    <KeyValue label={m.method} value={money(m.net)} />
                    <Text variant="small">
                      Entró {money(m.inflow)} · salió {money(m.outflow)}
                    </Text>
                  </View>
                ))}
                <Divider />
                <FlowBars rows={d.items} groupBy={groupBy} />
              </Card>
            )}
          </ReportBody>

          <SectionTitle action={<Button compact variant="ghost" icon="download-outline" title="CSV" onPress={() => void exportCsv('/reports/expenses', 'gastos')} />}>
            Gastos por categoría
          </SectionTitle>
          <ReportBody q={expenses}>
            {(d) => (
              <Card>
                {d.byCategory.length > 0 && (
                  <Bars rows={d.byCategory.map((c) => ({ label: c.name, value: Number(c.total), text: `${money(c.total)} · ${c.count}` }))} groupBy="category" />
                )}
                {d.byCategory.length === 0 && <Text variant="muted">No hay gastos registrados en el periodo.</Text>}
                <Divider />
                <KeyValue label={`Total (${d.totals.count} gastos)`} value={money(d.totals.total)} strong />
                <Button compact variant="secondary" icon="wallet-outline" title="Ver gastos" onPress={() => router.push('/expenses')} />
              </Card>
            )}
          </ReportBody>
          <Text variant="small">
            Utilidad: ventas sin impuestos − costo de lo vendido (catálogo) − gastos de operación. Flujo: dinero que entró − dinero que salió.
          </Text>
        </>
      )}

      {tab === 'receivables' && (
        <>
          <SectionTitle action={<Button compact variant="ghost" icon="download-outline" title="CSV" onPress={() => void exportCsv('/reports/receivables', 'saldos_por_cobrar')} />}>
            Saldos por cliente
          </SectionTitle>
          <ReportBody q={receivables}>
            {(d) => (
              <>
                <Card>
                  <KeyValue label="Ventas con saldo" value={String(d.totals.salesCount)} />
                  <KeyValue label="Total por cobrar" value={money(d.totals.balance)} strong />
                </Card>
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  {d.customers.length === 0 ? (
                    <Text variant="muted" style={{ padding: 16 }}>No hay saldos pendientes. 🎉</Text>
                  ) : (
                    d.customers.map((c) => (
                      <ListItem key={c.customer.id} title={c.customer.name} subtitle={`${c.salesCount} venta(s) · desde ${dateOnly(c.oldestSaleDate)}`} right={<Text variant="money">{money(c.balance)}</Text>} onPress={() => router.push(`/customers/${c.customer.id}`)} />
                    ))
                  )}
                </Card>
              </>
            )}
          </ReportBody>
        </>
      )}

      {tab === 'other' && (
        <>
          <SectionTitle action={<Button compact variant="ghost" icon="download-outline" title="CSV" onPress={() => void exportCsv('/reports/top-items', 'mas_vendidos')} />}>
            Más vendidos
          </SectionTitle>
          <ReportBody q={top}>
            {(d) => (
              <Card>
                {d.items.length === 0 && <Text variant="muted">Aún no hay ventas suficientes en el periodo.</Text>}
                {d.items.map((i, idx) => (
                  <KeyValue key={idx} label={`${idx + 1}. ${i.description} (${qty(i.quantity)})`} value={money(i.revenue)} />
                ))}
              </Card>
            )}
          </ReportBody>

          <SectionTitle>Cotizaciones del periodo</SectionTitle>
          <ReportBody q={quotes}>
            {(d) => (
              <Card>
                {d.byStatus.map((s) => <KeyValue key={s.status} label={QUOTE_STATUS[s.status]?.label ?? s.status} value={`${s.count} · ${money(s.total)}`} />)}
                <Divider />
                <KeyValue label="Emitidas" value={String(d.totals.issued)} />
                <KeyValue label="Convertidas en venta" value={`${d.totals.convertedToSale} (${d.totals.conversionRate} %)`} strong />
              </Card>
            )}
          </ReportBody>

          <SectionTitle>Órdenes de servicio</SectionTitle>
          <ReportBody q={orders}>
            {(d) => (
              <Card>
                <KeyValue label="Completadas en el periodo" value={String(d.totals.completed)} strong />
                {d.completedByType.map((c) => <KeyValue key={c.type} label={`· ${SERVICE_TYPE[c.type]}`} value={String(c.count)} />)}
                <KeyValue label="Pendientes actualmente" value={String(d.totals.open)} strong />
                {d.open.map((o) => <KeyValue key={`${o.status}${o.type}`} label={`· ${SERVICE_TYPE[o.type]} (${SERVICE_STATUS[o.status].label.toLowerCase()})`} value={String(o.count)} />)}
                <KeyValue label="Canceladas en el periodo" value={String(d.totals.cancelled)} />
              </Card>
            )}
          </ReportBody>
        </>
      )}
    </Screen>
  );
}

function ReportBody<T>({ q, children }: { q: { data?: T; isLoading: boolean; error: unknown; refetch: () => unknown }; children: (d: T) => React.ReactNode }) {
  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  return <>{children(q.data)}</>;
}

/** Barras horizontales simples (sin dependencias de gráficas). */
function Bars({ rows, groupBy }: { rows: { label: string; value: number; text: string }[]; groupBy: 'day' | 'month' | 'category' }) {
  if (!rows.length) return <Text variant="muted">Sin movimientos en el periodo.</Text>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <View style={{ gap: spacing.xs }} accessibilityLabel="Gráfica por periodo">
      {rows.map((r) => (
        <View key={r.label} style={{ gap: 2 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="small" style={{ flex: 1 }}>{periodText(r.label, groupBy)}</Text>
            <Text variant="small">{r.text}</Text>
          </Row>
          <View style={{ height: 8, backgroundColor: colors.neutralSoft, borderRadius: radius.pill }}>
            <View style={{ width: `${(r.value / max) * 100}%`, height: 8, backgroundColor: colors.brand, borderRadius: radius.pill }} />
          </View>
        </View>
      ))}
    </View>
  );
}

const periodText = (label: string, groupBy: 'day' | 'month' | 'category') => (groupBy === 'day' ? dateOnly(label) : label);

const pct = (v: number | null) => (v === null ? '' : ` (${v} %)`);

/** Entradas (verde) y salidas (ámbar) por periodo, a la misma escala. */
function FlowBars({ rows, groupBy }: { rows: CashFlowReport['items']; groupBy: 'day' | 'month' }) {
  if (!rows.length) return <Text variant="muted">Sin movimientos en el periodo.</Text>;
  const max = Math.max(...rows.flatMap((r) => [Number(r.inflow), Number(r.outflow)]), 1);
  const bar = (value: string, color: string) => (
    <View style={{ height: 6, backgroundColor: colors.neutralSoft, borderRadius: radius.pill }}>
      <View style={{ width: `${(Number(value) / max) * 100}%`, height: 6, backgroundColor: color, borderRadius: radius.pill }} />
    </View>
  );
  return (
    <View style={{ gap: spacing.sm }} accessibilityLabel="Entradas y salidas por periodo">
      {rows.map((r) => (
        <View key={r.period} style={{ gap: 2 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="small">{periodText(r.period, groupBy)}</Text>
            <Text variant="small" style={{ color: Number(r.net) < 0 ? colors.danger : colors.text }}>neto {money(r.net)}</Text>
          </Row>
          {bar(r.inflow, colors.brand)}
          {bar(r.outflow, colors.warning)}
        </View>
      ))}
      <Text variant="small">Verde: entradas · Ámbar: salidas</Text>
    </View>
  );
}

/** Fila concepto/importe para nombres largos: el nombre se parte en líneas, el importe nunca. */
function AmountRow({ label, value }: { label: string; value: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: spacing.xs }}>
      <Text variant="muted" style={{ flex: 1 }}>
        {label}
      </Text>
      <Text style={{ flexShrink: 0 }}>{value}</Text>
    </Row>
  );
}
