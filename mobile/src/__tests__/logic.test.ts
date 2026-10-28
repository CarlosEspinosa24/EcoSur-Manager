import { customerSchema } from '@/components/domain/CustomerForm';
import { DraftLine, lineToPayload } from '@/components/domain/LineItemsEditor';
import { ApiError, buildQuery, errorMessage } from '@/lib/api';
import { dateOnly, minusMoney, money, qty } from '@/lib/format';
import { moneyText, nullIfEmpty, optionalEmail, qtyText } from '@/lib/forms';

describe('formatos', () => {
  it('formatea importes en pesos sin recalcular', () => {
    expect(money('1500.5')).toMatch(/\$1,500\.50/);
    expect(money(null)).toMatch(/\$0\.00/);
  });

  it('une el signo menos al importe con un espacio no separable', () => {
    const nbsp = String.fromCharCode(0xa0);
    expect(minusMoney('1200')).toBe(`−${nbsp}${money('1200')}`);
    expect(minusMoney('1200')).not.toContain(' ');
  });

  it('no recorre el día de las fechas sin hora', () => {
    expect(dateOnly('2026-11-07')).toMatch(/7/);
    expect(dateOnly('2026-11-07T00:00:00.000Z')).toMatch(/7/);
    expect(dateOnly(null)).toBe('—');
  });

  it('muestra cantidades sin ceros innecesarios', () => {
    expect(qty('2.000')).toBe('2');
    expect(qty('12.5')).toBe('12.5');
  });
});

describe('validaciones de formularios', () => {
  it('valida importes con máximo 2 decimales', () => {
    expect(moneyText.safeParse('1500').success).toBe(true);
    expect(moneyText.safeParse('1500.50').success).toBe(true);
    expect(moneyText.safeParse('10.999').success).toBe(false);
    expect(moneyText.safeParse('-5').success).toBe(false);
    expect(moneyText.safeParse('abc').success).toBe(false);
  });

  it('valida cantidades positivas', () => {
    expect(qtyText.safeParse('12.5').success).toBe(true);
    expect(qtyText.safeParse('0').success).toBe(false);
    expect(qtyText.safeParse('1.2345').success).toBe(false);
  });

  it('acepta correo vacío pero rechaza uno inválido', () => {
    expect(optionalEmail.safeParse('').success).toBe(true);
    expect(optionalEmail.safeParse('a@b.mx').success).toBe(true);
    expect(optionalEmail.safeParse('no-es-correo').success).toBe(false);
  });

  it('valida el formulario de cliente', () => {
    const base = { name: 'Ana Torres', phone: '', email: '', street: '', neighborhood: '', city: '', state: '', postalCode: '', locationReferences: '', notes: '' };
    expect(customerSchema.safeParse(base).success).toBe(true);
    expect(customerSchema.safeParse({ ...base, name: 'A' }).success).toBe(false);
    expect(customerSchema.safeParse({ ...base, phone: '12' }).success).toBe(false);
    expect(customerSchema.safeParse({ ...base, phone: '(33) 1234-5678' }).success).toBe(true);
    expect(customerSchema.safeParse({ ...base, postalCode: '4410' }).success).toBe(false);
  });

  it('convierte campos vacíos en null para que el servidor los borre', () => {
    expect(nullIfEmpty('  ')).toBeNull();
    expect(nullIfEmpty(' x ')).toBe('x');
  });
});

describe('conceptos de cotización', () => {
  const line: DraftLine = {
    key: 'k',
    catalogItemId: 'c1',
    itemType: 'PRODUCT',
    description: ' Minisplit ',
    unit: 'pieza',
    quantity: '2',
    unitPrice: '11500.00',
    catalogPrice: '12999.00',
    discountType: 'NONE',
    discountValue: '',
    taxRateId: undefined,
  };

  it('envía el precio especial sin modificar el catálogo y omite el impuesto predeterminado', () => {
    const p = lineToPayload(line);
    expect(p).toMatchObject({ catalogItemId: 'c1', unitPrice: '11500.00', description: 'Minisplit' });
    expect('taxRateId' in p).toBe(false); // el servidor aplica el predeterminado
    expect('discountValue' in p).toBe(false);
  });

  it('envía null para "sin impuesto" y el valor del descuento cuando aplica', () => {
    const p = lineToPayload({ ...line, taxRateId: null, discountType: 'PERCENT', discountValue: '10' });
    expect(p.taxRateId).toBeNull();
    expect(p.discountValue).toBe('10');
  });

  it('no envía importes calculados: el total siempre lo calcula el servidor', () => {
    const p = lineToPayload(line) as Record<string, unknown>;
    expect(p.total).toBeUndefined();
    expect(p.subtotal).toBeUndefined();
  });
});

describe('cliente de API', () => {
  it('construye query strings omitiendo vacíos', () => {
    expect(buildQuery({ q: 'ana lópez', page: 1, status: undefined, x: '' })).toBe('?q=ana%20l%C3%B3pez&page=1');
    expect(buildQuery({})).toBe('');
  });

  it('muestra los detalles de validación del servidor', () => {
    const e = new ApiError(400, 'VALIDATION_ERROR', 'Revisa los datos enviados.', ['Correo inválido']);
    expect(errorMessage(e)).toContain('Correo inválido');
    expect(errorMessage(new Error('x'))).toBe('Ocurrió un error inesperado.');
  });
});
