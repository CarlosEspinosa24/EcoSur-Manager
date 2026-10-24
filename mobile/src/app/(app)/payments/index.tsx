import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, EmptyState, FilterChips, IconBadge, ListItem, QueryList, SearchBar, Text } from '@/components/ui';
import { dateTime, money } from '@/lib/format';
import { useDebounced, useList } from '@/lib/queries';
import type { Payment } from '@/lib/types';
import { spacing } from '@/theme';

type Filter = 'VALID' | 'CANCELLED' | '';

export default function PaymentsScreen() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Filter>('VALID');
  const q = useDebounced(search);
  const query = useList<Payment>(['payments'], '/payments', { q, status: status || undefined });

  return (
    <QueryList
      query={query}
      header={
        <View style={{ padding: spacing.lg, gap: spacing.sm }}>
          <SearchBar value={search} onChangeText={setSearch} placeholder="Folio, referencia o cliente" />
          <FilterChips<Filter>
            value={status}
            onChange={setStatus}
            options={[
              { value: 'VALID', label: 'Válidos' },
              { value: 'CANCELLED', label: 'Cancelados' },
              { value: '', label: 'Todos' },
            ]}
          />
        </View>
      }
      renderItem={(p) => (
        <ListItem
          leading={<IconBadge icon="cash-outline" tone={p.status === 'CANCELLED' ? 'neutral' : 'brand'} />}
          title={p.customer?.name ?? p.folio}
          subtitle={`${p.folio} · ${dateTime(p.paidAt)} · ${p.methodName} · venta ${p.sale?.folio ?? ''}`}
          badge={p.status === 'CANCELLED' ? <Badge label="Cancelado" tone="danger" /> : undefined}
          right={<Text variant="money">{money(p.amount)}</Text>}
          onPress={() => router.push(`/payments/${p.id}`)}
        />
      )}
      empty={<EmptyState icon="cash-outline" title="No hay pagos en esta vista" hint="Registra pagos desde el detalle de una venta." />}
    />
  );
}
