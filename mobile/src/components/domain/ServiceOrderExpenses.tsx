import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Card, KeyValue, ListItem, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { dateOnly, money } from '@/lib/format';
import type { ExpensePage } from '@/lib/types';
import { spacing } from '@/theme';

/** Gastos ligados a una orden de servicio (material, gasolina, viáticos…). */
export function ServiceOrderExpenses({ serviceOrderId, canAdd }: { serviceOrderId: string; canAdd: boolean }) {
  const q = useQuery({
    queryKey: ['service-order-expenses', serviceOrderId],
    queryFn: () => api.get<ExpensePage>('/expenses', { serviceOrderId, status: 'VALID', pageSize: 50 }),
  });
  const items = q.data?.items ?? [];

  return (
    <>
      <SectionTitle
        action={
          canAdd ? (
            <Button compact variant="ghost" icon="add" title="Gasto" onPress={() => router.push({ pathname: '/expenses/new', params: { serviceOrderId } })} />
          ) : undefined
        }
      >
        Gastos de la orden
      </SectionTitle>
      <Card style={items.length ? { padding: 0, overflow: 'hidden' } : undefined}>
        {q.isLoading && <Text variant="muted">Cargando…</Text>}
        {q.data && items.length === 0 && <Text variant="muted">Sin gastos registrados para esta orden.</Text>}
        {items.map((e) => (
          <ListItem
            key={e.id}
            title={e.description}
            subtitle={`${dateOnly(e.expenseDate)} · ${e.category.name}`}
            right={<Text variant="money">{money(e.amount)}</Text>}
            onPress={() => router.push(`/expenses/${e.id}`)}
          />
        ))}
        {items.length > 0 && q.data && (
          <View style={{ padding: spacing.lg }}>
            <KeyValue label="Total de gastos" value={money(q.data.totalAmount)} strong />
          </View>
        )}
      </Card>
    </>
  );
}
