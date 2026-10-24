import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, EmptyState, Fab, FilterChips, IconBadge, ListItem, QueryList, SearchBar, Text } from '@/components/ui';
import { date, money } from '@/lib/format';
import { PAYMENT_STATUS } from '@/lib/labels';
import { useDebounced, useList } from '@/lib/queries';
import type { SaleSummary } from '@/lib/types';
import { spacing } from '@/theme';

type Filter = '' | 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED';

export default function SalesScreen() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('');
  const q = useDebounced(search);
  const params =
    filter === 'CANCELLED'
      ? { q, status: 'CANCELLED' }
      : { q, status: filter ? 'ACTIVE' : undefined, paymentStatus: filter || undefined };
  const query = useList<SaleSummary>(['sales'], '/sales', params);

  return (
    <View style={{ flex: 1 }}>
      <QueryList
        query={query}
        header={
          <View style={{ padding: spacing.lg, gap: spacing.sm }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Folio o cliente" />
            <FilterChips<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { value: '', label: 'Todas' },
                { value: 'PENDING', label: 'Sin pagos' },
                { value: 'PARTIAL', label: 'Con saldo' },
                { value: 'PAID', label: 'Pagadas' },
                { value: 'CANCELLED', label: 'Canceladas' },
              ]}
            />
          </View>
        }
        renderItem={(s) => {
          const ps = PAYMENT_STATUS[s.paymentStatus];
          return (
            <ListItem
              leading={<IconBadge icon="cart-outline" />}
              title={s.customer.name}
              subtitle={`${s.folio} · ${date(s.saleDate)}${Number(s.balance) > 0 && s.status === 'ACTIVE' ? ` · saldo ${money(s.balance)}` : ''}`}
              badge={s.status === 'CANCELLED' ? <Badge label="Cancelada" tone="danger" /> : <Badge label={ps.label} tone={ps.tone} />}
              right={<Text variant="money">{money(s.total)}</Text>}
              onPress={() => router.push(`/sales/${s.id}`)}
            />
          );
        }}
        empty={<EmptyState icon="cart-outline" title="No hay ventas en esta vista" hint="Las ventas se crean al convertir una cotización aceptada o como venta directa." />}
      />
      <Fab label="Venta directa" onPress={() => router.push('/sales/new')} />
    </View>
  );
}
