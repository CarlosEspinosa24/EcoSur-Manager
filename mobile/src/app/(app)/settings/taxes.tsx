import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Banner, Button, Card, Row, Screen, SectionTitle, SwitchRow, Text, TextField } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api } from '@/lib/api';
import { useAction } from '@/lib/queries';
import type { TaxRate } from '@/lib/types';
import { spacing } from '@/theme';

const pctToRate = (pct: string) => {
  const n = Number(pct.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? (n / 100).toFixed(4) : null;
};

export default function TaxesScreen() {
  const q = useQuery({ queryKey: ['tax-rates', 'all'], queryFn: () => api.get<TaxRate[]>('/settings/tax-rates', { includeInactive: true }) });
  const [name, setName] = useState('');
  const [pct, setPct] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const invalidate = [['tax-rates']];

  const create = useAction((body: object) => api.post('/settings/tax-rates', body), {
    success: 'Impuesto agregado',
    invalidate,
    onSuccess: () => { setName(''); setPct(''); setIsDefault(false); },
  });
  const update = useAction((v: { id: string; body: object }) => api.patch(`/settings/tax-rates/${v.id}`, v.body), { invalidate });

  const add = () => {
    const rate = pctToRate(pct);
    if (!name.trim()) return showError('Escribe el nombre del impuesto.');
    if (rate === null) return showError('Porcentaje inválido (0 a 100).');
    create.mutate({ name: name.trim(), rate, isDefault });
  };

  return (
    <Screen>
      <Banner text="Configura solo los impuestos que el negocio aplica. El predeterminado se usa automáticamente en nuevos conceptos (se puede cambiar en cada uno)." />
      {q.data?.length === 0 && <Text variant="muted">Aún no hay impuestos configurados: las cotizaciones se calcularán sin impuestos.</Text>}
      {q.data?.map((t) => (
        <Card key={t.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="subtitle">{t.name} · {Number((Number(t.rate) * 100).toFixed(2))} %</Text>
            <Row gap={4}>
              {t.isDefault && <Badge label="Predeterminado" tone="success" />}
              {!t.isActive && <Badge label="Inactivo" />}
            </Row>
          </Row>
          <Row style={{ flexWrap: 'wrap' }}>
            {t.isActive && !t.isDefault && <Button compact variant="secondary" title="Hacer predeterminado" onPress={() => update.mutate({ id: t.id, body: { isDefault: true } })} />}
            {t.isDefault && <Button compact variant="secondary" title="Quitar predeterminado" onPress={() => update.mutate({ id: t.id, body: { isDefault: false } })} />}
            <Button compact variant={t.isActive ? 'danger' : 'secondary'} title={t.isActive ? 'Desactivar' : 'Activar'} onPress={() => update.mutate({ id: t.id, body: { isActive: !t.isActive, ...(t.isActive ? { isDefault: false } : {}) } })} />
          </Row>
        </Card>
      ))}
      <SectionTitle>Agregar impuesto</SectionTitle>
      <Card>
        <TextField label="Nombre" value={name} onChangeText={setName} placeholder="Ej. IVA" />
        <View style={{ gap: spacing.xs }}>
          <TextField label="Porcentaje" value={pct} onChangeText={setPct} keyboardType="decimal-pad" placeholder="Ej. 16" />
        </View>
        <SwitchRow label="Usar como predeterminado" value={isDefault} onChange={setIsDefault} />
        <Button title="Agregar" icon="add" onPress={add} loading={create.isPending} />
      </Card>
      <Text variant="small">Cambiar o desactivar un impuesto no modifica los documentos ya emitidos.</Text>
    </Screen>
  );
}
