import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, EmptyState, Fab, FilterChips, IconBadge, ListItem, QueryList, SearchBar, Text } from '@/components/ui';
import { money } from '@/lib/format';
import { ITEM_STATUS, ITEM_TYPE } from '@/lib/labels';
import { useDebounced, useList } from '@/lib/queries';
import type { CatalogItem } from '@/lib/types';
import { spacing } from '@/theme';

type TypeFilter = '' | 'PRODUCT' | 'SERVICE';
type StatusFilter = 'ACTIVE' | 'UNAVAILABLE' | 'DISCONTINUED' | 'all';

export default function CatalogScreen() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState<TypeFilter>('');
  const [status, setStatus] = useState<StatusFilter>('ACTIVE');
  const q = useDebounced(search);
  const query = useList<CatalogItem>(['catalog'], '/catalog/items', { q, type: type || undefined, status });

  return (
    <View style={{ flex: 1 }}>
      <QueryList
        query={query}
        header={
          <View style={{ padding: spacing.lg, gap: spacing.sm }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Nombre, marca, modelo o clave" />
            <FilterChips<TypeFilter>
              value={type}
              onChange={setType}
              options={[
                { value: '', label: 'Todo' },
                { value: 'PRODUCT', label: 'Productos' },
                { value: 'SERVICE', label: 'Servicios' },
              ]}
            />
            <FilterChips<StatusFilter>
              value={status}
              onChange={setStatus}
              options={[
                { value: 'ACTIVE', label: 'Disponibles' },
                { value: 'UNAVAILABLE', label: 'No disponibles' },
                { value: 'DISCONTINUED', label: 'Descontinuados' },
                { value: 'all', label: 'Todos' },
              ]}
            />
          </View>
        }
        renderItem={(i) => (
          <ListItem
            leading={<IconBadge icon={i.type === 'SERVICE' ? 'construct-outline' : 'cube-outline'} />}
            title={i.name}
            subtitle={[ITEM_TYPE[i.type], i.category?.name, i.brand, i.model].filter(Boolean).join(' · ')}
            badge={i.status !== 'ACTIVE' ? <Badge label={ITEM_STATUS[i.status].label} tone={ITEM_STATUS[i.status].tone} /> : undefined}
            right={<Text variant="money">{money(i.salePrice)}</Text>}
            onPress={() => router.push(`/catalog/${i.id}`)}
          />
        )}
        empty={
          <EmptyState
            icon="pricetags-outline"
            title="No hay artículos en esta vista"
            hint="Agrega equipos, materiales y servicios con su precio de venta."
            action={<Button title="Agregar artículo" icon="add" onPress={() => router.push('/catalog/new')} />}
          />
        }
      />
      <Fab label="Artículo" onPress={() => router.push('/catalog/new')} />
    </View>
  );
}
