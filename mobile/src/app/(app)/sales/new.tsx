import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { DraftLine, LineItemsEditor, lineFromMaterial, lineToPayload } from '@/components/domain/LineItemsEditor';
import { CustomerPicker } from '@/components/domain/pickers';
import { Banner, Button, Card, DateField, ErrorState, Loading, Screen, SectionTitle, Text, TextField } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { newRequestId, nullIfEmpty } from '@/lib/forms';
import type { Customer, Sale, ServiceOrder } from '@/lib/types';
import { toast } from '@/lib/toast';

/**
 * Venta directa. Si llega `serviceOrderId` ("Cobrar materiales" desde una orden),
 * se precarga con los materiales utilizados que tienen precio.
 */
export default function NewSaleScreen() {
  const { customerId, serviceOrderId } = useLocalSearchParams<{ customerId?: string; serviceOrderId?: string }>();
  const customer = useQuery({
    queryKey: ['customer', customerId],
    queryFn: () => api.get<Customer>(`/customers/${customerId}`),
    enabled: !!customerId,
  });
  const order = useQuery({
    queryKey: ['service-order', serviceOrderId],
    queryFn: () => api.get<ServiceOrder>(`/service-orders/${serviceOrderId}`),
    enabled: !!serviceOrderId,
  });

  if ((customerId && customer.isLoading) || (serviceOrderId && order.isLoading)) return <Loading />;
  if (serviceOrderId && !order.data) return <ErrorState message={errorMessage(order.error)} onRetry={() => void order.refetch()} />;

  const fromOrder = order.data;
  return (
    <SaleForm
      initialCustomer={customer.data ? { id: customer.data.id, name: customer.data.name } : null}
      initialLines={fromOrder ? fromOrder.materials.filter((m) => m.unitPrice).map(lineFromMaterial) : []}
      initialNotes={fromOrder ? `Materiales utilizados en la orden de servicio ${fromOrder.folio}.` : ''}
      fromOrderFolio={fromOrder?.folio}
    />
  );
}

function SaleForm({
  initialCustomer,
  initialLines,
  initialNotes,
  fromOrderFolio,
}: {
  initialCustomer: { id: string; name: string } | null;
  initialLines: DraftLine[];
  initialNotes: string;
  fromOrderFolio?: string;
}) {
  const qc = useQueryClient();
  const [customer, setCustomer] = useState(initialCustomer);
  const [lines, setLines] = useState<DraftLine[]>(initialLines);
  const [saleDate, setSaleDate] = useState<string | null>(null);
  const [notes, setNotes] = useState(initialNotes);
  const [saving, setSaving] = useState(false);
  // Un identificador por intento de venta: si la red falla y se reintenta, no se duplica.
  const requestId = useRef(newRequestId());

  const save = async () => {
    if (!customer) return showError('Elige un cliente.');
    if (!lines.length) return showError('Agrega al menos un concepto.');
    setSaving(true);
    try {
      const sale = await api.post<Sale>('/sales', {
        customerId: customer.id,
        clientRequestId: requestId.current,
        items: lines.map(lineToPayload),
        ...(saleDate ? { saleDate } : {}),
        notes: nullIfEmpty(notes),
      });
      await Promise.all(['sales', 'dashboard', 'customer'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast('Venta registrada');
      router.replace(`/sales/${sale.id}`);
    } catch (e) {
      showError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Banner
        text={
          fromOrderFolio
            ? `Cobro de materiales de la orden ${fromOrderFolio}. Revisa cantidades y precios antes de registrar.`
            : 'Usa la venta directa cuando no hubo cotización previa (por ejemplo, venta de mostrador).'
        }
      />
      <Card>
        <CustomerPicker value={customer} onChange={setCustomer} disabled={!!fromOrderFolio} />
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
