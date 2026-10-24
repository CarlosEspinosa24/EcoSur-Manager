import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, EmptyState, Fab, FilterChips, IconBadge, ListItem, QueryList, SearchBar } from '@/components/ui';
import { dateOnly } from '@/lib/format';
import { WARRANTY_STATUS, WARRANTY_TYPE } from '@/lib/labels';
import { useDebounced, useList } from '@/lib/queries';
import type { Warranty } from '@/lib/types';
import { spacing } from '@/theme';

type State = 'all' | 'active' | 'expiring' | 'expired' | 'void';

export default function WarrantiesScreen() {
  const [search, setSearch] = useState('');
  const [state, setState] = useState<State>('active');
  const q = useDebounced(search);
  const query = useList<Warranty>(['warranties'], '/warranties', { q, state });

  return (
    <View style={{ flex: 1 }}>
      <QueryList
        query={query}
        header={
          <View style={{ padding: spacing.lg, gap: spacing.sm }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Folio, producto, serie o cliente" />
            <FilterChips<State>
              value={state}
              onChange={setState}
              options={[
                { value: 'active', label: 'Vigentes' },
                { value: 'expiring', label: 'Por vencer' },
                { value: 'expired', label: 'Vencidas' },
                { value: 'void', label: 'Anuladas' },
                { value: 'all', label: 'Todas' },
              ]}
            />
          </View>
        }
        renderItem={(w) => {
          const st = WARRANTY_STATUS[w.effectiveStatus];
          return (
            <ListItem
              leading={<IconBadge icon="shield-checkmark-outline" tone={st.tone === 'danger' ? 'danger' : st.tone === 'warning' ? 'warning' : 'brand'} />}
              title={w.itemDescription}
              subtitle={`${w.customer.name} · ${WARRANTY_TYPE[w.type]} · vence ${w.endDate ? dateOnly(w.endDate) : 'no especificado'}`}
              badge={<Badge label={st.label} tone={st.tone} />}
              onPress={() => router.push(`/warranties/${w.id}`)}
            />
          );
        }}
        empty={
          <EmptyState
            icon="shield-checkmark-outline"
            title="No hay garantías en esta vista"
            hint="Registra garantías del fabricante o de instalación desde una venta, una orden o aquí."
            action={<Button title="Nueva garantía" icon="add" onPress={() => router.push('/warranties/new')} />}
          />
        }
      />
      <Fab label="Garantía" onPress={() => router.push('/warranties/new')} />
    </View>
  );
}
