import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import {
  Button,
  Card,
  ErrorState,
  FilterChips,
  ListItem,
  Loading,
  Row,
  Screen,
  SectionTitle,
  StatTile,
  Text,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { dateTime, money, monthStart, todayString } from '@/lib/format';
import { SERVICE_STATUS, SERVICE_TYPE } from '@/lib/labels';
import { useSession } from '@/lib/session';
import { spacing } from '@/theme';

interface Dashboard {
  period: { from: string; to: string; today: string };
  sales: { today: { count: number; total: string }; period: { count: number; total: string } };
  collected: { today: { count: number; total: string }; period: { count: number; total: string } };
  quotes: { draft: number; pending: number; accepted: number; acceptedPendingSale: number };
  receivables: { salesCount: number; balance: string };
  services: {
    pending: number;
    scheduled: number;
    inProgress: number;
    scheduledInstallations: number;
    upcoming: { id: string; folio: string; type: string; status: string; scheduledAt: string; customer: { name: string } }[];
  };
  warranties: { expiringIn30Days: number };
}

type Period = 'month' | 'year' | 'last30';

function periodRange(p: Period) {
  const today = todayString();
  if (p === 'month') return { from: monthStart(), to: today };
  if (p === 'year') return { from: `${today.slice(0, 4)}-01-01`, to: today };
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 29);
  return { from: d.toISOString().slice(0, 10), to: today };
}

const PERIOD_LABEL: Record<Period, string> = { month: 'este mes', last30: 'últimos 30 días', year: 'este año' };

export default function DashboardScreen() {
  const user = useSession((s) => s.user);
  const [period, setPeriod] = useState<Period>('month');
  const range = periodRange(period);
  const q = useQuery({
    queryKey: ['dashboard', range],
    queryFn: () => api.get<Dashboard>('/dashboard', range),
  });

  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const d = q.data;

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Text variant="title">Hola{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</Text>

      <Row style={{ flexWrap: 'wrap' }}>
        <Button title="Cliente" icon="person-add-outline" compact variant="secondary" onPress={() => router.push('/customers/new')} />
        <Button title="Cotización" icon="document-text-outline" compact onPress={() => router.push('/quotes/new')} />
        <Button title="Buscar" icon="search" compact variant="secondary" onPress={() => router.push('/search')} />
      </Row>

      <SectionTitle>Hoy</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <StatTile icon="cart-outline" label="Vendido hoy" value={money(d.sales.today.total)} hint={`${d.sales.today.count} venta(s)`} onPress={() => router.push('/sales')} />
        <StatTile icon="cash-outline" label="Cobrado hoy" value={money(d.collected.today.total)} hint={`${d.collected.today.count} pago(s)`} onPress={() => router.push('/payments')} />
      </View>

      <SectionTitle>Periodo</SectionTitle>
      <FilterChips<Period>
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'month', label: 'Este mes' },
          { value: 'last30', label: '30 días' },
          { value: 'year', label: 'Este año' },
        ]}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <StatTile label={`Vendido ${PERIOD_LABEL[period]}`} value={money(d.sales.period.total)} hint={`${d.sales.period.count} venta(s)`} />
        <StatTile label={`Cobrado ${PERIOD_LABEL[period]}`} value={money(d.collected.period.total)} hint={`${d.collected.period.count} pago(s)`} />
      </View>
      <Text variant="small">
        “Vendido” son ventas registradas (incluye ventas a crédito). “Cobrado” es dinero efectivamente recibido.
      </Text>

      <SectionTitle>Por atender</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <StatTile tone="warning" icon="wallet-outline" label="Saldo por cobrar" value={money(d.receivables.balance)} hint={`${d.receivables.salesCount} venta(s) con saldo`} onPress={() => router.push('/reports')} />
        <StatTile icon="paper-plane-outline" label="Cotizaciones enviadas" value={String(d.quotes.pending)} hint={`${d.quotes.draft} borrador(es)`} onPress={() => router.push('/quotes')} />
        <StatTile icon="checkmark-done-outline" label="Aceptadas sin venta" value={String(d.quotes.acceptedPendingSale)} hint={`${d.quotes.accepted} aceptada(s) en total`} onPress={() => router.push('/quotes')} />
        <StatTile icon="construct-outline" label="Servicios pendientes" value={String(d.services.pending + d.services.inProgress)} hint={`${d.services.scheduled} programado(s)`} onPress={() => router.push('/services')} />
        <StatTile icon="hammer-outline" label="Instalaciones programadas" value={String(d.services.scheduledInstallations)} onPress={() => router.push('/services')} />
        <StatTile tone={d.warranties.expiringIn30Days ? 'warning' : 'neutral'} icon="shield-checkmark-outline" label="Garantías por vencer" value={String(d.warranties.expiringIn30Days)} hint="próximos 30 días" onPress={() => router.push('/warranties')} />
      </View>

      <SectionTitle>Próximos servicios</SectionTitle>
      {d.services.upcoming.length === 0 ? (
        <Card>
          <Text variant="muted">No hay servicios programados. Crea una orden desde la pestaña Servicios.</Text>
        </Card>
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {d.services.upcoming.map((o) => (
            <ListItem
              key={o.id}
              title={`${SERVICE_TYPE[o.type]} · ${o.customer.name}`}
              subtitle={`${dateTime(o.scheduledAt)} · ${SERVICE_STATUS[o.status].label}`}
              onPress={() => router.push(`/service-orders/${o.id}`)}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}
