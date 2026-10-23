import { View } from 'react-native';
import { Card, Divider, KeyValue, Row, Text } from '@/components/ui';
import { money, qty } from '@/lib/format';
import type { LineItem, Totals } from '@/lib/types';

/** Conceptos y totales de un documento guardado (cotización o venta). */
export function LinesSummary({ items, totals, extra }: { items: LineItem[]; totals: Totals; extra?: React.ReactNode }) {
  return (
    <Card>
      {items.length === 0 && <Text variant="muted">Sin conceptos.</Text>}
      {items.map((i) => {
        const discount = Number(i.discountAmount);
        return (
          <View key={i.id ?? i.position} style={{ gap: 2, paddingVertical: 4 }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <Text style={{ flex: 1, fontWeight: '600' }}>{i.description}</Text>
              <Text variant="money">{money(Number(i.subtotal) - discount)}</Text>
            </Row>
            <Text variant="muted">
              {qty(i.quantity)} {i.unit} × {money(i.unitPrice)}
              {discount > 0 ? ` · desc. ${money(discount)}` : ''}
              {Number(i.taxRate) > 0 ? ` · ${i.taxName} ${money(i.taxAmount)}` : ''}
            </Text>
          </View>
        );
      })}
      <Divider />
      <KeyValue label="Subtotal" value={money(totals.subtotal)} />
      {Number(totals.discountTotal) > 0 && <KeyValue label="Descuentos" value={`−${money(totals.discountTotal)}`} />}
      {Number(totals.taxTotal) > 0 && <KeyValue label="Impuestos" value={money(totals.taxTotal)} />}
      <KeyValue label="Total" value={money(totals.total)} strong />
      {extra}
    </Card>
  );
}
