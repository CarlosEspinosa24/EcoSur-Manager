import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Banner, Button, Card, DateField, ErrorState, Loading, SelectField, Text, TextField } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { nullIfEmpty } from '@/lib/forms';
import { todayString } from '@/lib/format';
import type { ExpenseCategory, PaymentMethod } from '@/lib/types';

const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;
/** Valor del selector para "no indicar método de pago". */
const NO_METHOD = '-';

export interface ExpenseValues {
  amount: string;
  categoryId: string;
  description: string;
  expenseDate: string;
  paymentMethodId: string | null;
  supplier: string | null;
  reference: string | null;
  notes: string | null;
}

/** Formulario de gasto (registrar y corregir). Valida antes de enviar; el servidor valida otra vez. */
export function ExpenseForm({
  initial,
  submitLabel,
  saving,
  onSubmit,
  linkedTo,
  current,
}: {
  initial?: Partial<ExpenseValues>;
  submitLabel: string;
  saving: boolean;
  onSubmit: (values: ExpenseValues) => void;
  /** Texto informativo, p. ej. "Venta VTA-2026-0003 · Juan Pérez". */
  linkedTo?: string;
  /** Al corregir: categoría y método actuales, por si ya están desactivados. */
  current?: { category?: { id: string; name: string }; method?: { id: string; name: string } | null };
}) {
  const categories = useQuery({ queryKey: ['expense-categories'], queryFn: () => api.get<ExpenseCategory[]>('/settings/expense-categories') });
  const methods = useQuery({ queryKey: ['payment-methods'], queryFn: () => api.get<PaymentMethod[]>('/settings/payment-methods') });

  const [amount, setAmount] = useState(initial?.amount ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(initial?.categoryId ?? null);
  const [description, setDescription] = useState(initial?.description ?? '');
  const [expenseDate, setExpenseDate] = useState<string | null>(initial?.expenseDate ?? todayString());
  const [methodId, setMethodId] = useState<string>(initial?.paymentMethodId ?? NO_METHOD);
  const [supplier, setSupplier] = useState(initial?.supplier ?? '');
  const [reference, setReference] = useState(initial?.reference ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');

  if (categories.isLoading || methods.isLoading) return <Loading />;
  if (!categories.data) return <ErrorState message={errorMessage(categories.error)} onRetry={() => void categories.refetch()} />;

  // Al corregir, la categoría o el método actuales pueden estar desactivados: se siguen mostrando.
  const categoryOptions: { value: string; label: string; hint?: string }[] = categories.data.map((c) => ({
    value: c.id,
    label: c.name,
    hint: c.isMerchandise ? 'Compra de mercancía para revender' : undefined,
  }));
  if (current?.category && !categoryOptions.some((o) => o.value === current.category!.id)) {
    categoryOptions.push({ value: current.category.id, label: current.category.name, hint: 'Categoría desactivada' });
  }
  const methodOptions = [{ value: NO_METHOD, label: 'Sin indicar' }, ...(methods.data ?? []).map((m) => ({ value: m.id, label: m.name }))];
  if (current?.method && !methodOptions.some((o) => o.value === current.method!.id)) {
    methodOptions.push({ value: current.method.id, label: `${current.method.name} (desactivado)` });
  }
  const selected = categories.data.find((c) => c.id === categoryId);

  const amountError =
    amount && !MONEY_RE.test(amount) ? 'Importe inválido (máx. 2 decimales)' : amount && Number(amount) <= 0 ? 'Debe ser mayor a 0' : undefined;
  const dateError = expenseDate && expenseDate > todayString() ? 'No puede ser una fecha futura' : undefined;

  const submit = () => {
    if (!amount || amountError) return showError(amountError ?? 'Indica el importe.');
    if (!categoryId) return showError('Elige la categoría del gasto.');
    if (!description.trim()) return showError('Describe el gasto.');
    if (!expenseDate || dateError) return showError(dateError ?? 'Indica la fecha.');
    onSubmit({
      amount: amount.trim(),
      categoryId,
      description: description.trim(),
      expenseDate,
      paymentMethodId: methodId === NO_METHOD ? null : methodId,
      supplier: nullIfEmpty(supplier),
      reference: nullIfEmpty(reference),
      notes: nullIfEmpty(notes),
    });
  };

  return (
    <>
      {!!linkedTo && <Banner tone="info" text={`Gasto ligado a: ${linkedTo}`} />}
      <Card>
        <TextField
          label="Importe pagado"
          value={amount}
          onChangeText={(v) => setAmount(v.replace(',', '.'))}
          keyboardType="decimal-pad"
          error={amountError}
          required
        />
        <SelectField label="Categoría" value={categoryId} onChange={setCategoryId} required options={categoryOptions} />
        {selected?.isMerchandise && (
          <Text variant="small">
            Compra de mercancía: cuenta como salida de dinero, pero no se resta en la utilidad (el costo se cuenta al vender el equipo).
          </Text>
        )}
        <TextField label="Descripción" value={description} onChangeText={setDescription} placeholder="Ej. Gasolina camioneta, tubería de cobre…" required />
        <DateField label="Fecha" value={expenseDate} onChange={setExpenseDate} error={dateError} required />
      </Card>
      <Card>
        <SelectField label="Método de pago" value={methodId} onChange={setMethodId} options={methodOptions} />
        <TextField label="Proveedor" value={supplier} onChangeText={setSupplier} placeholder="Ej. Home Depot, gasolinera…" />
        <TextField label="Referencia" value={reference} onChangeText={setReference} placeholder="Factura, ticket o folio" />
        <TextField label="Notas" value={notes} onChangeText={setNotes} multiline />
      </Card>
      <Button title={submitLabel} icon="checkmark-circle-outline" onPress={submit} loading={saving} />
    </>
  );
}
