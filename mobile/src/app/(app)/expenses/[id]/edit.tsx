import { router, useLocalSearchParams } from 'expo-router';
import { ExpenseForm, ExpenseValues } from '@/components/domain/ExpenseForm';
import { Banner, ErrorState, Loading, Screen } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAction, useDetail } from '@/lib/queries';
import type { ExpenseDetail } from '@/lib/types';

/** Corregir un gasto válido (el cambio queda en el historial). */
export default function EditExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = ['expense', id];
  const q = useDetail<ExpenseDetail>(key, `/expenses/${id}`);
  const save = useAction((values: ExpenseValues) => api.patch(`/expenses/${id}`, values), {
    success: 'Gasto corregido',
    invalidate: [key, ['expenses'], ['reports'], ['sale-profit'], ['service-order-expenses']],
    onSuccess: () => router.back(),
  });

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const e = q.data;
  if (e.status !== 'VALID') {
    return (
      <Screen>
        <Banner tone="warning" text="Un gasto cancelado ya no se puede corregir." />
      </Screen>
    );
  }

  return (
    <Screen>
      <ExpenseForm
        initial={{
          amount: Number(e.amount).toFixed(2),
          categoryId: e.categoryId,
          description: e.description,
          expenseDate: e.expenseDate.slice(0, 10),
          paymentMethodId: e.paymentMethodId,
          supplier: e.supplier,
          reference: e.reference,
          notes: e.notes,
        }}
        current={{
          category: e.category,
          method: e.paymentMethodId ? { id: e.paymentMethodId, name: e.methodName ?? '' } : null,
        }}
        linkedTo={e.sale ? `venta ${e.sale.folio}` : e.serviceOrder ? `orden ${e.serviceOrder.folio}` : undefined}
        submitLabel="Guardar corrección"
        saving={save.isPending}
        onSubmit={(v) => save.mutate(v)}
      />
    </Screen>
  );
}
