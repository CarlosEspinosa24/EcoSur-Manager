import { computeLine, computeTotals, paymentStatusFor, PricingError } from './pricing.js';

describe('computeLine', () => {
  it('calcula subtotal sin descuento ni impuesto', () => {
    const r = computeLine({ quantity: 2, unitPrice: '1500.50' });
    expect(r.subtotal.toFixed(2)).toBe('3001.00');
    expect(r.discountAmount.toFixed(2)).toBe('0.00');
    expect(r.taxAmount.toFixed(2)).toBe('0.00');
    expect(r.total.toFixed(2)).toBe('3001.00');
  });

  it('evita errores de punto flotante (0.1 + 0.2)', () => {
    const r = computeLine({ quantity: 3, unitPrice: '0.1' });
    expect(r.subtotal.toFixed(2)).toBe('0.30');
  });

  it('aplica descuento porcentual y luego el impuesto sobre la base', () => {
    // 10 × 100 = 1000; −10 % = 900; impuesto 16 % = 144; total 1044
    const r = computeLine({
      quantity: 10,
      unitPrice: 100,
      discountType: 'PERCENT',
      discountValue: 10,
      taxRate: '0.16',
    });
    expect(r.subtotal.toFixed(2)).toBe('1000.00');
    expect(r.discountAmount.toFixed(2)).toBe('100.00');
    expect(r.taxAmount.toFixed(2)).toBe('144.00');
    expect(r.total.toFixed(2)).toBe('1044.00');
  });

  it('aplica descuento por monto fijo', () => {
    const r = computeLine({
      quantity: 1,
      unitPrice: 8999,
      discountType: 'AMOUNT',
      discountValue: 999,
    });
    expect(r.total.toFixed(2)).toBe('8000.00');
  });

  it('redondea half-up a centavos', () => {
    // 1 × 0.125 = 0.125 -> 0.13
    expect(computeLine({ quantity: 1, unitPrice: '0.125' }).subtotal.toFixed(2)).toBe('0.13');
    // impuesto: 10.05 × 0.16 = 1.608 -> 1.61
    expect(
      computeLine({ quantity: 1, unitPrice: '10.05', taxRate: '0.16' }).taxAmount.toFixed(2),
    ).toBe('1.61');
  });

  it('admite cantidades decimales (metros de cable)', () => {
    const r = computeLine({ quantity: '12.5', unitPrice: '18.40' });
    expect(r.subtotal.toFixed(2)).toBe('230.00');
  });

  it('rechaza cantidades no positivas', () => {
    expect(() => computeLine({ quantity: 0, unitPrice: 10 })).toThrow(PricingError);
    expect(() => computeLine({ quantity: -1, unitPrice: 10 })).toThrow(PricingError);
  });

  it('rechaza precios negativos', () => {
    expect(() => computeLine({ quantity: 1, unitPrice: -5 })).toThrow(PricingError);
  });

  it('rechaza descuentos mayores al importe o al 100 %', () => {
    expect(() =>
      computeLine({ quantity: 1, unitPrice: 100, discountType: 'AMOUNT', discountValue: 101 }),
    ).toThrow(/mayor que el importe/);
    expect(() =>
      computeLine({ quantity: 1, unitPrice: 100, discountType: 'PERCENT', discountValue: 101 }),
    ).toThrow(/100/);
  });

  it('rechaza tasas de impuesto fuera de rango', () => {
    expect(() => computeLine({ quantity: 1, unitPrice: 100, taxRate: 16 })).toThrow(PricingError);
  });

  it('permite conceptos sin costo (precio 0)', () => {
    expect(computeLine({ quantity: 1, unitPrice: 0 }).total.toFixed(2)).toBe('0.00');
  });
});

describe('computeTotals', () => {
  it('suma los renglones ya redondeados', () => {
    const lines = [
      computeLine({ quantity: 1, unitPrice: '12999.00', taxRate: '0.16' }),
      computeLine({
        quantity: 1,
        unitPrice: '3500.00',
        discountType: 'PERCENT',
        discountValue: 10,
        taxRate: '0.16',
      }),
      computeLine({ quantity: '7.5', unitPrice: '22.00' }),
    ];
    const t = computeTotals(lines);
    expect(t.subtotal.toFixed(2)).toBe('16664.00'); // 12999 + 3500 + 165
    expect(t.discountTotal.toFixed(2)).toBe('350.00');
    expect(t.taxTotal.toFixed(2)).toBe('2583.84'); // 2079.84 + 504.00
    expect(t.total.toFixed(2)).toBe('18897.84');
  });

  it('devuelve ceros para un documento vacío', () => {
    expect(computeTotals([]).total.toFixed(2)).toBe('0.00');
  });
});

describe('paymentStatusFor', () => {
  it('determina pendiente, parcial y pagado', () => {
    expect(paymentStatusFor('1000.00', '0')).toBe('PENDING');
    expect(paymentStatusFor('1000.00', '0.01')).toBe('PARTIAL');
    expect(paymentStatusFor('1000.00', '1000.00')).toBe('PAID');
    expect(paymentStatusFor('0.00', '0')).toBe('PAID');
  });
});
