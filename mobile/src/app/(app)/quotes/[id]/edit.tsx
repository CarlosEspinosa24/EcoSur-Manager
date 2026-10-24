import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { lineFromStored } from '@/components/domain/LineItemsEditor';
import { QuoteForm } from '@/components/domain/QuoteForm';
import { Banner, ErrorState, Loading, Screen } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { Quote, TaxRate } from '@/lib/types';
import { toast } from '@/lib/toast';

export default function EditQuoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['quote', id], queryFn: () => api.get<Quote>(`/quotes/${id}`) });
  const taxes = useQuery({ queryKey: ['tax-rates', 'all'], queryFn: () => api.get<TaxRate[]>('/settings/tax-rates', { includeInactive: true }) });

  if (q.isLoading || taxes.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  if (q.data.status !== 'DRAFT') {
    return (
      <Screen>
        <Banner tone="warning" text="Solo los borradores se pueden editar. Duplica la cotización para hacer cambios." />
      </Screen>
    );
  }
  const quote = q.data;

  return (
    <QuoteForm
      isNew={false}
      initial={{
        customer: { id: quote.customer.id, name: quote.customer.name },
        lines: quote.items.map((l) => lineFromStored(l, taxes.data ?? [])),
        validUntil: quote.validUntil,
        notes: quote.notes,
        terms: quote.terms,
        installationDetails: quote.installationDetails,
        installationAddress: quote.installationAddress,
      }}
      onSave={async (payload, issue) => {
        await api.patch(`/quotes/${id}`, payload);
        if (issue) await api.post(`/quotes/${id}/issue`);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['quotes'] }),
          qc.invalidateQueries({ queryKey: ['quote', id] }),
          qc.invalidateQueries({ queryKey: ['dashboard'] }),
        ]);
        toast(issue ? 'Cotización emitida' : 'Borrador guardado');
        router.back();
      }}
    />
  );
}
