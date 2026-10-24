import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { DocumentActions } from '@/components/domain/DocumentActions';
import {
  Badge,
  DetailHeader,
  Divider,
  Banner,
  Button,
  Card,
  ErrorState,
  KeyValue,
  Loading,
  Screen,
  TextPromptDialog,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { useAction, useDetail } from '@/lib/queries';
import type { Payment } from '@/lib/types';

type PaymentDetail = Payment & { sale: { id: string; folio: string; total: string; balance: string } };

export default function PaymentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = ['payment', id];
  const q = useDetail<PaymentDetail>(key, `/payments/${id}`);
  const [cancelOpen, setCancelOpen] = useState(false);
  const cancel = useAction((reason: string) => api.post(`/payments/${id}/cancel`, { reason }), {
    success: 'Pago cancelado; saldo recalculado',
    invalidate: [key, ['payments'], ['sale'], ['sales'], ['customer']],
    onSuccess: () => setCancelOpen(false),
  });

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const p = q.data;

  return (
    <Screen>
      <Stack.Screen options={{ title: p.folio }} />
      <Card>
        <DetailHeader
          overline="Pago recibido"
          title={p.customer?.name ?? p.folio}
          badge={p.status === 'VALID' ? <Badge label="Válido" tone="success" /> : <Badge label="Cancelado" tone="danger" />}
          amount={money(p.amount)}
        />
        <Divider />
        <KeyValue label="Fecha" value={dateTime(p.paidAt)} />
        <KeyValue label="Método" value={p.methodName} />
        <KeyValue label="Referencia" value={p.reference} />
        <KeyValue label="Notas" value={p.notes} stacked />
        <KeyValue label="Saldo actual de la venta" value={money(p.sale.balance)} />
        <Button compact variant="secondary" icon="cart-outline" title={`Ver venta ${p.sale.folio}`} onPress={() => router.push(`/sales/${p.sale.id}`)} />
      </Card>
      {p.status === 'CANCELLED' && p.cancelReason && <Banner tone="danger" text={`Pago cancelado: ${p.cancelReason}`} />}
      <DocumentActions path={`/payments/${id}/pdf`} filename={`${p.folio}.pdf`} />
      {p.status === 'VALID' && (
        <Button title="Cancelar pago" icon="ban-outline" variant="danger" onPress={() => setCancelOpen(true)} />
      )}
      <TextPromptDialog
        visible={cancelOpen}
        title="Cancelar pago"
        message="El pago quedará registrado como cancelado y el saldo de la venta se recalculará."
        label="Motivo"
        confirmText="Cancelar pago"
        destructive
        loading={cancel.isPending}
        onCancel={() => setCancelOpen(false)}
        onConfirm={(reason) => cancel.mutate(reason)}
      />
    </Screen>
  );
}
