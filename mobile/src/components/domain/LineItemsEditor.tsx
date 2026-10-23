import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Banner,
  Button,
  Card,
  IconButton,
  KeyValue,
  Row,
  Segmented,
  SelectField,
  Text,
  TextField,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { money, qty } from '@/lib/format';
import { useDebounced } from '@/lib/queries';
import type { CatalogItem, LineItem, TaxRate, Totals } from '@/lib/types';
import { colors, spacing } from '@/theme';
import { CatalogPickerModal } from './pickers';

/**
 * Renglón editable en la app. `taxRateId`: undefined = impuesto predeterminado,
 * null = sin impuesto, uuid = impuesto configurado específico.
 */
export interface DraftLine {
  key: string;
  catalogItemId: string | null;
  itemType: 'PRODUCT' | 'SERVICE';
  description: string;
  unit: string;
  quantity: string;
  unitPrice: string;
  catalogPrice: string | null;
  discountType: 'NONE' | 'PERCENT' | 'AMOUNT';
  discountValue: string;
  taxRateId: string | null | undefined;
}

let seq = 0;
const nextKey = () => `l${Date.now()}${seq++}`;

export const lineFromCatalog = (i: CatalogItem): DraftLine => ({
  key: nextKey(),
  catalogItemId: i.id,
  itemType: i.type,
  description: i.name,
  unit: i.unit,
  quantity: '1',
  unitPrice: Number(i.salePrice).toFixed(2),
  catalogPrice: Number(i.salePrice).toFixed(2),
  discountType: 'NONE',
  discountValue: '',
  taxRateId: undefined,
});

/** Convierte renglones guardados (cotización existente/duplicada) a renglones editables. */
export const lineFromStored = (l: LineItem, taxes: TaxRate[]): DraftLine => ({
  key: nextKey(),
  catalogItemId: l.catalogItemId,
  itemType: l.itemType,
  description: l.description,
  unit: l.unit,
  quantity: qty(l.quantity),
  unitPrice: Number(l.unitPrice).toFixed(2),
  catalogPrice: l.catalogUnitPrice,
  discountType: l.discountType,
  discountValue: l.discountType === 'NONE' ? '' : String(Number(l.discountValue)),
  // Se conserva el mismo impuesto si sigue configurado; si no, sin impuesto.
  taxRateId: Number(l.taxRate) > 0 ? (taxes.find((t) => t.name === l.taxName && t.rate === l.taxRate)?.id ?? null) : null,
});

/** Cuerpo que espera la API. */
export const lineToPayload = (l: DraftLine) => ({
  ...(l.catalogItemId ? { catalogItemId: l.catalogItemId } : {}),
  itemType: l.itemType,
  description: l.description.trim(),
  unit: l.unit.trim() || undefined,
  quantity: l.quantity.trim(),
  unitPrice: l.unitPrice.trim(),
  discountType: l.discountType,
  ...(l.discountType !== 'NONE' ? { discountValue: l.discountValue.trim() || '0' } : {}),
  ...(l.taxRateId !== undefined ? { taxRateId: l.taxRateId } : {}),
});

interface Preview {
  lines: (LineItem & { position: number })[];
  totals: Totals;
}

export function LineItemsEditor({ lines, onChange }: { lines: DraftLine[]; onChange: (l: DraftLine[]) => void }) {
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState<DraftLine | null>(null);
  const taxes = useQuery({ queryKey: ['tax-rates'], queryFn: () => api.get<TaxRate[]>('/settings/tax-rates') });

  // Vista previa calculada por el servidor (misma regla que al guardar).
  const payload = useDebounced(JSON.stringify(lines.map(lineToPayload)), 400);
  const preview = useQuery({
    queryKey: ['quote-preview', payload],
    queryFn: () => api.post<Preview>('/quotes/preview', { items: JSON.parse(payload) as unknown[] }),
    enabled: lines.length > 0,
    retry: false,
  });

  const save = (line: DraftLine) => {
    const exists = lines.some((l) => l.key === line.key);
    onChange(exists ? lines.map((l) => (l.key === line.key ? line : l)) : [...lines, line]);
    setEditing(null);
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {lines.length === 0 && <Banner text="Agrega productos o servicios del catálogo, o un concepto personalizado." />}
      {lines.map((l, i) => {
        const p = preview.data?.lines[i];
        return (
          <Card key={l.key} onPress={() => setEditing(l)} style={{ padding: spacing.md }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '600' }}>{l.description || 'Concepto sin descripción'}</Text>
                <Text variant="muted">
                  {l.quantity} {l.unit} × {money(l.unitPrice)}
                  {l.discountType === 'PERCENT' && l.discountValue ? ` · −${l.discountValue} %` : ''}
                  {l.discountType === 'AMOUNT' && l.discountValue ? ` · −${money(l.discountValue)}` : ''}
                </Text>
                {l.catalogPrice && Number(l.catalogPrice) !== Number(l.unitPrice) && (
                  <Text variant="small">Precio especial (catálogo: {money(l.catalogPrice)})</Text>
                )}
                {p && Number(p.taxRate) > 0 && <Text variant="small">{p.taxName} incluido en el total</Text>}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="money">{p ? money(p.total) : '…'}</Text>
                <IconButton icon="trash-outline" label="Quitar concepto" color={colors.danger} onPress={() => onChange(lines.filter((x) => x.key !== l.key))} />
              </View>
            </Row>
          </Card>
        );
      })}

      <Button title="Agregar concepto" icon="add-circle-outline" variant="secondary" onPress={() => setPicker(true)} />

      {lines.length > 0 && (
        <Card>
          {preview.isError ? (
            <Banner tone="danger" text={errorMessage(preview.error)} />
          ) : preview.data ? (
            <>
              <KeyValue label="Subtotal" value={money(preview.data.totals.subtotal)} />
              {Number(preview.data.totals.discountTotal) > 0 && <KeyValue label="Descuentos" value={`−${money(preview.data.totals.discountTotal)}`} />}
              {Number(preview.data.totals.taxTotal) > 0 && <KeyValue label="Impuestos" value={money(preview.data.totals.taxTotal)} />}
              <KeyValue label="Total" value={money(preview.data.totals.total)} strong />
            </>
          ) : (
            <Text variant="muted">Calculando totales…</Text>
          )}
        </Card>
      )}

      <CatalogPickerModal
        visible={picker}
        onClose={() => setPicker(false)}
        onSelect={(item) => {
          setPicker(false);
          setEditing(lineFromCatalog(item));
        }}
        onCustom={() => {
          setPicker(false);
          setEditing({
            key: nextKey(),
            catalogItemId: null,
            itemType: 'SERVICE',
            description: '',
            unit: 'servicio',
            quantity: '1',
            unitPrice: '',
            catalogPrice: null,
            discountType: 'NONE',
            discountValue: '',
            taxRateId: undefined,
          });
        }}
      />
      {editing && (
        <LineDialog line={editing} taxes={taxes.data ?? []} onCancel={() => setEditing(null)} onSave={save} />
      )}
    </View>
  );
}

const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;
const QTY_RE = /^\d{1,9}(\.\d{1,3})?$/;

function LineDialog({ line, taxes, onCancel, onSave }: { line: DraftLine; taxes: TaxRate[]; onCancel: () => void; onSave: (l: DraftLine) => void }) {
  const [l, setL] = useState(line);
  const set = (patch: Partial<DraftLine>) => setL((prev) => ({ ...prev, ...patch }));

  const errors = {
    description: l.description.trim() ? undefined : 'Escribe la descripción',
    quantity: QTY_RE.test(l.quantity.trim()) && Number(l.quantity) > 0 ? undefined : 'Cantidad inválida',
    unitPrice: MONEY_RE.test(l.unitPrice.trim()) ? undefined : 'Precio inválido (máx. 2 decimales)',
    discountValue:
      l.discountType === 'NONE' || /^\d{1,10}(\.\d{1,4})?$/.test(l.discountValue.trim())
        ? l.discountType === 'PERCENT' && Number(l.discountValue) > 100
          ? 'Máximo 100 %'
          : undefined
        : 'Valor inválido',
  };
  const valid = !Object.values(errors).some(Boolean);
  const defaultTax = taxes.find((t) => t.isDefault);

  const taxOptions = [
    { value: '__default', label: defaultTax ? `Predeterminado (${defaultTax.name} ${pct(defaultTax.rate)})` : 'Predeterminado (ninguno configurado)' },
    { value: '__none', label: 'Sin impuesto' },
    ...taxes.map((t) => ({ value: t.id, label: `${t.name} ${pct(t.rate)}` })),
  ];
  const taxValue = l.taxRateId === undefined ? '__default' : l.taxRateId === null ? '__none' : l.taxRateId;

  return (
    <Modal visible animationType="slide" onRequestClose={onCancel}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <Row style={{ padding: spacing.md, justifyContent: 'space-between' }}>
          <Text variant="subtitle">{l.catalogItemId ? 'Concepto del catálogo' : 'Concepto personalizado'}</Text>
          <IconButton icon="close" label="Cerrar" onPress={onCancel} />
        </Row>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} keyboardShouldPersistTaps="handled">
          {!l.catalogItemId && (
            <Segmented
              label="Tipo"
              value={l.itemType}
              onChange={(v) => set({ itemType: v })}
              options={[
                { value: 'PRODUCT', label: 'Producto' },
                { value: 'SERVICE', label: 'Servicio' },
              ]}
            />
          )}
          <TextField label="Descripción" value={l.description} onChangeText={(v) => set({ description: v })} error={errors.description} multiline required />
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <TextField label="Cantidad" value={l.quantity} onChangeText={(v) => set({ quantity: v.replace(',', '.') })} keyboardType="decimal-pad" error={errors.quantity} required />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Unidad" value={l.unit} onChangeText={(v) => set({ unit: v })} />
            </View>
          </Row>
          <TextField
            label="Precio unitario"
            value={l.unitPrice}
            onChangeText={(v) => set({ unitPrice: v.replace(',', '.') })}
            keyboardType="decimal-pad"
            error={errors.unitPrice}
            hint={l.catalogPrice ? `Precio de catálogo: ${money(l.catalogPrice)}. Cambiarlo aquí no modifica el catálogo.` : undefined}
            required
          />
          <Segmented
            label="Descuento"
            value={l.discountType}
            onChange={(v) => set({ discountType: v, discountValue: v === 'NONE' ? '' : l.discountValue })}
            options={[
              { value: 'NONE', label: 'Ninguno' },
              { value: 'PERCENT', label: '%' },
              { value: 'AMOUNT', label: '$ monto' },
            ]}
          />
          {l.discountType !== 'NONE' && (
            <TextField
              label={l.discountType === 'PERCENT' ? 'Porcentaje de descuento' : 'Monto de descuento'}
              value={l.discountValue}
              onChangeText={(v) => set({ discountValue: v.replace(',', '.') })}
              keyboardType="decimal-pad"
              error={errors.discountValue}
            />
          )}
          <SelectField
            label="Impuesto"
            value={taxValue}
            options={taxOptions}
            onChange={(v) => set({ taxRateId: v === '__default' ? undefined : v === '__none' ? null : v })}
          />
          <Row>
            <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} />
            <Text variant="small" style={{ flex: 1 }}>
              Los importes finales los calcula el servidor al guardar.
            </Text>
          </Row>
          <Button title="Guardar concepto" icon="checkmark" disabled={!valid} onPress={() => onSave({ ...l, quantity: l.quantity.trim(), unitPrice: l.unitPrice.trim() })} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const pct = (rate: string) => `${Number((Number(rate) * 100).toFixed(2))} %`;
