import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { DocumentActions } from '@/components/domain/DocumentActions';
import { HistoryList } from '@/components/domain/HistoryList';
import { LinesSummary } from '@/components/domain/LinesSummary';
import { SaleProfitCard } from '@/components/domain/SaleProfitCard';
import {
  Badge,
  DetailHeader,
  Divider,
  Banner,
  Button,
  Card,
  ErrorState,
  KeyValue,
  ListItem,
  Loading,
  Screen,
  SectionTitle,
  Text,
  TextPromptDialog,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { date, dateOnly, dateTime, money } from '@/lib/format';
import { PAYMENT_STATUS, SERVICE_STATUS, SERVICE_TYPE, WARRANTY_TYPE } from '@/lib/labels';
import { useAction, useDetail } from '@/lib/queries';
import type { Sale } from '@/lib/types';

export default function SaleDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = ['sale', id];
  const q = useDetail<Sale>(key, `/sales/${id}`);
  const [cancelOpen, setCancelOpen] = useState(false);
  const cancel = useAction((reason: string) => api.post(`/sales/${id}/cancel`, { reason }), {
    success: 'Venta cancelada',
    invalidate: [key, ['sales'], ['customer']],
    onSuccess: () => setCancelOpen(false),
  });

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const s = q.data;
  const ps = PAYMENT_STATUS[s.paymentStatus];
  const active = s.status === 'ACTIVE';
  const validPayments = s.payments.filter((p) => p.status === 'VALID');

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Stack.Screen options={{ title: s.folio }} />
      <Card>
        <DetailHeader
          overline="Venta"
          title={s.customer.name}
          badge={active ? <Badge label={ps.label} tone={ps.tone} /> : <Badge label="Cancelada" tone="danger" />}
          amount={money(s.balance)}
          amountLabel="Saldo pendiente"
        />
        <Divider />
        <KeyValue label="Fecha" value={date(s.saleDate)} />
        <KeyValue label="Cotización" value={s.quote?.folio} />
        <KeyValue label="Total" value={money(s.total)} strong />
        <KeyValue label="Pagado" value={money(s.amountPaid)} />
      </Card>

      {!active && s.cancelReason && <Banner tone="danger" text={`Venta cancelada: ${s.cancelReason}`} />}

      {active && Number(s.balance) > 0 && (
        <Button title="Registrar pago" icon="cash-outline" onPress={() => router.push({ pathname: '/payments/new', params: { saleId: id } })} />
      )}
      <DocumentActions path={`/sales/${id}/pdf`} filename={`${s.folio}.pdf`} />

      <SectionTitle>Pagos</SectionTitle>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {s.payments.length === 0 ? (
          <Text variant="muted" style={{ padding: 16 }}>Aún no hay pagos registrados.</Text>
        ) : (
          s.payments.map((p) => (
            <ListItem
              key={p.id}
              title={`${p.folio} · ${p.methodName}`}
              subtitle={dateTime(p.paidAt) + (p.reference ? ` · Ref. ${p.reference}` : '')}
              badge={p.status === 'CANCELLED' ? <Badge label="Cancelado" tone="danger" /> : undefined}
              right={<Text variant="money" style={p.status === 'CANCELLED' ? { textDecorationLine: 'line-through' } : undefined}>{money(p.amount)}</Text>}
              onPress={() => router.push(`/payments/${p.id}`)}
            />
          ))
        )}
      </Card>

      <SectionTitle>Conceptos</SectionTitle>
      <LinesSummary items={s.items} totals={s} />

      <SectionTitle
        action={active ? <Button compact variant="ghost" icon="add" title="Orden" onPress={() => router.push({ pathname: '/service-orders/new', params: { customerId: s.customer.id, saleId: id } })} /> : undefined}
      >
        Servicios e instalaciones
      </SectionTitle>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {s.serviceOrders.length === 0 ? (
          <Text variant="muted" style={{ padding: 16 }}>Sin órdenes vinculadas.</Text>
        ) : (
          s.serviceOrders.map((o) => (
            <ListItem key={o.id} title={`${o.folio} · ${SERVICE_TYPE[o.type]}`} subtitle={o.scheduledAt ? dateTime(o.scheduledAt) : 'Sin fecha'} badge={<Badge label={SERVICE_STATUS[o.status].label} tone={SERVICE_STATUS[o.status].tone} />} onPress={() => router.push(`/service-orders/${o.id}`)} />
          ))
        )}
      </Card>

      <SectionTitle
        action={<Button compact variant="ghost" icon="add" title="Garantía" onPress={() => router.push({ pathname: '/warranties/new', params: { customerId: s.customer.id, saleId: id } })} />}
      >
        Garantías
      </SectionTitle>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {s.warranties.length === 0 ? (
          <Text variant="muted" style={{ padding: 16 }}>Sin garantías registradas.</Text>
        ) : (
          s.warranties.map((w) => (
            <ListItem key={w.id} title={w.itemDescription} subtitle={`${WARRANTY_TYPE[w.type]} · vence ${dateOnly(w.endDate)}`} onPress={() => router.push(`/warranties/${w.id}`)} />
          ))
        )}
      </Card>

      <SaleProfitCard saleId={id} canAddExpense={active} />

      {active && (
        <>
          {validPayments.length > 0 && (
            <Text variant="small">Para cancelar la venta, primero cancela sus pagos (quedan registrados como cancelados).</Text>
          )}
          <Button title="Cancelar venta" icon="ban-outline" variant="danger" disabled={validPayments.length > 0} onPress={() => setCancelOpen(true)} />
        </>
      )}
      <HistoryList path={`/sales/${id}/history`} queryKey={key} />

      <TextPromptDialog
        visible={cancelOpen}
        title="Cancelar venta"
        message="La venta quedará cancelada con el motivo indicado. No se borra."
        label="Motivo"
        confirmText="Cancelar venta"
        destructive
        loading={cancel.isPending}
        onCancel={() => setCancelOpen(false)}
        onConfirm={(reason) => cancel.mutate(reason)}
      />
    </Screen>
  );
}
