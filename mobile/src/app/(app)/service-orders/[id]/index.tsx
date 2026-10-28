import { useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { AuthImage, imageForm } from '@/components/domain/AuthImage';
import { DocumentActions } from '@/components/domain/DocumentActions';
import { materialsToLines } from '@/components/domain/MaterialsEditor';
import { ServiceOrderExpenses } from '@/components/domain/ServiceOrderExpenses';
import { HistoryList } from '@/components/domain/HistoryList';
import {
  Badge,
  DetailHeader,
  Divider,
  Banner,
  Button,
  Card,
  confirm,
  DateField,
  ErrorState,
  IconButton,
  KeyValue,
  ListItem,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
  TextPromptDialog,
} from '@/components/ui';
import { api, ApiError, errorMessage } from '@/lib/api';
import { dateOnly, dateTime, money, qty } from '@/lib/format';
import { SERVICE_STATUS, SERVICE_TYPE, WARRANTY_TYPE } from '@/lib/labels';
import { useAction, useDetail } from '@/lib/queries';
import type { ServiceOrder, Totals } from '@/lib/types';
import { colors, radius, spacing } from '@/theme';

export default function ServiceOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = ['service-order', id];
  const q = useDetail<ServiceOrder>(key, `/service-orders/${id}`);
  // Importe de los materiales calculado por el servidor (mismas reglas que las cotizaciones).
  const materialLines = q.data ? materialsToLines(q.data.materials) : [];
  const materialsTotal = useQuery({
    queryKey: [...key, 'materials-total', JSON.stringify(materialLines)],
    queryFn: () => api.post<{ totals: Totals }>('/quotes/preview', { items: materialLines }),
    enabled: materialLines.length > 0,
  });
  const invalidate = [key, ['service-orders'], ['customer'], ['sale']];

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [newDate, setNewDate] = useState<string | null>(null);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const schedule = useAction((scheduledAt: string) => api.post(`/service-orders/${id}/schedule`, { scheduledAt }), {
    success: 'Fecha programada',
    invalidate,
    onSuccess: () => setScheduleOpen(false),
  });
  const start = useAction(() => api.post(`/service-orders/${id}/start`), { success: 'Trabajo iniciado', invalidate });
  // El servidor exige confirm: true; la app solo lo envía tras la confirmación explícita del usuario.
  const complete = useAction((workPerformed: string) => api.post(`/service-orders/${id}/complete`, { confirm: true, workPerformed }), {
    success: 'Orden completada',
    invalidate,
    onSuccess: () => setCompleteOpen(false),
  });
  const cancel = useAction((reason: string) => api.post(`/service-orders/${id}/cancel`, { reason }), {
    success: 'Orden cancelada',
    invalidate,
    onSuccess: () => setCancelOpen(false),
  });
  const addPhoto = useAction(
    async (source: 'camera' | 'library') => {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) throw new ApiError(0, 'PERMISSION_DENIED', 'Se necesita permiso de cámara para tomar fotos.');
      }
      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ quality: 0.6 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
      if (res.canceled) return null;
      const a = res.assets[0];
      return api.upload(`/service-orders/${id}/photos`, imageForm(a.uri, a.mimeType));
    },
    { invalidate: [key] },
  );
  const removePhoto = useAction((photoId: string) => api.delete(`/service-orders/${id}/photos/${photoId}`), { invalidate: [key] });

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const o = q.data;
  const s = SERVICE_STATUS[o.status];
  const open = ['PENDING', 'SCHEDULED', 'IN_PROGRESS'].includes(o.status);
  const canSchedule = o.status === 'PENDING' || o.status === 'SCHEDULED';

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Stack.Screen
        options={{
          title: o.folio,
          headerRight: open ? () => <IconButton icon="create-outline" label="Editar" color={colors.brand} onPress={() => router.push(`/service-orders/${id}/edit`)} /> : undefined,
        }}
      />
      <Card>
        <DetailHeader overline={SERVICE_TYPE[o.type]} title={o.customer.name} badge={<Badge label={s.label} tone={s.tone} />} />
        <Divider />
        <KeyValue label="Programada" value={o.scheduledAt ? dateTime(o.scheduledAt) : 'Sin fecha'} />
        <KeyValue label="Responsable" value={o.assignedTo} />
        <KeyValue label="Iniciada" value={o.startedAt ? dateTime(o.startedAt) : undefined} />
        <KeyValue label="Finalizada" value={o.completedAt ? dateTime(o.completedAt) : undefined} />
        <Row style={{ flexWrap: 'wrap' }}>
          {!!o.customer.phone && <Button compact variant="secondary" icon="call-outline" title="Llamar" onPress={() => void Linking.openURL(`tel:${o.customer.phone}`)} />}
          {!!o.serviceAddress && <Button compact variant="secondary" icon="navigate-outline" title="Mapa" onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.serviceAddress!)}`)} />}
          {o.sale && <Button compact variant="secondary" icon="cart-outline" title={o.sale.folio} onPress={() => router.push(`/sales/${o.sale!.id}`)} />}
        </Row>
      </Card>

      {o.status === 'CANCELLED' && o.cancelReason && <Banner tone="danger" text={`Cancelada: ${o.cancelReason}`} />}

      {open && (
        <Card>
          <Text variant="label">Acciones</Text>
          {canSchedule && (
            <Button title={o.scheduledAt ? 'Reprogramar' : 'Programar'} icon="calendar-outline" variant="secondary" onPress={() => { setNewDate(o.scheduledAt); setScheduleOpen((v) => !v); }} />
          )}
          {scheduleOpen && (
            <View style={{ gap: spacing.sm }}>
              <DateField label="Nueva fecha y hora" mode="datetime" value={newDate} onChange={setNewDate} />
              <Button title="Guardar fecha" disabled={!newDate} loading={schedule.isPending} onPress={() => newDate && schedule.mutate(newDate)} />
            </View>
          )}
          {canSchedule && (
            <Button title="Iniciar trabajo" icon="play-outline" variant="secondary" loading={start.isPending}
              onPress={async () => { if (await confirm('Iniciar trabajo', '¿Marcar la orden como "en proceso"?', 'Iniciar')) start.mutate(); }} />
          )}
          <Button title="Marcar como completada" icon="checkmark-done-outline" onPress={() => setCompleteOpen(true)} />
          <Button title="Cancelar orden" icon="ban-outline" variant="danger" onPress={() => setCancelOpen(true)} />
        </Card>
      )}

      <DocumentActions path={`/service-orders/${id}/pdf`} filename={`${o.folio}.pdf`} />

      <SectionTitle>Trabajo</SectionTitle>
      <Card>
        <KeyValue label="Dirección" value={o.serviceAddress} stacked />
        <KeyValue label="Referencias" value={o.locationReferences} stacked />
        <KeyValue label="Equipos" value={o.relatedEquipment} stacked />
        <KeyValue label="Descripción" value={o.description} stacked />
        <KeyValue label="Trabajo realizado" value={o.workPerformed} stacked />
        <KeyValue label="Observaciones" value={o.observations} stacked />
      </Card>

      <SectionTitle
        action={open ? <Button compact variant="ghost" icon="create-outline" title="Editar" onPress={() => router.push(`/service-orders/${id}/edit`)} /> : undefined}
      >
        Materiales y servicios utilizados
      </SectionTitle>
      <Card>
        {o.materials.length === 0 && <Text variant="muted">Sin materiales registrados. Agrégalos con “Editar”.</Text>}
        {o.materials.map((m) => (
          <Row key={m.id} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text>{m.description}</Text>
              <Text variant="small">
                {qty(m.quantity)} {m.unit}
                {m.unitPrice ? ` × ${money(m.unitPrice)}` : ' · sin precio'}
              </Text>
            </View>
            {!!m.unitPrice && <Text variant="money">{money(Number(m.unitPrice) * Number(m.quantity))}</Text>}
          </Row>
        ))}
        {materialsTotal.data && (
          <KeyValue label="Importe de materiales" value={money(materialsTotal.data.totals.total)} strong />
        )}
        {o.materials.some((m) => m.unitPrice) && (
          <Button
            title="Cobrar materiales"
            icon="cash-outline"
            variant="secondary"
            onPress={() => router.push({ pathname: '/sales/new', params: { customerId: o.customer.id, serviceOrderId: id } })}
          />
        )}
      </Card>

      <SectionTitle>Evidencia fotográfica</SectionTitle>
      <Card>
        {o.photos.length === 0 && <Text variant="muted">Sin fotos.</Text>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {o.photos.map((p) => (
            <Pressable
              key={p.id}
              accessibilityLabel="Foto de evidencia. Mantén presionado para eliminar."
              onLongPress={async () => { if (await confirm('Eliminar foto', '¿Eliminar esta foto de la orden?', 'Eliminar', true)) removePhoto.mutate(p.id); }}
            >
              <AuthImage path={`/service-orders/${id}/photos/${p.id}`} style={{ width: 120, height: 120, borderRadius: radius.md }} />
            </Pressable>
          ))}
        </ScrollView>
        <Row>
          <Button title="Cámara" icon="camera-outline" variant="secondary" style={{ flex: 1 }} loading={addPhoto.isPending && addPhoto.variables === 'camera'} onPress={() => addPhoto.mutate('camera')} />
          <Button title="Galería" icon="images-outline" variant="secondary" style={{ flex: 1 }} loading={addPhoto.isPending && addPhoto.variables === 'library'} onPress={() => addPhoto.mutate('library')} />
        </Row>
        {o.photos.length > 0 && <Text variant="small">Mantén presionada una foto para eliminarla.</Text>}
      </Card>

      {o.warranties.length > 0 && (
        <>
          <SectionTitle>Garantías</SectionTitle>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {o.warranties.map((w) => (
              <ListItem key={w.id} title={`${w.folio} · ${WARRANTY_TYPE[w.type]}`} subtitle={`Vence ${dateOnly(w.endDate)}`} onPress={() => router.push(`/warranties/${w.id}`)} />
            ))}
          </Card>
        </>
      )}
      {o.status === 'COMPLETED' && (
        <Button title="Registrar garantía de instalación" icon="shield-checkmark-outline" variant="secondary"
          onPress={() => router.push({ pathname: '/warranties/new', params: { customerId: o.customer.id, serviceOrderId: id, saleId: o.saleId ?? undefined, type: 'WORKMANSHIP' } })} />
      )}

      <ServiceOrderExpenses serviceOrderId={id} canAdd={o.status !== 'CANCELLED'} />
      <HistoryList path={`/service-orders/${id}/history`} queryKey={key} />

      <TextPromptDialog
        visible={completeOpen}
        title="Confirmar trabajo completado"
        message="Confirma solo si el trabajo realmente se terminó. Describe lo que se realizó; quedará en la orden y en el PDF."
        label="Trabajo realizado"
        confirmText="Sí, se completó"
        loading={complete.isPending}
        onCancel={() => setCompleteOpen(false)}
        onConfirm={(text) => complete.mutate(text)}
      />
      <TextPromptDialog
        visible={cancelOpen}
        title="Cancelar orden"
        label="Motivo"
        confirmText="Cancelar orden"
        destructive
        loading={cancel.isPending}
        onCancel={() => setCancelOpen(false)}
        onConfirm={(reason) => cancel.mutate(reason)}
      />
    </Screen>
  );
}
