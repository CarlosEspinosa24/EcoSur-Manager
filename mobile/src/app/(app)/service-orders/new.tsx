import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ServiceOrderForm } from '@/components/domain/ServiceOrderForm';
import { Loading } from '@/components/ui';
import { api } from '@/lib/api';
import type { Customer, ServiceOrder } from '@/lib/types';
import { toast } from '@/lib/toast';

export default function NewServiceOrderScreen() {
  const { customerId, saleId } = useLocalSearchParams<{ customerId?: string; saleId?: string }>();
  const qc = useQueryClient();
  const c = useQuery({
    queryKey: ['customer', customerId],
    queryFn: () => api.get<Customer>(`/customers/${customerId}`),
    enabled: !!customerId,
  });
  if (customerId && c.isLoading) return <Loading />;

  return (
    <ServiceOrderForm
      isNew
      initial={{
        customer: c.data ? { id: c.data.id, name: c.data.name } : null,
        saleId: saleId ?? null,
        serviceAddress: c.data ? [c.data.street, c.data.neighborhood, c.data.city, c.data.state].filter(Boolean).join(', ') : '',
        locationReferences: c.data?.locationReferences ?? '',
      }}
      onSubmit={async (payload) => {
        const order = await api.post<ServiceOrder>('/service-orders', payload);
        await Promise.all(['service-orders', 'dashboard', 'customer', 'sale'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
        toast('Orden de servicio creada');
        router.replace(`/service-orders/${order.id}`);
      }}
    />
  );
}
