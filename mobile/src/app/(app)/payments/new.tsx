import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Banner,
  Button,
  Card,
  DateField,
  ErrorState,
  KeyValue,
  Loading,
  Row,
  Screen,
  SelectField,
  Text,
  TextField,
} from '@/components/ui';
import { confirm, showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { newRequestId, nullIfEmpty } from '@/lib/forms';
import { money } from '@/lib/format';
import type { Payment, PaymentMethod, Sale } from '@/lib/types';
import { toast } from '@/lib/toast';

const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;

export default function NewPaymentScreen() {
  const { saleId } = useLocalSearchParams<{ saleId: string }>();
  const qc = useQueryClient();
  const sale = useQuery({ queryKey: ['sale', saleId], queryFn: () => api.get<Sale>(`/sales/${saleId}`) });
  const methods = useQuery({ queryKey: ['payment-methods'], queryFn: () => api.get<PaymentMethod[]>('/settings/payment-methods') });

  const [amount, setAmount] = useState('');
  const [methodId, setMethodId] = useState<string | null>(null);
  const [paidAt, setPaidAt] = useState<string | null>(null);
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  // Mismo identificador mientras esta pantalla esté abierta: un doble toque o reintento no duplica el pago.
  const requestId = useRef(newRequestId());

  if (sale.isLoading || methods.isLoading) return <Loading />;
  if (!sale.data) return <ErrorState message={errorMessage(sale.error)} onRetry={() => void sale.refetch()} />;
  const s = sale.data;
  const balance = Number(s.balance);

  const amountError =
    amount && !MONEY_RE.test(amount)
      ? 'Importe inválido (máx. 2 decimales)'
      : amount && Number(amount) <= 0
        ? 'Debe ser mayor a 0'
        : amount && Number(amount) > balance
          ? `No puede exceder el saldo (${money(balance)})`
          : undefined;

  const save = async () => {
    if (!amount || amountError) return showError(amountError ?? 'Indica el importe.');
    if (!methodId) return showError('Elige el método de pago.');
    const method = methods.data?.find((m) => m.id === methodId)?.name ?? '';
    const ok = await confirm('Registrar pago', `${money(amount)} por ${method} a la venta ${s.folio}.`, 'Registrar');
    if (!ok) return;
    setSaving(true);
    try {
      const p = await api.post<Payment>('/payments', {
        saleId,
        clientRequestId: requestId.current,
        amount: amount.trim(),
        paymentMethodId: methodId,
        ...(paidAt ? { paidAt } : {}),
        reference: nullIfEmpty(reference),
        notes: nullIfEmpty(notes),
      });
      await Promise.all(
        [['sale', saleId], ['sales'], ['payments'], ['dashboard'], ['customer']].map((k) => qc.invalidateQueries({ queryKey: k })),
      );
      toast('Pago registrado');
      router.replace(`/payments/${p.id}`);
    } catch (e) {
      showError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (s.status !== 'ACTIVE' || balance <= 0) {
    return (
      <Screen>
        <Banner tone="warning" text={s.status !== 'ACTIVE' ? 'La venta está cancelada.' : 'La venta ya está pagada por completo.'} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <KeyValue label="Venta" value={s.folio} />
        <KeyValue label="Cliente" value={s.customer.name} />
        <KeyValue label="Total" value={money(s.total)} />
        <KeyValue label="Saldo pendiente" value={money(s.balance)} strong />
      </Card>
      <Card>
        <TextField
          label="Importe recibido"
          value={amount}
          onChangeText={(v) => setAmount(v.replace(',', '.'))}
          keyboardType="decimal-pad"
          error={amountError}
          required
        />
        <Row>
          <Button compact variant="secondary" title="Liquidar saldo" onPress={() => setAmount(balance.toFixed(2))} />
          <Button compact variant="ghost" title="50 %" onPress={() => setAmount((Math.round(balance * 50) / 100).toFixed(2))} />
        </Row>
        <SelectField
          label="Método de pago"
          value={methodId}
          onChange={setMethodId}
          required
          options={(methods.data ?? []).map((m) => ({ value: m.id, label: m.name }))}
        />
        <DateField label="Fecha y hora del pago" mode="datetime" value={paidAt} onChange={setPaidAt} clearable />
        {!paidAt && <Text variant="small">Si no eliges fecha, se registra con la hora actual.</Text>}
        <TextField label="Referencia" value={reference} onChangeText={setReference} placeholder="Folio de transferencia, últimos 4 dígitos…" />
        <TextField label="Notas" value={notes} onChangeText={setNotes} multiline />
      </Card>
      <Button title="Registrar pago" icon="checkmark-circle-outline" onPress={() => void save()} loading={saving} />
    </Screen>
  );
}
