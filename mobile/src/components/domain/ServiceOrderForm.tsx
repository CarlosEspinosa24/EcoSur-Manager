import { useState } from 'react';
import {
  Button,
  Card,
  DateField,
  Screen,
  SectionTitle,
  SelectField,
  Text,
  TextField,
} from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { errorMessage } from '@/lib/api';
import { nullIfEmpty } from '@/lib/forms';
import { SERVICE_TYPE } from '@/lib/labels';
import type { Customer, Material } from '@/lib/types';
import { MaterialsEditor } from './MaterialsEditor';
import { CustomerPicker } from './pickers';

export interface ServiceOrderInitial {
  customer: { id: string; name: string } | null;
  saleId?: string | null;
  type?: string;
  description?: string;
  serviceAddress?: string | null;
  locationReferences?: string | null;
  relatedEquipment?: string | null;
  assignedTo?: string | null;
  observations?: string | null;
  materials?: Material[];
}

const QTY_RE = /^\d{1,9}(\.\d{1,3})?$/;

export function ServiceOrderForm({
  initial,
  isNew,
  onSubmit,
}: {
  initial: ServiceOrderInitial;
  isNew: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [customer, setCustomer] = useState(initial.customer);
  const [type, setType] = useState(initial.type ?? 'INSTALLATION');
  const [description, setDescription] = useState(initial.description ?? '');
  const [serviceAddress, setServiceAddress] = useState(initial.serviceAddress ?? '');
  const [locationReferences, setLocationReferences] = useState(initial.locationReferences ?? '');
  const [relatedEquipment, setRelatedEquipment] = useState(initial.relatedEquipment ?? '');
  const [assignedTo, setAssignedTo] = useState(initial.assignedTo ?? '');
  const [observations, setObservations] = useState(initial.observations ?? '');
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);
  const [materials, setMaterials] = useState<Material[]>(initial.materials ?? []);
  const [saving, setSaving] = useState(false);

  const fillFromCustomer = (c: Customer) => {
    setCustomer(c);
    if (!serviceAddress) setServiceAddress([c.street, c.neighborhood, c.city, c.state].filter(Boolean).join(', '));
    if (!locationReferences && c.locationReferences) setLocationReferences(c.locationReferences);
  };

  const submit = async () => {
    if (!customer) return showError('Elige un cliente.');
    if (description.trim().length < 3) return showError('Describe el trabajo a realizar.');
    const bad = materials.findIndex((m) => !m.description.trim() || !QTY_RE.test(m.quantity) || Number(m.quantity) <= 0);
    if (bad >= 0) return showError(`Revisa el material ${bad + 1}: descripción y cantidad válidas.`);
    setSaving(true);
    try {
      await onSubmit({
        ...(isNew ? { customerId: customer.id, ...(initial.saleId ? { saleId: initial.saleId } : {}) } : {}),
        type,
        description: description.trim(),
        serviceAddress: nullIfEmpty(serviceAddress),
        locationReferences: nullIfEmpty(locationReferences),
        relatedEquipment: nullIfEmpty(relatedEquipment),
        assignedTo: nullIfEmpty(assignedTo),
        observations: nullIfEmpty(observations),
        ...(isNew && scheduledAt ? { scheduledAt } : {}),
        materials: materials.map((m) => ({
          ...(m.catalogItemId ? { catalogItemId: m.catalogItemId } : {}),
          description: m.description.trim(),
          quantity: m.quantity.trim(),
          unit: nullIfEmpty(m.unit) ?? 'pieza',
          unitPrice: m.unitPrice ? Number(m.unitPrice).toFixed(2) : null,
        })),
      });
    } catch (e) {
      showError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Card>
        <CustomerPicker value={customer} onChange={fillFromCustomer} disabled={!isNew} />
        <SelectField
          label="Tipo de trabajo"
          value={type}
          onChange={setType}
          options={Object.entries(SERVICE_TYPE).map(([value, label]) => ({ value, label }))}
          required
        />
        <TextField label="Descripción del trabajo" value={description} onChangeText={setDescription} multiline required />
        <TextField label="Equipos relacionados" value={relatedEquipment} onChangeText={setRelatedEquipment} multiline placeholder="Ej. Minisplit 1 ton, marca y modelo" />
        {isNew && (
          <>
            <DateField label="Fecha programada" mode="datetime" value={scheduledAt} onChange={setScheduledAt} clearable />
            <Text variant="small">Sin fecha, la orden queda como pendiente de programar.</Text>
          </>
        )}
        <TextField label="Técnico o responsable" value={assignedTo} onChangeText={setAssignedTo} />
      </Card>

      <SectionTitle>Lugar del servicio</SectionTitle>
      <Card>
        <TextField label="Dirección" value={serviceAddress} onChangeText={setServiceAddress} multiline />
        <TextField label="Referencias" value={locationReferences} onChangeText={setLocationReferences} multiline />
      </Card>

      <SectionTitle>Materiales y servicios utilizados</SectionTitle>
      <MaterialsEditor materials={materials} onChange={setMaterials} />

      <SectionTitle>Observaciones</SectionTitle>
      <Card>
        <TextField label="Observaciones" value={observations} onChangeText={setObservations} multiline />
      </Card>

      <Button title={isNew ? 'Crear orden' : 'Guardar cambios'} icon="save-outline" onPress={() => void submit()} loading={saving} />
    </Screen>
  );
}
