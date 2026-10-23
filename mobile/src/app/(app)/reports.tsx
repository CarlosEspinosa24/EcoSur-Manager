import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import {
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
import { dateOnly, money, monthStart, qty, todayString } from '@/lib/format';
import { QUOTE_STATUS, SERVICE_STATUS, SERVICE_TYPE } from '@/lib/labels';
import { colors, radius, spacing } from '@/theme';

type Tab = 'sales' | 'receivables' | 'other';

interface Row_ { period: string; count: number; total: string }
interface SalesReport { items: (Row_ & { pendingBalance: string })[]; totals: { count: number; total: string; pendingBalance: string }; cancelled: { count: number; total: string } }
interface IncomeReport { items: Row_[]; byMethod: { method: string; count: number; total: string }[]; totals: { count: number; total: string } }
interface Receivables { customers: { customer: { id: string; name: string; phone: string | null }; salesCount: number; balance: string; oldestSaleDate: string }[]; totals: { salesCount: number; balance: string } }
interface TopItems { items: { description: string; itemType: string; quantity: string; revenue: string; salesCount: number }[] }
interface QuotesReport { byStatus: { status: string; count: number; total: string }[]; totals: { count: number; issued: number; convertedToSale: number; conversionRate: number } }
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

  const refetchAll = () => [sales, income, receivables, top, quotes, orders].forEach((q) => q.isFetched && void q.refetch());

  return (
    <Screen onRefresh={refetchAll} refreshing={false}>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'sales', label: 'Ventas e ingresos' },
          { value: 'receivables', label: 'Por cobrar' },
          { value: 'other', label: 'Más' },
        ]}
      />
      {tab !== 'receivables' && (
        <Card>
          <Row>
            <View style={{ flex: 1 }}><DateField label="Desde" value={from} onChange={setFrom} /></View>
            <View style={{ flex: 1 }}><DateField label="Hasta" value={to} onChange={setTo} /></View>
          </Row>
          {tab === 'sales' && (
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
function Bars({ rows, groupBy }: { rows: { label: string; value: number; text: string }[]; groupBy: 'day' | 'month' }) {
  if (!rows.length) return <Text variant="muted">Sin movimientos en el periodo.</Text>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <View style={{ gap: spacing.xs }} accessibilityLabel="Gráfica por periodo">
      {rows.map((r) => (
        <View key={r.label} style={{ gap: 2 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="small">{groupBy === 'month' ? r.label : dateOnly(r.label)}</Text>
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
