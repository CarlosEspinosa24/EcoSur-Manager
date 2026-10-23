import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { DocumentActions } from '@/components/domain/DocumentActions';
import { HistoryList } from '@/components/domain/HistoryList';
import {
  Badge,
  Banner,
  Button,
  Card,
  ErrorState,
  KeyValue,
  Loading,
  Row,
  Screen,
  SectionTitle,
  SelectField,
  Text,
  TextPromptDialog,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { date, dateOnly } from '@/lib/format';
import { CLAIM_STATUS, WARRANTY_STATUS, WARRANTY_TYPE } from '@/lib/labels';
import { useAction, useDetail } from '@/lib/queries';
import type { Warranty } from '@/lib/types';
import { spacing } from '@/theme';

export default function WarrantyDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = ['warranty', id];
  const q = useDetail<Warranty>(key, `/warranties/${id}`);
  const invalidate = [key, ['warranties']];
  const [voidOpen, setVoidOpen] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [resolving, setResolving] = useState<{ id: string; status: string } | null>(null);

  const voidIt = useAction((reason: string) => api.post(`/warranties/${id}/void`, { reason }), { invalidate, onSuccess: () => setVoidOpen(false) });
  const addClaim = useAction((description: string) => api.post(`/warranties/${id}/claims`, { description }), { invalidate, onSuccess: () => setClaimOpen(false) });
  const updateClaim = useAction(
    (v: { claimId: string; status: string; resolution?: string }) =>
      api.patch(`/warranties/${id}/claims/${v.claimId}`, { status: v.status, ...(v.resolution ? { resolution: v.resolution } : {}) }),
    { invalidate, onSuccess: () => setResolving(null) },
  );

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const w = q.data;
  const st = WARRANTY_STATUS[w.effectiveStatus];

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Stack.Screen options={{ title: w.folio }} />
      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Text variant="subtitle" style={{ flex: 1 }}>{w.itemDescription}</Text>
          <Badge label={st.label} tone={st.tone} />
        </Row>
        <KeyValue label="Tipo" value={WARRANTY_TYPE[w.type]} />
        <KeyValue label="Cliente" value={w.customer.name} />
        <KeyValue label="Número de serie" value={w.serialNumber} />
        <KeyValue label="Inicio" value={dateOnly(w.startDate)} />
        <KeyValue label="Vencimiento" value={w.endDate ? dateOnly(w.endDate) : 'No especificado'} />
        <KeyValue label="Documento" value={w.referenceDocument} />
        <Row style={{ flexWrap: 'wrap' }}>
          {w.sale && <Button compact variant="secondary" icon="cart-outline" title={w.sale.folio} onPress={() => router.push(`/sales/${w.sale!.id}`)} />}
          {w.serviceOrder && <Button compact variant="secondary" icon="construct-outline" title={w.serviceOrder.folio} onPress={() => router.push(`/service-orders/${w.serviceOrder!.id}`)} />}
        </Row>
      </Card>
      {w.status === 'VOID' && w.voidReason && <Banner tone="danger" text={`Anulada: ${w.voidReason}`} />}

      <SectionTitle>Condiciones de cobertura</SectionTitle>
      <Card>
        <Text>{w.coverage ?? 'Sin condiciones registradas.'}</Text>
        {w.notes && <Text variant="muted">{w.notes}</Text>}
      </Card>

      <DocumentActions path={`/warranties/${id}/pdf`} filename={`${w.folio}.pdf`} />

      <SectionTitle action={w.status === 'ACTIVE' ? <Button compact variant="ghost" icon="add" title="Incidencia" onPress={() => setClaimOpen(true)} /> : undefined}>
        Historial de atención
      </SectionTitle>
      <Card>
        {(w.claims ?? []).length === 0 && <Text variant="muted">Sin incidencias registradas.</Text>}
        {(w.claims ?? []).map((c) => (
          <View key={c.id} style={{ gap: spacing.xs, paddingVertical: spacing.xs }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="muted">{date(c.reportedAt)}</Text>
              <Badge label={CLAIM_STATUS[c.status].label} tone={CLAIM_STATUS[c.status].tone} />
            </Row>
            <Text>{c.description}</Text>
            {c.resolution && <Text variant="muted">Resolución: {c.resolution}</Text>}
            {(c.status === 'OPEN' || c.status === 'IN_PROGRESS') && (
              <SelectField
                label="Actualizar estado"
                value={null}
                placeholder="Cambiar estado…"
                options={[
                  { value: 'IN_PROGRESS', label: 'En atención' },
                  { value: 'RESOLVED', label: 'Resuelta' },
                  { value: 'REJECTED', label: 'No procede' },
                ]}
                onChange={(status) =>
                  status === 'IN_PROGRESS' ? updateClaim.mutate({ claimId: c.id, status }) : setResolving({ id: c.id, status })
                }
              />
            )}
          </View>
        ))}
      </Card>

      {w.status === 'ACTIVE' && <Button title="Anular garantía" icon="ban-outline" variant="danger" onPress={() => setVoidOpen(true)} />}
      <HistoryList path={`/warranties/${id}/history`} queryKey={key} />

      <TextPromptDialog visible={claimOpen} title="Nueva incidencia" label="Descripción del problema" confirmText="Registrar" loading={addClaim.isPending} onCancel={() => setClaimOpen(false)} onConfirm={(t) => addClaim.mutate(t)} />
      <TextPromptDialog
        visible={!!resolving}
        title={resolving?.status === 'RESOLVED' ? 'Resolver incidencia' : 'Incidencia no procede'}
        label="Resolución / explicación"
        confirmText="Guardar"
        loading={updateClaim.isPending}
        onCancel={() => setResolving(null)}
        onConfirm={(t) => resolving && updateClaim.mutate({ claimId: resolving.id, status: resolving.status, resolution: t })}
      />
      <TextPromptDialog visible={voidOpen} title="Anular garantía" message="Queda registrada como anulada; no se borra." label="Motivo" confirmText="Anular" destructive loading={voidIt.isPending} onCancel={() => setVoidOpen(false)} onConfirm={(r) => voidIt.mutate(r)} />
    </Screen>
  );
}
