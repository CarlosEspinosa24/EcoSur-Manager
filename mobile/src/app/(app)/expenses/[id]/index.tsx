import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AuthImage, imageForm } from '@/components/domain/AuthImage';
import { HistoryList } from '@/components/domain/HistoryList';
import {
  Badge,
  Banner,
  Button,
  Card,
  confirm,
  DetailHeader,
  Divider,
  ErrorState,
  IconButton,
  KeyValue,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
  TextPromptDialog,
} from '@/components/ui';
import { api, ApiError, errorMessage } from '@/lib/api';
import { dateOnly, money } from '@/lib/format';
import { EXPENSE_STATUS, SERVICE_TYPE } from '@/lib/labels';
import { useAction, useDetail } from '@/lib/queries';
import type { ExpenseDetail } from '@/lib/types';
import { colors, radius } from '@/theme';

export default function ExpenseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = ['expense', id];
  const q = useDetail<ExpenseDetail>(key, `/expenses/${id}`);
  const [cancelOpen, setCancelOpen] = useState(false);
  const invalidate = [key, ['expenses'], ['reports'], ['sale-profit'], ['service-order-expenses']];

  const cancel = useAction((reason: string) => api.post(`/expenses/${id}/cancel`, { reason }), {
    success: 'Gasto cancelado',
    invalidate,
    onSuccess: () => setCancelOpen(false),
  });
  const setReceipt = useAction(
    async (source: 'camera' | 'library') => {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) throw new ApiError(0, 'PERMISSION_DENIED', 'Se necesita permiso de cámara para tomar la foto.');
      }
      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ quality: 0.6 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
      if (res.canceled) return null;
      const a = res.assets[0];
      return api.upload(`/expenses/${id}/receipt`, imageForm(a.uri, a.mimeType));
    },
    { invalidate: [key] },
  );
  const removeReceipt = useAction(() => api.delete(`/expenses/${id}/receipt`), { success: 'Comprobante quitado', invalidate: [key] });

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const e = q.data;
  const valid = e.status === 'VALID';
  const st = EXPENSE_STATUS[e.status];

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Stack.Screen
        options={{
          title: e.folio,
          headerRight: valid
            ? () => <IconButton icon="create-outline" label="Corregir" color={colors.brand} onPress={() => router.push(`/expenses/${id}/edit`)} />
            : undefined,
        }}
      />
      <Card>
        <DetailHeader overline={`Gasto · ${e.category.name}`} title={e.description} badge={<Badge label={st.label} tone={st.tone} />} amount={money(e.amount)} />
        <Divider />
        <KeyValue label="Fecha" value={dateOnly(e.expenseDate)} />
        <KeyValue label="Método de pago" value={e.methodName ?? 'Sin indicar'} />
        <KeyValue label="Proveedor" value={e.supplier} />
        <KeyValue label="Referencia" value={e.reference} />
        <KeyValue label="Notas" value={e.notes} stacked />
        {e.category.isMerchandise && (
          <Text variant="small">Compra de mercancía: se resta del flujo de efectivo, no de la utilidad (el costo se cuenta al vender).</Text>
        )}
        {(e.sale || e.serviceOrder) && <Divider />}
        {e.sale && (
          <Button
            compact
            variant="secondary"
            icon="cart-outline"
            title={`Venta ${e.sale.folio} · ${e.sale.customer.name}`}
            onPress={() => router.push(`/sales/${e.sale!.id}`)}
          />
        )}
        {e.serviceOrder && (
          <Button
            compact
            variant="secondary"
            icon="construct-outline"
            title={`${SERVICE_TYPE[e.serviceOrder.type]} ${e.serviceOrder.folio} · ${e.serviceOrder.customer.name}`}
            onPress={() => router.push(`/service-orders/${e.serviceOrder!.id}`)}
          />
        )}
      </Card>
      {e.status === 'CANCELLED' && e.cancelReason && <Banner tone="danger" text={`Gasto cancelado: ${e.cancelReason}`} />}

      <SectionTitle>Comprobante</SectionTitle>
      <Card>
        {e.receiptPath ? (
          <AuthImage path={`/expenses/${id}/receipt`} version={e.updatedAt} style={{ width: '100%', height: 280, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} />
        ) : (
          <Text variant="muted">Sin foto. Guarda la foto del ticket o la factura para tenerla a la mano.</Text>
        )}
        {valid && (
          <Row>
            <Button
              title={e.receiptPath ? 'Nueva foto' : 'Cámara'}
              icon="camera-outline"
              variant="secondary"
              style={{ flex: 1 }}
              loading={setReceipt.isPending && setReceipt.variables === 'camera'}
              onPress={() => setReceipt.mutate('camera')}
            />
            <Button
              title="Galería"
              icon="images-outline"
              variant="secondary"
              style={{ flex: 1 }}
              loading={setReceipt.isPending && setReceipt.variables === 'library'}
              onPress={() => setReceipt.mutate('library')}
            />
          </Row>
        )}
        {valid && !!e.receiptPath && (
          <Button
            compact
            variant="ghost"
            icon="trash-outline"
            title="Quitar foto"
            loading={removeReceipt.isPending}
            onPress={async () => {
              if (await confirm('Quitar comprobante', '¿Quitar la foto de este gasto?', 'Quitar', true)) removeReceipt.mutate();
            }}
          />
        )}
      </Card>

      {valid && <Button title="Cancelar gasto" icon="ban-outline" variant="danger" onPress={() => setCancelOpen(true)} />}
      <HistoryList path={`/expenses/${id}/history`} queryKey={key} />
      <TextPromptDialog
        visible={cancelOpen}
        title="Cancelar gasto"
        message="El gasto quedará registrado como cancelado y dejará de contar en los reportes."
        label="Motivo"
        confirmText="Cancelar gasto"
        destructive
        loading={cancel.isPending}
        onCancel={() => setCancelOpen(false)}
        onConfirm={(reason) => cancel.mutate(reason)}
      />
    </Screen>
  );
}
