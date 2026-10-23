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
};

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
          {h.user ? ` (${h.user.name})` : ''}
        </Text>
      ))}
    </Card>
  );
}
