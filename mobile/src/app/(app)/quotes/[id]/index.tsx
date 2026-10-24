import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { DocumentActions } from '@/components/domain/DocumentActions';
import { HistoryList } from '@/components/domain/HistoryList';
import { LinesSummary } from '@/components/domain/LinesSummary';
import {
  Badge,
  DetailHeader,
  Divider,
  Banner,
  Button,
  Card,
  confirm,
  ErrorState,
  KeyValue,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
  TextPromptDialog,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { date, dateOnly, money } from '@/lib/format';
import { QUOTE_STATUS } from '@/lib/labels';
import { useAction, useDetail } from '@/lib/queries';
import type { Quote, Sale } from '@/lib/types';

export default function QuoteDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = ['quote', id];
  const q = useDetail<Quote>(key, `/quotes/${id}`);
  const [cancelOpen, setCancelOpen] = useState(false);
  const invalidate = [key, ['quotes'], ['customer']];

  const issue = useAction(() => api.post<Quote>(`/quotes/${id}/issue`), { success: 'Cotización emitida', invalidate });
  const status = useAction((s: 'ACCEPTED' | 'REJECTED') => api.post<Quote>(`/quotes/${id}/status`, { status: s }), { success: 'Estado de la cotización actualizado', invalidate });
  const cancel = useAction((reason: string) => api.post<Quote>(`/quotes/${id}/cancel`, { reason }), {
    success: 'Cotización cancelada',
    invalidate,
    onSuccess: () => setCancelOpen(false),
  });
  const duplicate = useAction(() => api.post<Quote>(`/quotes/${id}/duplicate`), {
    success: 'Borrador duplicado',
    invalidate: [['quotes']],
    onSuccess: (copy) => router.push(`/quotes/${copy.id}/edit`),
  });
  // La API es idempotente: aunque se toque dos veces, solo existe una venta.
  const convert = useAction(() => api.post<Sale>(`/sales/from-quote/${id}`), {
    success: 'Venta registrada',
    invalidate: [...invalidate, ['sales']],
    onSuccess: (sale) => router.push(`/sales/${sale.id}`),
  });

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const quote = q.data;
  const s = QUOTE_STATUS[quote.status];
  const canCancel = ['DRAFT', 'SENT', 'ACCEPTED'].includes(quote.status) && !(quote.sale && quote.sale.status === 'ACTIVE');

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Stack.Screen options={{ title: quote.folio }} />

      <Card>
        <DetailHeader overline="Cotización" title={quote.customer.name} badge={<Badge label={s.label} tone={s.tone} />} amount={money(quote.total)} amountLabel="Total" />
        <Divider />
        <KeyValue label="Creada" value={date(quote.createdAt)} />
        <KeyValue label="Emitida" value={quote.issuedAt ? date(quote.issuedAt) : undefined} />
        <KeyValue label="Vigencia" value={dateOnly(quote.validUntil)} />
        <KeyValue label="Duplicada de" value={quote.duplicatedFrom?.folio} />
        {quote.sale && (
          <Button compact variant="secondary" icon="cart-outline" title={`Ver venta ${quote.sale.folio}`} onPress={() => router.push(`/sales/${quote.sale!.id}`)} />
        )}
      </Card>

      {quote.status === 'DRAFT' && <Banner text="Borrador: puedes editarlo. Al emitirlo se congelan precios y datos del cliente." />}
      {quote.status === 'EXPIRED' && <Banner tone="warning" text="La vigencia terminó. Duplícala para renovarla con nuevas fechas." />}
      {quote.status === 'CANCELLED' && quote.cancelReason && <Banner tone="danger" text={`Cancelada: ${quote.cancelReason}`} />}

      {/* Acciones según el estado */}
      {quote.status === 'DRAFT' && (
        <Row>
          <Button title="Editar" icon="create-outline" variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/quotes/${id}/edit`)} />
          <Button
            title="Emitir"
            icon="paper-plane-outline"
            style={{ flex: 1 }}
            loading={issue.isPending}
            onPress={async () => {
              if (await confirm('Emitir cotización', 'Se fijarán los precios y datos actuales. Después ya no podrá editarse.', 'Emitir')) issue.mutate();
            }}
          />
        </Row>
      )}
      {quote.status === 'SENT' && (
        <Row>
          <Button title="Rechazada" icon="close-circle-outline" variant="danger" style={{ flex: 1 }} loading={status.isPending && status.variables === 'REJECTED'}
            onPress={async () => { if (await confirm('Marcar como rechazada', '¿El cliente rechazó esta cotización?', 'Sí, rechazada', true)) status.mutate('REJECTED'); }} />
          <Button title="Aceptada" icon="checkmark-circle-outline" style={{ flex: 1 }} loading={status.isPending && status.variables === 'ACCEPTED'}
            onPress={async () => { if (await confirm('Marcar como aceptada', '¿El cliente aceptó esta cotización?', 'Sí, aceptada')) status.mutate('ACCEPTED'); }} />
        </Row>
      )}
      {quote.status === 'ACCEPTED' && !quote.sale && (
        <Button
          title="Convertir en venta"
          icon="cart-outline"
          loading={convert.isPending}
          onPress={async () => {
            if (await confirm('Convertir en venta', `Se registrará una venta por los conceptos de ${quote.folio}.`, 'Registrar venta')) convert.mutate();
          }}
        />
      )}

      {quote.status !== 'DRAFT' && <DocumentActions path={`/quotes/${id}/pdf`} filename={`${quote.folio}.pdf`} />}
      {quote.status === 'DRAFT' && <DocumentActions path={`/quotes/${id}/pdf`} filename={`${quote.folio}-borrador.pdf`} />}

      <SectionTitle>Conceptos</SectionTitle>
      <LinesSummary items={quote.items} totals={quote} />

      {!!(quote.installationAddress || quote.installationDetails) && (
        <>
          <SectionTitle>Instalación</SectionTitle>
          <Card>
            <KeyValue label="Domicilio" value={quote.installationAddress} stacked />
            {!!quote.installationDetails && <Text>{quote.installationDetails}</Text>}
          </Card>
        </>
      )}
      {!!(quote.notes || quote.terms) && (
        <>
          <SectionTitle>Observaciones y condiciones</SectionTitle>
          <Card>
            {!!quote.notes && <Text>{quote.notes}</Text>}
            {!!quote.terms && <Text variant="muted">{quote.terms}</Text>}
          </Card>
        </>
      )}

      <Row>
        <Button title="Duplicar" icon="copy-outline" variant="secondary" style={{ flex: 1 }} loading={duplicate.isPending} onPress={() => duplicate.mutate()} />
        {canCancel && <Button title="Cancelar" icon="ban-outline" variant="danger" style={{ flex: 1 }} onPress={() => setCancelOpen(true)} />}
      </Row>
      <HistoryList path={`/quotes/${id}/history`} queryKey={key} />

      <TextPromptDialog
        visible={cancelOpen}
        title="Cancelar cotización"
        message="La cotización quedará cancelada con el motivo indicado. No se borra."
        label="Motivo"
        confirmText="Cancelar cotización"
        destructive
        loading={cancel.isPending}
        onCancel={() => setCancelOpen(false)}
        onConfirm={(reason) => cancel.mutate(reason)}
      />
    </Screen>
  );
}
