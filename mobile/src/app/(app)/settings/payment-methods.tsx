import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Card, Row, Screen, SectionTitle, Text, TextField } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api } from '@/lib/api';
import { useAction } from '@/lib/queries';
import type { PaymentMethod } from '@/lib/types';

export default function PaymentMethodsScreen() {
  const q = useQuery({ queryKey: ['payment-methods', 'all'], queryFn: () => api.get<PaymentMethod[]>('/settings/payment-methods', { includeInactive: true }) });
  const [name, setName] = useState('');
  const invalidate = [['payment-methods']];
  const create = useAction((n: string) => api.post('/settings/payment-methods', { name: n, sortOrder: (q.data?.length ?? 0) }), { success: 'Método de pago agregado', invalidate, onSuccess: () => setName('') });
  const toggle = useAction((m: PaymentMethod) => api.patch(`/settings/payment-methods/${m.id}`, { isActive: !m.isActive }), { invalidate });

  return (
    <Screen>
      {q.data?.map((m) => (
        <Card key={m.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="subtitle">{m.name}</Text>
            {!m.isActive && <Badge label="Inactivo" />}
          </Row>
          <Button compact variant={m.isActive ? 'danger' : 'secondary'} title={m.isActive ? 'Desactivar' : 'Activar'} onPress={() => toggle.mutate(m)} style={{ alignSelf: 'flex-start' }} />
        </Card>
      ))}
      <SectionTitle>Agregar método</SectionTitle>
      <Card>
        <TextField label="Nombre" value={name} onChangeText={setName} placeholder="Ej. Depósito bancario" />
        <Button title="Agregar" icon="add" loading={create.isPending} onPress={() => (name.trim() ? create.mutate(name.trim()) : showError('Escribe el nombre.'))} />
      </Card>
      <Text variant="small">Los métodos desactivados ya no aparecen al registrar pagos, pero se conservan en los pagos anteriores.</Text>
    </Screen>
  );
}
