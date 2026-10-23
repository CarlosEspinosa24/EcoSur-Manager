import { Decimal, DecimalInput, dec, round2, sum, ZERO } from '../money/money.js';

/**
 * Reglas de cálculo de importes de cotizaciones y ventas.
 * ÚNICA fuente de verdad: la app móvil puede mostrar una vista previa,
 * pero los importes guardados siempre se calculan aquí, en el servidor.
 *
 * Por renglón:
 *   subtotal   = round2(cantidad × precio unitario)
 *   descuento  = PERCENT: round2(subtotal × valor / 100) | AMOUNT: round2(valor) | NONE: 0
 *   base       = subtotal − descuento
 *   impuesto   = round2(base × tasa)
 *   total      = base + impuesto
 * Totales del documento = suma de los renglones (ya redondeados).
 */

export type DiscountKind = 'NONE' | 'PERCENT' | 'AMOUNT';

export interface LineInput {
  quantity: DecimalInput;
  unitPrice: DecimalInput;
  discountType?: DiscountKind;
  discountValue?: DecimalInput;
  /** Tasa como fracción: 0.16 = 16 % */
  taxRate?: DecimalInput;
}

export interface LineAmounts {
  subtotal: Decimal;
  discountAmount: Decimal;
  taxAmount: Decimal;
  total: Decimal;
}

export interface DocumentTotals {
  subtotal: Decimal;
  discountTotal: Decimal;
  taxTotal: Decimal;
  total: Decimal;
}

export class PricingError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function computeLine(input: LineInput): LineAmounts {
  const quantity = dec(input.quantity);
  const unitPrice = dec(input.unitPrice);
  const taxRate = dec(input.taxRate);
  const discountType = input.discountType ?? 'NONE';
  const discountValue = dec(input.discountValue);

  if (quantity.lte(0))
    throw new PricingError('INVALID_QUANTITY', 'La cantidad debe ser mayor a 0.');
  if (unitPrice.lt(0))
    throw new PricingError('INVALID_PRICE', 'El precio unitario no puede ser negativo.');
  if (taxRate.lt(0) || taxRate.gt(1))
    throw new PricingError('INVALID_TAX_RATE', 'La tasa de impuesto debe estar entre 0 y 1.');
  if (discountValue.lt(0))
    throw new PricingError('INVALID_DISCOUNT', 'El descuento no puede ser negativo.');

  const subtotal = round2(quantity.times(unitPrice));

  let discountAmount = ZERO;
  if (discountType === 'PERCENT') {
    if (discountValue.gt(100))
      throw new PricingError('INVALID_DISCOUNT', 'El descuento porcentual no puede exceder 100 %.');
    discountAmount = round2(subtotal.times(discountValue).dividedBy(100));
  } else if (discountType === 'AMOUNT') {
    discountAmount = round2(discountValue);
    if (discountAmount.gt(subtotal))
      throw new PricingError(
        'INVALID_DISCOUNT',
        'El descuento no puede ser mayor que el importe del concepto.',
      );
  }

  const taxable = subtotal.minus(discountAmount);
  const taxAmount = round2(taxable.times(taxRate));
  return { subtotal, discountAmount, taxAmount, total: taxable.plus(taxAmount) };
}

export function computeTotals(lines: LineAmounts[]): DocumentTotals {
  const subtotal = sum(lines.map((l) => l.subtotal));
  const discountTotal = sum(lines.map((l) => l.discountAmount));
  const taxTotal = sum(lines.map((l) => l.taxAmount));
  return { subtotal, discountTotal, taxTotal, total: subtotal.minus(discountTotal).plus(taxTotal) };
}

/** Estado de pago derivado del total y lo pagado. */
export function paymentStatusFor(total: DecimalInput, paid: DecimalInput) {
  const t = dec(total);
  const p = dec(paid);
  if (p.lte(0)) return t.lte(0) ? 'PAID' : 'PENDING';
  if (p.gte(t)) return 'PAID';
  return 'PARTIAL';
}
