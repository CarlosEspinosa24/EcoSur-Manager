import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Card, EmptyState, Fab, FilterChips, IconBadge, ListItem, QueryList, Row, SearchBar, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { addDays, dateOnly, money, monthStart, todayString } from '@/lib/format';
import { useDebounced } from '@/lib/queries';
import type { ExpensePage } from '@/lib/types';
import { spacing } from '@/theme';

type Period = 'month' | 'lastMonth' | 'all';
type Status = 'VALID' | 'CANCELLED';

/** Rango del mes anterior: del día 1 al último día. */
function lastMonthRange() {
  const end = addDays(monthStart(), -1);
  return { from: `${end.slice(0, 8)}01`, to: end };
}

const PERIOD_LABEL: Record<Period, string> = { month: 'este mes', lastMonth: 'el mes pasado', all: 'todo el historial' };

export default function ExpensesScreen() {
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState<Period>('month');
  const [status, setStatus] = useState<Status>('VALID');
  const q = useDebounced(search);
  const range = period === 'month' ? { from: monthStart(), to: todayString() } : period === 'lastMonth' ? lastMonthRange() : {};
  const params = { q: q || undefined, status, pageSize: 50, ...range };
  const query = useQuery({ queryKey: ['expenses', params], queryFn: () => api.get<ExpensePage>('/expenses', params) });

  return (
    <View style={{ flex: 1 }}>
      <QueryList
        query={{ ...query, data: query.data?.items }}
        header={
          <View style={{ padding: spacing.lg, gap: spacing.sm }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Descripción, proveedor, folio o categoría" />
            <FilterChips<Period>
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'month', label: 'Este mes' },
                { value: 'lastMonth', label: 'Mes pasado' },
                { value: 'all', label: 'Todo' },
              ]}
            />
            <FilterChips<Status>
              value={status}
              onChange={setStatus}
              options={[
                { value: 'VALID', label: 'Válidos' },
                { value: 'CANCELLED', label: 'Cancelados' },
              ]}
            />
            {query.data && (
              <Card>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="small">
                    {status === 'VALID' ? 'Gastado' : 'Cancelado'} en {PERIOD_LABEL[period]}
                    {q ? ' (con la búsqueda)' : ''}
                  </Text>
                  <Text variant="money">{money(query.data.totalAmount)}</Text>
                </Row>
                <Text variant="small">
                  {query.data.total} gasto(s){query.data.total > query.data.items.length ? ` · se muestran los ${query.data.items.length} más recientes` : ''}
                </Text>
              </Card>
            )}
          </View>
        }
        renderItem={(e) => (
          <ListItem
            leading={<IconBadge icon={e.category.isMerchandise ? 'cube-outline' : 'wallet-outline'} tone={e.status === 'CANCELLED' ? 'neutral' : 'warning'} />}
            title={e.description}
            subtitle={`${dateOnly(e.expenseDate)} · ${e.category.name}${e.supplier ? ` · ${e.supplier}` : ''}`}
            badge={e.status === 'CANCELLED' ? <Badge label="Cancelado" tone="danger" /> : undefined}
            right={<Text variant="money">{money(e.amount)}</Text>}
            onPress={() => router.push(`/expenses/${e.id}`)}
          />
        )}
        empty={
          <EmptyState
            icon="wallet-outline"
            title="No hay gastos en esta vista"
            hint="Registra gasolina, material, sueldos y demás salidas de dinero para conocer la utilidad real."
          />
        }
      />
      <Fab label="Gasto" onPress={() => router.push('/expenses/new')} />
    </View>
  );
}
