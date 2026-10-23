import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Card, ChoiceChips, DateField, Screen, SectionTitle, Text, TextField } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { nullIfEmpty } from '@/lib/forms';
import { addDays, todayString } from '@/lib/format';
import { linesOf, toggleLine, VALIDITY_DAYS } from '@/lib/options';
import type { BusinessSettings, Customer } from '@/lib/types';
import { LineItemsEditor, DraftLine, lineToPayload } from './LineItemsEditor';
import { CustomerPicker } from './pickers';

export interface QuoteFormInitial {
  customer: { id: string; name: string } | null;
  lines: DraftLine[];
  validUntil?: string | null;
  notes?: string | null;
  terms?: string | null;
  installationDetails?: string | null;
  installationAddress?: string | null;
}

export type QuotePayload = ReturnType<typeof buildPayload>;

function buildPayload(s: {
  customer: { id: string } | null;
  lines: DraftLine[];
  validUntil: string | null;
  notes: string;
  terms: string;
  installationDetails: string;
  installationAddress: string;
}) {
  return {
    customerId: s.customer!.id,
    items: s.lines.map(lineToPayload),
    ...(s.validUntil ? { validUntil: s.validUntil } : {}),
    notes: nullIfEmpty(s.notes),
    terms: nullIfEmpty(s.terms),
    installationDetails: nullIfEmpty(s.installationDetails),
    installationAddress: nullIfEmpty(s.installationAddress),
  };
}

const addressOf = (c: Customer) =>
  [c.street, c.neighborhood, c.city, c.state].filter(Boolean).join(', ');

export function QuoteForm({
  initial,
  isNew,
  onSave,
}: {
  initial: QuoteFormInitial;
  isNew: boolean;
  onSave: (payload: QuotePayload, issue: boolean) => Promise<void>;
}) {
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<BusinessSettings>('/settings/business') });
  const [customer, setCustomer] = useState(initial.customer);
  const [lines, setLines] = useState<DraftLine[]>(initial.lines);
  const [validUntil, setValidUntil] = useState<string | null>(initial.validUntil?.slice(0, 10) ?? null);
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [terms, setTerms] = useState(initial.terms ?? '');
  const [termsTouched, setTermsTouched] = useState(!isNew);
  const [installationDetails, setInstallationDetails] = useState(initial.installationDetails ?? '');
  const [installationAddress, setInstallationAddress] = useState(initial.installationAddress ?? '');
  const [saving, setSaving] = useState<'draft' | 'issue' | null>(null);
  const [customerError, setCustomerError] = useState<string>();

  // Condiciones predeterminadas del negocio en cotizaciones nuevas (editables).
  const shownTerms = !termsTouched && isNew ? (settings.data?.defaultQuoteTerms ?? '') : terms;

  // Vigencias rápidas: hoy + 7, 15 o 30 días (más la predeterminada del negocio si es otra).
  const today = todayString();
  const days = [...new Set([...VALIDITY_DAYS, settings.data?.defaultQuoteValidityDays ?? 15])].sort((a, b) => a - b);
  const validityOptions = days.map((d) => ({ label: `${d} días`, date: addDays(today, d) }));

  const save = async (issue: boolean) => {
    if (!customer) return setCustomerError('Elige un cliente');
    if (validUntil && validUntil < todayString()) return showError('La vigencia no puede ser anterior a hoy.');
    if (issue && lines.length === 0) return showError('Agrega al menos un concepto antes de emitir.');
    setSaving(issue ? 'issue' : 'draft');
    try {
      await onSave(
        buildPayload({ customer, lines, validUntil, notes, terms: shownTerms, installationDetails, installationAddress }),
        issue,
      );
    } catch (e) {
      showError(errorMessage(e));
    } finally {
      setSaving(null);
    }
  };

  return (
    <Screen>
      <Card>
        <CustomerPicker
          value={customer}
          error={customerError}
          onChange={(c) => {
            setCustomer(c);
            setCustomerError(undefined);
            if (!installationAddress) setInstallationAddress(addressOf(c));
          }}
        />
        <ChoiceChips
          label="Vigencia"
          options={validityOptions.map((o) => o.label)}
          selected={validityOptions.filter((o) => o.date === validUntil).map((o) => o.label)}
          onToggle={(label) => setValidUntil(validityOptions.find((o) => o.label === label)?.date ?? null)}
        />
        <DateField label="O elige una fecha" value={validUntil} onChange={setValidUntil} clearable />
        {!validUntil && settings.data && (
          <Text variant="small">
            Sin fecha elegida: vigencia de {settings.data.defaultQuoteValidityDays} días a partir de hoy.
          </Text>
        )}
      </Card>

      <SectionTitle>Conceptos</SectionTitle>
      <LineItemsEditor lines={lines} onChange={setLines} />

      <SectionTitle>Instalación</SectionTitle>
      <Card>
        <TextField label="Domicilio de instalación" value={installationAddress} onChangeText={setInstallationAddress} multiline />
        <ChoiceChips
          label="Datos de la instalación"
          options={settings.data?.installationOptions ?? []}
          selected={linesOf(installationDetails)}
          onToggle={(o) => setInstallationDetails((t) => toggleLine(t, o))}
          hint="Toca las que apliquen. Puedes editar estas opciones en Configuración → Datos del negocio."
        />
        <TextField label="Otros detalles" value={installationDetails} onChangeText={setInstallationDetails} multiline placeholder="Se llena con las opciones elegidas; puedes agregar más" />
      </Card>

      <SectionTitle>Observaciones y condiciones</SectionTitle>
      <Card>
        <ChoiceChips
          label="Observaciones frecuentes"
          options={settings.data?.noteOptions ?? []}
          selected={linesOf(notes)}
          onToggle={(o) => setNotes((t) => toggleLine(t, o))}
        />
        <TextField label="Observaciones" value={notes} onChangeText={setNotes} multiline />
        <TextField
          label="Condiciones"
          value={shownTerms}
          onChangeText={(v) => {
            setTermsTouched(true);
            setTerms(v);
          }}
          multiline
          hint="Se precargan las condiciones configuradas por el negocio."
        />
      </Card>

      <Button title="Guardar borrador" icon="save-outline" variant="secondary" onPress={() => void save(false)} loading={saving === 'draft'} disabled={!!saving} />
      <Button title="Guardar y emitir" icon="paper-plane-outline" onPress={() => void save(true)} loading={saving === 'issue'} disabled={!!saving} />
    </Screen>
  );
}
