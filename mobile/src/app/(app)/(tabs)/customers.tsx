import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Avatar, Badge, Button, EmptyState, Fab, FilterChips, ListItem, QueryList, SearchBar } from '@/components/ui';
import { useDebounced, useList } from '@/lib/queries';
import type { Customer } from '@/lib/types';
import { spacing } from '@/theme';

type Status = 'active' | 'inactive' | 'all';

export default function CustomersScreen() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Status>('active');
  const q = useDebounced(search);
  const query = useList<Customer>(['customers'], '/customers', { q, status });

  return (
    <View style={{ flex: 1 }}>
      <QueryList
        query={query}
        header={
          <View style={{ padding: spacing.lg, gap: spacing.sm }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Nombre, teléfono o correo" />
            <FilterChips<Status>
              value={status}
              onChange={setStatus}
              options={[
                { value: 'active', label: 'Activos' },
                { value: 'inactive', label: 'Desactivados' },
                { value: 'all', label: 'Todos' },
              ]}
            />
          </View>
        }
        renderItem={(c) => (
          <ListItem
            leading={<Avatar name={c.name} />}
            title={c.name}
            subtitle={[c.phone, c.email, c.city].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
            badge={c.isActive ? undefined : <Badge label="Desactivado" />}
            onPress={() => router.push(`/customers/${c.id}`)}
          />
        )}
        empty={
          q ? (
            <EmptyState icon="search" title="Sin resultados" hint={`No hay clientes que coincidan con "${q}".`} />
          ) : (
            <EmptyState
              icon="people-outline"
              title="Aún no hay clientes"
              hint="Registra a tu primer cliente para poder cotizarle."
              action={<Button title="Registrar cliente" icon="person-add-outline" onPress={() => router.push('/customers/new')} />}
            />
          )
        }
      />
      <Fab label="Cliente" onPress={() => router.push('/customers/new')} />
    </View>
  );
}
