import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Card, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { AuditEntry } from '@/lib/types';

const ACTION_LABEL: Record<string, string> = {
  CREATED: 'Creación',
  UPDATED: 'Modificación',
  ISSUED: 'Emitida',
  ACCEPTED: 'Aceptada',
  REJECTED: 'Rechazada',
  EXPIRED: 'Vencida',
  CANCELLED: 'Cancelación',
  DUPLICATED: 'Duplicada',
  CONVERTED_TO_SALE: 'Convertida en venta',
  CREATED_FROM_QUOTE: 'Creada desde cotización',
  CREATED_DIRECT: 'Venta directa registrada',
  PAYMENT_ADDED: 'Pago registrado',
  PAYMENT_CANCELLED: 'Pago cancelado',
  SCHEDULED: 'Programada',
  RESCHEDULED: 'Reprogramada',
  STARTED: 'Iniciada',
  COMPLETED: 'Completada',
  PHOTO_ADDED: 'Foto agregada',
  PHOTO_REMOVED: 'Foto eliminada',
  VOIDED: 'Anulada',
  CLAIM_OPENED: 'Incidencia registrada',
  CLAIM_UPDATED: 'Incidencia actualizada',
  RECEIPT_ADDED: 'Comprobante agregado',
  RECEIPT_REPLACED: 'Comprobante reemplazado',
  RECEIPT_REMOVED: 'Comprobante quitado',
};

/** Campos corregidos (bitácora de gastos): importe y fecha muestran el valor anterior y el nuevo. */
const FIELD_LABEL: Record<string, string> = {
  amount: 'importe',
  expenseDate: 'fecha',
  description: 'descripción',
  categoryId: 'categoría',
  paymentMethodId: 'método de pago',
  supplier: 'proveedor',
  reference: 'referencia',
  notes: 'notas',
  saleId: 'venta',
  serviceOrderId: 'orden de servicio',
};
const SHOW_VALUES = new Set(['amount', 'expenseDate']);

function describeChanges(data: Record<string, unknown> | null) {
  const changes = data?.changes;
  if (!changes || typeof changes !== 'object') return '';
  const parts = Object.entries(changes as Record<string, { from: string | null; to: string | null }>)
    .filter(([field]) => FIELD_LABEL[field])
    .map(([field, c]) =>
      SHOW_VALUES.has(field) ? `${FIELD_LABEL[field]}: ${c.from ?? '—'} → ${c.to ?? '—'}` : FIELD_LABEL[field],
    );
  return parts.length ? ` — ${parts.join(', ')}` : '';
}

/** Historial de cambios (bitácora de auditoría) de un registro. */
export function HistoryList({ path, queryKey }: { path: string; queryKey: unknown[] }) {
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: [...queryKey, 'history'], queryFn: () => api.get<AuditEntry[]>(path), enabled: open });

  if (!open) return <Button title="Ver historial de cambios" icon="time-outline" variant="ghost" onPress={() => setOpen(true)} />;
  return (
    <Card>
      <Text variant="label">Historial</Text>
      {q.isLoading && <Text variant="muted">Cargando…</Text>}
      {q.data?.map((h) => (
        <Text key={h.id} variant="muted">
          {dateTime(h.createdAt)} · {ACTION_LABEL[h.action] ?? h.action}
          {h.data && typeof h.data.reason === 'string' ? ` — ${h.data.reason}` : ''}
          {describeChanges(h.data)}
          {h.user ? ` (${h.user.name})` : ''}
        </Text>
      ))}
    </Card>
  );
}
