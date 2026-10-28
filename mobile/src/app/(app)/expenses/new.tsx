import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ExpenseForm, ExpenseValues } from '@/components/domain/ExpenseForm';
import { Screen } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { newRequestId } from '@/lib/forms';
import type { Expense, Sale, ServiceOrder } from '@/lib/types';
import { toast } from '@/lib/toast';

/** Registrar gasto. Con ?saleId= o ?serviceOrderId= queda ligado a esa venta u orden de servicio. */
export default function NewExpenseScreen() {
  const { saleId, serviceOrderId } = useLocalSearchParams<{ saleId?: string; serviceOrderId?: string }>();
  const qc = useQueryClient();
  const sale = useQuery({ queryKey: ['sale', saleId], queryFn: () => api.get<Sale>(`/sales/${saleId}`), enabled: !!saleId });
  const order = useQuery({
    queryKey: ['service-order', serviceOrderId],
    queryFn: () => api.get<ServiceOrder>(`/service-orders/${serviceOrderId}`),
    enabled: !!serviceOrderId,
  });
  const [saving, setSaving] = useState(false);
  // Mismo identificador mientras la pantalla esté abierta: un doble toque o reintento no duplica el gasto.
  const requestId = useRef(newRequestId());

  const linkedTo = sale.data
    ? `venta ${sale.data.folio} · ${sale.data.customer.name}`
    : order.data
      ? `orden ${order.data.folio} · ${order.data.customer.name}`
      : undefined;

  const save = async (values: ExpenseValues) => {
    setSaving(true);
    try {
      const e = await api.post<Expense>('/expenses', {
        ...values,
        clientRequestId: requestId.current,
        ...(saleId ? { saleId } : {}),
        ...(serviceOrderId ? { serviceOrderId } : {}),
      });
      await Promise.all(
        [['expenses'], ['dashboard'], ['reports'], ['sale-profit'], ['service-order-expenses']].map((k) => qc.invalidateQueries({ queryKey: k })),
      );
      toast('Gasto registrado');
      router.replace(`/expenses/${e.id}`);
    } catch (err) {
      showError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <ExpenseForm submitLabel="Registrar gasto" saving={saving} onSubmit={(v) => void save(v)} linkedTo={linkedTo} />
    </Screen>
  );
}
