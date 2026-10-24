import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, EmptyState, Fab, FilterChips, IconBadge, ListItem, QueryList, SearchBar, Text } from '@/components/ui';
import { date, money } from '@/lib/format';
import { QUOTE_STATUS } from '@/lib/labels';
import { useDebounced, useList } from '@/lib/queries';
import type { QuoteSummary } from '@/lib/types';
import { spacing } from '@/theme';

type Filter = '' | 'DRAFT' | 'SENT' | 'ACCEPTED' | 'EXPIRED' | 'REJECTED' | 'CANCELLED';

export default function QuotesScreen() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Filter>('');
  const q = useDebounced(search);
  const query = useList<QuoteSummary>(['quotes'], '/quotes', { q, status: status || undefined });

  return (
    <View style={{ flex: 1 }}>
      <QueryList
        query={query}
        header={
          <View style={{ padding: spacing.lg, gap: spacing.sm }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Folio o cliente" />
            <FilterChips<Filter>
              value={status}
              onChange={setStatus}
              options={[
                { value: '', label: 'Todas' },
                { value: 'DRAFT', label: 'Borradores' },
                { value: 'SENT', label: 'Enviadas' },
                { value: 'ACCEPTED', label: 'Aceptadas' },
                { value: 'EXPIRED', label: 'Vencidas' },
                { value: 'REJECTED', label: 'Rechazadas' },
                { value: 'CANCELLED', label: 'Canceladas' },
              ]}
            />
          </View>
        }
        renderItem={(item) => {
          const s = QUOTE_STATUS[item.status];
          return (
            <ListItem
              leading={<IconBadge icon="document-text-outline" />}
              title={item.customer.name}
              subtitle={`${item.folio} · ${date(item.createdAt)}${item.sale ? ` · Venta ${item.sale.folio}` : ''}`}
              badge={<Badge label={s.label} tone={s.tone} />}
              right={<Text variant="money">{money(item.total)}</Text>}
              onPress={() => router.push(`/quotes/${item.id}`)}
            />
          );
        }}
        empty={
          q || status ? (
            <EmptyState icon="search" title="Sin resultados" hint="Prueba con otro filtro o texto." />
          ) : (
            <EmptyState
              icon="document-text-outline"
              title="Aún no hay cotizaciones"
              hint="Crea una cotización eligiendo un cliente y agregando productos o servicios."
              action={<Button title="Nueva cotización" icon="add" onPress={() => router.push('/quotes/new')} />}
            />
          )
        }
      />
      <Fab label="Cotización" onPress={() => router.push('/quotes/new')} />
    </View>
  );
}
