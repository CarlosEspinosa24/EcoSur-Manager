import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { QuoteForm } from '@/components/domain/QuoteForm';
import { Loading } from '@/components/ui';
import { api } from '@/lib/api';
import type { Customer, Quote } from '@/lib/types';
import { toast } from '@/lib/toast';

export default function NewQuoteScreen() {
  const { customerId } = useLocalSearchParams<{ customerId?: string }>();
  const qc = useQueryClient();
  const preselected = useQuery({
    queryKey: ['customer', customerId],
    queryFn: () => api.get<Customer>(`/customers/${customerId}`),
    enabled: !!customerId,
  });

  if (customerId && preselected.isLoading) return <Loading />;

  return (
    <QuoteForm
      isNew
      initial={{
        customer: preselected.data ? { id: preselected.data.id, name: preselected.data.name } : null,
        lines: [],
      }}
      onSave={async (payload, issue) => {
        const quote = await api.post<Quote>('/quotes', payload);
        if (issue) await api.post(`/quotes/${quote.id}/issue`);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['quotes'] }),
          qc.invalidateQueries({ queryKey: ['dashboard'] }),
          qc.invalidateQueries({ queryKey: ['customer'] }),
        ]);
        toast(issue ? 'Cotización emitida' : 'Borrador guardado');
        router.replace(`/quotes/${quote.id}`);
      }}
    />
  );
}
