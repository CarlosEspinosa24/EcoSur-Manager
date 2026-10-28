import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Button, Card, Divider, KeyValue, ListItem, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { dateOnly, minusMoney, money } from '@/lib/format';
import type { SaleProfit } from '@/lib/types';
import { colors } from '@/theme';

/**
 * Utilidad de una venta: importe sin impuestos − costo de los conceptos − gastos ligados a la venta
 * o a sus órdenes de servicio. Información interna: nunca aparece en los PDF del cliente.
 */
export function SaleProfitCard({ saleId, canAddExpense }: { saleId: string; canAddExpense: boolean }) {
  const q = useQuery({ queryKey: ['sale-profit', saleId], queryFn: () => api.get<SaleProfit>(`/sales/${saleId}/profit`) });

  return (
    <>
      <SectionTitle
        action={
          canAddExpense ? (
            <Button compact variant="ghost" icon="add" title="Gasto" onPress={() => router.push({ pathname: '/expenses/new', params: { saleId } })} />
          ) : undefined
        }
      >
        Utilidad (interna)
      </SectionTitle>
      <Card>
        {q.isLoading && <Text variant="muted">Calculando…</Text>}
        {q.isError && <Text variant="muted">No se pudo calcular la utilidad.</Text>}
        {q.data && <ProfitBody p={q.data} />}
      </Card>
    </>
  );
}

function ProfitBody({ p }: { p: SaleProfit }) {
  const negative = Number(p.profit) < 0;
  return (
    <>
      <KeyValue label="Venta sin impuestos" value={money(p.revenue)} />
      <KeyValue label="Costo de los conceptos" value={minusMoney(p.cost)} />
      <KeyValue label="Gastos ligados" value={minusMoney(p.expenses.operating)} />
      <Divider />
      <KeyValue
        label="Utilidad"
        value={
          <Text variant="money" style={{ color: negative ? colors.danger : colors.brand }}>
            {money(p.profit)}
            {p.margin !== null ? ` (${p.margin} %)` : ''}
          </Text>
        }
        strong
      />
      {p.productsWithoutCost > 0 && (
        <Text variant="small">
          {p.productsWithoutCost} producto(s) sin costo registrado: la utilidad real es menor. Captura el costo en el catálogo.
        </Text>
      )}
      {Number(p.expenses.merchandisePurchases) > 0 && (
        <Text variant="small">
          Compras de mercancía ligadas ({money(p.expenses.merchandisePurchases)}): no se restan aquí porque el costo ya se cuenta con el costo del catálogo.
        </Text>
      )}
      {p.expenses.items.map((e) => (
        <ListItem
          key={e.id}
          title={e.description}
          subtitle={`${dateOnly(e.expenseDate)} · ${e.category.name}${e.serviceOrder ? ` · orden ${e.serviceOrder.folio}` : ''}`}
          right={<Text variant="money">{money(e.amount)}</Text>}
          onPress={() => router.push(`/expenses/${e.id}`)}
        />
      ))}
    </>
  );
}
