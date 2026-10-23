import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { CustomerForm } from '@/components/domain/CustomerForm';
import { api } from '@/lib/api';
import type { Customer } from '@/lib/types';

export default function NewCustomerScreen() {
  const qc = useQueryClient();
  return (
    <CustomerForm
      submitLabel="Guardar cliente"
      onSubmit={async (payload) => {
        const c = await api.post<Customer>('/customers', payload);
        await qc.invalidateQueries({ queryKey: ['customers'] });
        router.replace(`/customers/${c.id}`);
      }}
    />
  );
}
