import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, EmptyState, Fab, FilterChips, IconBadge, ListItem, QueryList, SearchBar } from '@/components/ui';
import { dateTime } from '@/lib/format';
import { SERVICE_STATUS, SERVICE_TYPE, SERVICE_TYPE_ICON } from '@/lib/labels';
import { useDebounced, useList } from '@/lib/queries';
import type { ServiceOrderSummary } from '@/lib/types';
import { spacing } from '@/theme';

type Filter = 'open' | 'PENDING' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | '';

export default function ServicesScreen() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Filter>('open');
  const q = useDebounced(search);
  const query = useList<ServiceOrderSummary>(['service-orders'], '/service-orders', {
    q,
    status: status || undefined,
  });

  return (
    <View style={{ flex: 1 }}>
      <QueryList
        query={query}
        header={
          <View style={{ padding: spacing.lg, gap: spacing.sm }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Folio, cliente o descripción" />
            <FilterChips<Filter>
              value={status}
              onChange={setStatus}
              options={[
                { value: 'open', label: 'Por atender' },
                { value: 'SCHEDULED', label: 'Programados' },
                { value: 'PENDING', label: 'Sin fecha' },
                { value: 'IN_PROGRESS', label: 'En proceso' },
                { value: 'COMPLETED', label: 'Completados' },
                { value: 'CANCELLED', label: 'Cancelados' },
                { value: '', label: 'Todos' },
              ]}
            />
          </View>
        }
        renderItem={(o) => {
          const s = SERVICE_STATUS[o.status];
          return (
            <ListItem
              leading={<IconBadge icon={SERVICE_TYPE_ICON[o.type as keyof typeof SERVICE_TYPE_ICON] ?? 'construct-outline'} />}
              title={o.customer.name}
              subtitle={`${SERVICE_TYPE[o.type]} · ${o.folio} · ${o.scheduledAt ? dateTime(o.scheduledAt) : 'Sin fecha programada'}${o.assignedTo ? ` · ${o.assignedTo}` : ''}`}
              badge={<Badge label={s.label} tone={s.tone} />}
              onPress={() => router.push(`/service-orders/${o.id}`)}
            />
          );
        }}
        empty={
          <EmptyState
            icon="construct-outline"
            title="No hay órdenes en esta vista"
            hint="Registra instalaciones, mantenimientos o reparaciones para darles seguimiento."
            action={<Button title="Nueva orden" icon="add" onPress={() => router.push('/service-orders/new')} />}
          />
        }
      />
      <Fab label="Orden" onPress={() => router.push('/service-orders/new')} />
    </View>
  );
}
