import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Card, Row, Screen, SectionTitle, SwitchRow, Text, TextField } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api } from '@/lib/api';
import { useAction } from '@/lib/queries';
import type { ExpenseCategory } from '@/lib/types';

const MERCHANDISE_HINT = 'No se resta en la utilidad: el costo se cuenta al vender (costo del catálogo).';

export default function ExpenseCategoriesScreen() {
  const q = useQuery({
    queryKey: ['expense-categories', 'all'],
    queryFn: () => api.get<ExpenseCategory[]>('/settings/expense-categories', { includeInactive: true }),
  });
  const [name, setName] = useState('');
  const [merchandise, setMerchandise] = useState(false);
  const invalidate = [['expense-categories'], ['reports']];
  const create = useAction(
    (v: { name: string; isMerchandise: boolean }) => api.post('/settings/expense-categories', { ...v, sortOrder: q.data?.length ?? 0 }),
    {
      success: 'Categoría agregada',
      invalidate,
      onSuccess: () => {
        setName('');
        setMerchandise(false);
      },
    },
  );
  const update = useAction(
    ({ id, ...data }: { id: string; isActive?: boolean; isMerchandise?: boolean }) => api.patch(`/settings/expense-categories/${id}`, data),
    { invalidate },
  );

  return (
    <Screen>
      <Text variant="small">
        Agrupa tus gastos para ver en qué se va el dinero. Las categorías desactivadas ya no aparecen al registrar, pero se conservan en los gastos anteriores.
      </Text>
      {q.data?.map((c) => (
        <Card key={c.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="subtitle" style={{ flex: 1 }}>
              {c.name}
            </Text>
            {!c.isActive && <Badge label="Inactiva" />}
          </Row>
          <SwitchRow
            label="Compra de mercancía para revender"
            hint={c.isMerchandise ? MERCHANDISE_HINT : undefined}
            value={c.isMerchandise}
            onChange={(v) => update.mutate({ id: c.id, isMerchandise: v })}
          />
          <Button
            compact
            variant={c.isActive ? 'danger' : 'secondary'}
            title={c.isActive ? 'Desactivar' : 'Activar'}
            onPress={() => update.mutate({ id: c.id, isActive: !c.isActive })}
            style={{ alignSelf: 'flex-start' }}
          />
        </Card>
      ))}
      <SectionTitle>Agregar categoría</SectionTitle>
      <Card>
        <TextField label="Nombre" value={name} onChangeText={setName} placeholder="Ej. Papelería, seguros…" />
        <SwitchRow label="Compra de mercancía para revender" hint={MERCHANDISE_HINT} value={merchandise} onChange={setMerchandise} />
        <Button
          title="Agregar"
          icon="add"
          loading={create.isPending}
          onPress={() => (name.trim() ? create.mutate({ name: name.trim(), isMerchandise: merchandise }) : showError('Escribe el nombre.'))}
        />
      </Card>
    </Screen>
  );
}
