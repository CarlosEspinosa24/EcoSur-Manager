import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { CustomerPicker } from '@/components/domain/pickers';
import {
  Banner,
  Button,
  Card,
  DateField,
  ListItem,
  Loading,
  Screen,
  SectionTitle,
  Segmented,
  Text,
  TextField,
} from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { nullIfEmpty } from '@/lib/forms';
import { dateOnly, todayString } from '@/lib/format';
import { WARRANTY_TYPE } from '@/lib/labels';
import type { Customer, Warranty } from '@/lib/types';
import { toast } from '@/lib/toast';

interface Suggestion {
  type: 'MANUFACTURER' | 'WORKMANSHIP';
  saleItemId: string;
  catalogItemId: string;
  itemDescription: string;
  startDate: string;
  durationMonths: number;
  endDate: string;
  coverage: string | null;
}

type EndMode = 'months' | 'date' | 'unknown';

export default function NewWarrantyScreen() {
  const params = useLocalSearchParams<{ customerId?: string; saleId?: string; serviceOrderId?: string; type?: string }>();
  const qc = useQueryClient();
  const preselected = useQuery({
    queryKey: ['customer', params.customerId],
    queryFn: () => api.get<Customer>(`/customers/${params.customerId}`),
    enabled: !!params.customerId,
  });
  const suggestions = useQuery({
    queryKey: ['warranty-suggestions', params.saleId],
    queryFn: () => api.get<Suggestion[]>(`/warranties/suggestions/sale/${params.saleId}`),
    enabled: !!params.saleId,
  });

  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [type, setType] = useState<'MANUFACTURER' | 'WORKMANSHIP'>(params.type === 'WORKMANSHIP' ? 'WORKMANSHIP' : 'MANUFACTURER');
  const [saleItemId, setSaleItemId] = useState<string | null>(null);
  const [itemDescription, setItemDescription] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [startDate, setStartDate] = useState<string | null>(todayString());
  const [endMode, setEndMode] = useState<EndMode>('months');
  const [months, setMonths] = useState('');
  const [endDate, setEndDate] = useState<string | null>(null);
  const [coverage, setCoverage] = useState('');
  const [referenceDocument, setReferenceDocument] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  if (params.customerId && preselected.isLoading) return <Loading />;
  const selected = customer ?? (preselected.data ? { id: preselected.data.id, name: preselected.data.name } : null);

  const applySuggestion = (s: Suggestion) => {
    setType(s.type);
    setSaleItemId(s.saleItemId);
    setItemDescription(s.itemDescription);
    setStartDate(s.startDate);
    setEndMode('months');
    setMonths(String(s.durationMonths));
    if (s.coverage) setCoverage(s.coverage);
  };

  const save = async () => {
    if (!selected) return showError('Elige un cliente.');
    if (!itemDescription.trim()) return showError('Indica el producto o servicio cubierto.');
    if (!startDate) return showError('Indica la fecha de inicio.');
    if (endMode === 'months' && !/^\d{1,3}$/.test(months)) return showError('Indica la duración en meses o elige otra opción.');
    if (endMode === 'date' && !endDate) return showError('Elige la fecha de vencimiento.');
    setSaving(true);
    try {
      const w = await api.post<Warranty>('/warranties', {
        customerId: selected.id,
        type,
        ...(params.saleId ? { saleId: params.saleId } : {}),
        ...(saleItemId ? { saleItemId } : {}),
        ...(params.serviceOrderId ? { serviceOrderId: params.serviceOrderId } : {}),
        itemDescription: itemDescription.trim(),
        serialNumber: nullIfEmpty(serialNumber),
        startDate,
        ...(endMode === 'months' ? { durationMonths: Number(months) } : {}),
        ...(endMode === 'date' ? { endDate } : {}),
        coverage: nullIfEmpty(coverage),
        referenceDocument: nullIfEmpty(referenceDocument),
        notes: nullIfEmpty(notes),
      });
      await Promise.all(['warranties', 'dashboard', 'sale', 'service-order', 'customer'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast('Garantía registrada');
      router.replace(`/warranties/${w.id}`);
    } catch (e) {
      showError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      {suggestions.data && suggestions.data.length > 0 && (
        <>
          <SectionTitle>Sugerencias de la venta</SectionTitle>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {suggestions.data.map((s) => (
              <ListItem
                key={`${s.saleItemId}-${s.type}`}
                title={s.itemDescription}
                subtitle={`${WARRANTY_TYPE[s.type]} · ${s.durationMonths} meses · hasta ${dateOnly(s.endDate)}`}
                onPress={() => applySuggestion(s)}
              />
            ))}
          </Card>
          <Text variant="small">Basadas en los meses de garantía capturados en el catálogo. Revísalas antes de guardar.</Text>
        </>
      )}

      <Card>
        <CustomerPicker value={selected} onChange={setCustomer} disabled={!!params.customerId} />
        <Segmented
          label="Tipo de garantía"
          value={type}
          onChange={setType}
          options={[
            { value: 'MANUFACTURER', label: 'Fabricante' },
            { value: 'WORKMANSHIP', label: 'Instalación / servicio' },
          ]}
        />
        <TextField label="Producto o servicio cubierto" value={itemDescription} onChangeText={setItemDescription} required />
        <TextField label="Número de serie" value={serialNumber} onChangeText={setSerialNumber} autoCapitalize="characters" />
      </Card>

      <SectionTitle>Vigencia</SectionTitle>
      <Card>
        <DateField label="Inicio" value={startDate} onChange={setStartDate} required />
        <Segmented
          label="Vencimiento"
          value={endMode}
          onChange={setEndMode}
          options={[
            { value: 'months', label: 'Meses' },
            { value: 'date', label: 'Fecha' },
            { value: 'unknown', label: 'No se sabe' },
          ]}
        />
        {endMode === 'months' && <TextField label="Duración (meses)" value={months} onChangeText={setMonths} keyboardType="number-pad" />}
        {endMode === 'date' && <DateField label="Fecha de vencimiento" value={endDate} onChange={setEndDate} />}
        {endMode === 'unknown' && <Banner text="Se registrará sin fecha de vencimiento. Puedes agregarla después." />}
      </Card>

      <SectionTitle>Condiciones</SectionTitle>
      <Card>
        <TextField label="Condiciones de cobertura" value={coverage} onChangeText={setCoverage} multiline hint="Solo información verificada (póliza del fabricante o condiciones de EcoSur)." />
        <TextField label="Documento de referencia" value={referenceDocument} onChangeText={setReferenceDocument} placeholder="Ej. póliza, factura del proveedor" />
        <TextField label="Observaciones" value={notes} onChangeText={setNotes} multiline />
      </Card>
      <Button title="Guardar garantía" icon="save-outline" onPress={() => void save()} loading={saving} />
    </Screen>
  );
}
