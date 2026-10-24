import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ServiceOrderForm } from '@/components/domain/ServiceOrderForm';
import { ErrorState, Loading } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useDetail } from '@/lib/queries';
import type { ServiceOrder } from '@/lib/types';
import { toast } from '@/lib/toast';

export default function EditServiceOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useDetail<ServiceOrder>(['service-order', id], `/service-orders/${id}`);
  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const o = q.data;

  return (
    <ServiceOrderForm
      isNew={false}
      initial={{
        customer: o.customer,
        type: o.type,
        description: o.description,
        serviceAddress: o.serviceAddress,
        locationReferences: o.locationReferences,
        relatedEquipment: o.relatedEquipment,
        assignedTo: o.assignedTo,
        observations: o.observations,
        materials: o.materials.map((m) => ({ ...m, quantity: String(Number(m.quantity)) })),
      }}
      onSubmit={async (payload) => {
        await api.patch(`/service-orders/${id}`, payload);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['service-order', id] }),
          qc.invalidateQueries({ queryKey: ['service-orders'] }),
        ]);
        toast('Orden actualizada');
        router.back();
      }}
    />
  );
}
