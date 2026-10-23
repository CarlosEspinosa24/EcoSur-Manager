import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { DraftLine, LineItemsEditor, lineToPayload } from '@/components/domain/LineItemsEditor';
import { CustomerPicker } from '@/components/domain/pickers';
import { Banner, Button, Card, DateField, Loading, Screen, SectionTitle, Text, TextField } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { newRequestId, nullIfEmpty } from '@/lib/forms';
import type { Customer, Sale } from '@/lib/types';

export default function NewSaleScreen() {
  const { customerId } = useLocalSearchParams<{ customerId?: string }>();
  const qc = useQueryClient();
  const preselected = useQuery({
    queryKey: ['customer', customerId],
    queryFn: () => api.get<Customer>(`/customers/${customerId}`),
    enabled: !!customerId,
  });
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [saleDate, setSaleDate] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  // Un identificador por intento de venta: si la red falla y se reintenta, no se duplica.
  const requestId = useRef(newRequestId());

  if (customerId && preselected.isLoading) return <Loading />;
  const selected = customer ?? (preselected.data ? { id: preselected.data.id, name: preselected.data.name } : null);

  const save = async () => {
    if (!selected) return showError('Elige un cliente.');
    if (!lines.length) return showError('Agrega al menos un concepto.');
    setSaving(true);
    try {
      const sale = await api.post<Sale>('/sales', {
        customerId: selected.id,
        clientRequestId: requestId.current,
        items: lines.map(lineToPayload),
        ...(saleDate ? { saleDate } : {}),
        notes: nullIfEmpty(notes),
      });
      await Promise.all(['sales', 'dashboard', 'customer'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      router.replace(`/sales/${sale.id}`);
    } catch (e) {
      showError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Banner text="Usa la venta directa cuando no hubo cotización previa (por ejemplo, venta de mostrador)." />
      <Card>
        <CustomerPicker value={selected} onChange={setCustomer} />
        <DateField label="Fecha y hora de la venta" mode="datetime" value={saleDate} onChange={setSaleDate} clearable />
        {!saleDate && <Text variant="small">Si no eliges fecha, se registra con la hora actual.</Text>}
      </Card>
      <SectionTitle>Conceptos</SectionTitle>
      <LineItemsEditor lines={lines} onChange={setLines} />
      <Card>
        <TextField label="Observaciones" value={notes} onChangeText={setNotes} multiline />
      </Card>
      <Button title="Registrar venta" icon="checkmark-circle-outline" onPress={() => void save()} loading={saving} />
    </Screen>
  );
}
