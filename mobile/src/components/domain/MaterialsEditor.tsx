import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, ChoiceChips, IconButton, KeyValue, Row, Text, TextField } from '@/components/ui';
import { api } from '@/lib/api';
import { money, qty } from '@/lib/format';
import { UNITS } from '@/lib/options';
import { useDebounced } from '@/lib/queries';
import type { CatalogItem, Material, Totals } from '@/lib/types';
import { colors, spacing } from '@/theme';
import { CatalogBrowser } from './LineItemsEditor';

const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;

/** Suma o resta a una cantidad (respeta decimales, mínimo 1). */
const stepQty = (current: string, delta: number) =>
  String(Math.max(1, Math.round((Number(current) + delta) * 1000) / 1000));

/** Materiales con precio → conceptos para calcular el importe con las reglas del servidor. */
export const materialsToLines = (materials: Material[]) =>
  materials
    .filter((m) => m.unitPrice !== null && m.unitPrice !== '')
    .map((m) => ({
      ...(m.catalogItemId ? { catalogItemId: m.catalogItemId } : {}),
      itemType: 'PRODUCT' as const,
      description: m.description,
      unit: m.unit,
      quantity: m.quantity,
      unitPrice: Number(m.unitPrice).toFixed(2),
    }));

/**
 * Materiales y servicios utilizados en una orden: se eligen del catálogo con su precio
 * (copiado al momento) y la cantidad se ajusta con botones. El importe es de referencia;
 * se cobra con "Cobrar materiales" desde la orden.
 */
export function MaterialsEditor({ materials, onChange }: { materials: Material[]; onChange: (m: Material[]) => void }) {
  const [custom, setCustom] = useState<Material | null>(null);

  const add = (item: CatalogItem) => {
    const existing = materials.find((m) => m.catalogItemId === item.id);
    if (existing) return onChange(materials.map((m) => (m === existing ? { ...m, quantity: stepQty(m.quantity, 1) } : m)));
    onChange([
      ...materials,
      { catalogItemId: item.id, description: item.name, quantity: '1', unit: item.unit, unitPrice: Number(item.salePrice).toFixed(2) },
    ]);
  };

  const payload = useDebounced(JSON.stringify(materialsToLines(materials)), 400);
  const preview = useQuery({
    queryKey: ['materials-preview', payload],
    queryFn: () => api.post<{ totals: Totals }>('/quotes/preview', { items: JSON.parse(payload) as unknown[] }),
    enabled: payload !== '[]',
    retry: false,
  });

  return (
    <View style={{ gap: spacing.sm }}>
      <CatalogBrowser
        title="AGREGAR MATERIALES O SERVICIOS UTILIZADOS"
        customLabel="Material que no está en el catálogo"
        onAdd={add}
        onCustom={() => setCustom({ catalogItemId: null, description: '', quantity: '1', unit: 'pieza', unitPrice: '' })}
      />

      {custom && <CustomMaterial value={custom} onCancel={() => setCustom(null)} onSave={(m) => { onChange([...materials, m]); setCustom(null); }} />}

      {materials.length > 0 && <Text variant="label" style={{ marginTop: spacing.sm }}>UTILIZADOS ({materials.length})</Text>}
      {materials.map((m, i) => {
        const hasPrice = m.unitPrice !== null && m.unitPrice !== '';
        const set = (patch: Partial<Material>) => onChange(materials.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
        return (
          <Card key={m.id ?? `${m.catalogItemId ?? 'c'}-${i}`} style={{ padding: spacing.md }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '600' }}>{m.description}</Text>
                <Text variant="muted">{hasPrice ? `${money(m.unitPrice)} por ${m.unit}` : `Sin precio · ${m.unit}`}</Text>
              </View>
              {hasPrice && <Text variant="money">{money(Number(m.unitPrice) * Number(m.quantity))}</Text>}
            </Row>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row gap={4}>
                <IconButton icon="remove-circle-outline" label="Quitar uno" color={Number(m.quantity) > 1 ? colors.brandDark : colors.border} onPress={() => set({ quantity: stepQty(m.quantity, -1) })} />
                <Text style={{ minWidth: 48, textAlign: 'center', fontWeight: '700' }}>{qty(m.quantity)}</Text>
                <IconButton icon="add-circle-outline" label="Agregar uno" onPress={() => set({ quantity: stepQty(m.quantity, 1) })} />
              </Row>
              <IconButton icon="trash-outline" label="Quitar material" color={colors.danger} onPress={() => onChange(materials.filter((_, idx) => idx !== i))} />
            </Row>
          </Card>
        );
      })}

      {preview.data && (
        <Card>
          <KeyValue label="Importe de materiales" value={money(preview.data.totals.total)} strong />
          {Number(preview.data.totals.taxTotal) > 0 && <Text variant="small">Incluye impuestos por {money(preview.data.totals.taxTotal)}.</Text>}
          {materials.some((m) => !m.unitPrice) && <Text variant="small">Los materiales sin precio no se suman.</Text>}
        </Card>
      )}
    </View>
  );
}

function CustomMaterial({ value, onCancel, onSave }: { value: Material; onCancel: () => void; onSave: (m: Material) => void }) {
  const [m, setM] = useState(value);
  const priceOk = !m.unitPrice || MONEY_RE.test(m.unitPrice);
  const qtyOk = /^\d{1,9}(\.\d{1,3})?$/.test(m.quantity) && Number(m.quantity) > 0;
  const valid = m.description.trim().length > 0 && priceOk && qtyOk;
  return (
    <Card>
      <Text variant="label">MATERIAL NUEVO</Text>
      <TextField label="Descripción" value={m.description} onChangeText={(description) => setM({ ...m, description })} required />
      <TextField label="Cantidad" value={m.quantity} keyboardType="decimal-pad" onChangeText={(v) => setM({ ...m, quantity: v.replace(',', '.') })} error={qtyOk ? undefined : 'Cantidad inválida'} />
      <ChoiceChips label="Unidad" options={UNITS} selected={[m.unit]} onToggle={(unit) => setM({ ...m, unit })} />
      <TextField
        label="Precio unitario (opcional)"
        value={m.unitPrice ?? ''}
        keyboardType="decimal-pad"
        onChangeText={(v) => setM({ ...m, unitPrice: v.replace(',', '.') })}
        error={priceOk ? undefined : 'Importe inválido (máx. 2 decimales)'}
      />
      <Row>
        <Button compact variant="ghost" title="Cancelar" onPress={onCancel} />
        <Button compact title="Agregar" icon="checkmark" disabled={!valid} onPress={() => onSave({ ...m, description: m.description.trim(), unitPrice: m.unitPrice ? m.unitPrice : null })} />
      </Row>
    </Card>
  );
}
