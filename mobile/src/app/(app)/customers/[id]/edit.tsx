import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { CustomerForm } from '@/components/domain/CustomerForm';
import { ErrorState, Loading } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useDetail } from '@/lib/queries';
import type { CustomerDetail } from '@/lib/types';
import { toast } from '@/lib/toast';

export default function EditCustomerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useDetail<CustomerDetail>(['customer', id], `/customers/${id}`);

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;

  return (
    <CustomerForm
      initial={q.data}
      submitLabel="Guardar cambios"
      onSubmit={async (payload) => {
        await api.patch(`/customers/${id}`, payload);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['customers'] }),
          qc.invalidateQueries({ queryKey: ['customer', id] }),
        ]);
        toast('Cambios guardados');
        router.back();
      }}
    />
  );
}
