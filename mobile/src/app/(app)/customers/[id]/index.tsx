import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Linking, View } from 'react-native';
import {
  Avatar,
  Badge,
  Divider,
  Banner,
  Button,
  Card,
  confirm,
  ErrorState,
  IconButton,
  KeyValue,
  ListItem,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { date, dateOnly, dateTime, money } from '@/lib/format';
import { PAYMENT_STATUS, QUOTE_STATUS, SERVICE_STATUS, SERVICE_TYPE, WARRANTY_TYPE } from '@/lib/labels';
import { useAction, useDetail } from '@/lib/queries';
import type { CustomerDetail } from '@/lib/types';
import { colors } from '@/theme';

interface History {
  quotes: { id: string; folio: string; status: string; total: string; createdAt: string }[];
  sales: { id: string; folio: string; status: string; paymentStatus: string; total: string; balance: string; saleDate: string }[];
  payments: { id: string; folio: string; amount: string; methodName: string; status: string; paidAt: string }[];
  serviceOrders: { id: string; folio: string; type: string; status: string; scheduledAt: string | null }[];
  warranties: { id: string; folio: string; type: string; itemDescription: string; endDate: string | null }[];
}

export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useDetail<CustomerDetail>(['customer', id], `/customers/${id}`);
  const history = useQuery({ queryKey: ['customer', id, 'history'], queryFn: () => api.get<History>(`/customers/${id}/history`) });

  const toggle = useAction((isActive: boolean) => api.patch(`/customers/${id}/active`, { isActive }), {
    success: 'Cliente actualizado',
    invalidate: [['customer', id], ['customers']],
  });

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const c = q.data;
  const h = history.data;
  const address = [c.street, c.neighborhood, c.city, c.state, c.postalCode && `C.P. ${c.postalCode}`].filter(Boolean).join(', ');

  const toggleActive = async () => {
    const ok = await confirm(
      c.isActive ? 'Desactivar cliente' : 'Reactivar cliente',
      c.isActive
        ? 'El cliente dejará de aparecer en las búsquedas, pero se conserva todo su historial.'
        : 'El cliente volverá a aparecer en las búsquedas.',
      c.isActive ? 'Desactivar' : 'Reactivar',
      c.isActive,
    );
    if (ok) toggle.mutate(!c.isActive);
  };

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => { void q.refetch(); void history.refetch(); }}>
      <Stack.Screen
        options={{
          title: c.name,
          headerRight: () => <IconButton icon="create-outline" label="Editar" color={colors.brand} onPress={() => router.push(`/customers/${id}/edit`)} />,
        }}
      />
      {!c.isActive && <Banner tone="warning" text="Cliente desactivado. Su historial se conserva." />}

      <Card>
        <Row gap={12}>
          <Avatar name={c.name} size={56} />
          <View style={{ flex: 1 }}>
            <Text variant="overline">Cliente</Text>
            <Text variant="title">{c.name}</Text>
          </View>
        </Row>
        <Divider />
        <KeyValue label="Teléfono" value={c.phone} />
        <KeyValue label="Correo" value={c.email} />
        <KeyValue label="Domicilio" value={address} stacked />
        <KeyValue label="Referencias" value={c.locationReferences} stacked />
        <KeyValue label="Notas" value={c.notes} stacked />
        <Row style={{ flexWrap: 'wrap', marginTop: 4 }}>
          {!!c.phone && <Button compact variant="secondary" icon="call-outline" title="Llamar" onPress={() => void Linking.openURL(`tel:${c.phone}`)} />}
          {!!c.phone && (
            <Button compact variant="secondary" icon="logo-whatsapp" title="WhatsApp" onPress={() => void Linking.openURL(`https://wa.me/${c.phone!.replace(/\D/g, '').replace(/^(\d{10})$/, '52$1')}`)} />
          )}
        </Row>
      </Card>

      <Card>
        <KeyValue label="Saldo pendiente" value={money(c.balance)} strong />
      </Card>

      <Row style={{ flexWrap: 'wrap' }}>
        <Button compact icon="document-text-outline" title="Cotizar" onPress={() => router.push({ pathname: '/quotes/new', params: { customerId: id } })} disabled={!c.isActive} />
        <Button compact variant="secondary" icon="construct-outline" title="Orden de servicio" onPress={() => router.push({ pathname: '/service-orders/new', params: { customerId: id } })} />
        <Button compact variant="secondary" icon="cart-outline" title="Venta directa" onPress={() => router.push({ pathname: '/sales/new', params: { customerId: id } })} disabled={!c.isActive} />
      </Row>

      {history.isLoading && <Loading label="Cargando historial…" />}
      {h && (
        <>
          <HistorySection title={`Cotizaciones (${c.counts.quotes})`} empty="Sin cotizaciones">
            {h.quotes.map((x) => (
              <ListItem key={x.id} title={x.folio} subtitle={date(x.createdAt)} badge={<Badge {...toBadge(QUOTE_STATUS[x.status])} />} right={<Text variant="money">{money(x.total)}</Text>} onPress={() => router.push(`/quotes/${x.id}`)} />
            ))}
          </HistorySection>
          <HistorySection title={`Ventas (${c.counts.sales})`} empty="Sin ventas">
            {h.sales.map((x) => (
              <ListItem key={x.id} title={x.folio} subtitle={`${date(x.saleDate)} · saldo ${money(x.balance)}${x.status === 'CANCELLED' ? ' · cancelada' : ''}`} badge={<Badge {...toBadge(PAYMENT_STATUS[x.paymentStatus])} />} right={<Text variant="money">{money(x.total)}</Text>} onPress={() => router.push(`/sales/${x.id}`)} />
            ))}
          </HistorySection>
          <HistorySection title={`Pagos (${c.counts.payments})`} empty="Sin pagos">
            {h.payments.map((x) => (
              <ListItem key={x.id} title={`${x.folio} · ${x.methodName}`} subtitle={`${dateTime(x.paidAt)}${x.status === 'CANCELLED' ? ' · cancelado' : ''}`} right={<Text variant="money">{money(x.amount)}</Text>} onPress={() => router.push(`/payments/${x.id}`)} />
            ))}
          </HistorySection>
          <HistorySection title={`Servicios (${c.counts.serviceOrders})`} empty="Sin órdenes de servicio">
            {h.serviceOrders.map((x) => (
              <ListItem key={x.id} title={`${x.folio} · ${SERVICE_TYPE[x.type]}`} subtitle={x.scheduledAt ? dateTime(x.scheduledAt) : 'Sin fecha'} badge={<Badge {...toBadge(SERVICE_STATUS[x.status])} />} onPress={() => router.push(`/service-orders/${x.id}`)} />
            ))}
          </HistorySection>
          <HistorySection title={`Garantías (${c.counts.warranties})`} empty="Sin garantías">
            {h.warranties.map((x) => (
              <ListItem key={x.id} title={x.itemDescription} subtitle={`${x.folio} · ${WARRANTY_TYPE[x.type]} · vence ${dateOnly(x.endDate)}`} onPress={() => router.push(`/warranties/${x.id}`)} />
            ))}
          </HistorySection>
        </>
      )}

      <Button
        title={c.isActive ? 'Desactivar cliente' : 'Reactivar cliente'}
        variant={c.isActive ? 'danger' : 'secondary'}
        icon={c.isActive ? 'person-remove-outline' : 'person-add-outline'}
        onPress={() => void toggleActive()}
        loading={toggle.isPending}
      />
    </Screen>
  );
}

const toBadge = (s?: { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' }) => ({
  label: s?.label ?? '—',
  tone: s?.tone ?? 'neutral',
});

function HistorySection({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {children.length ? children : <Text variant="muted" style={{ padding: 16 }}>{empty}</Text>}
      </Card>
    </>
  );
}
