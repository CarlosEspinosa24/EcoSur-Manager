import { Prisma } from '../../generated/prisma/client.js';

/** Decimal de precisión arbitraria (decimal.js) incluido en Prisma. */
export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;
export type DecimalInput = Prisma.Decimal | string | number;

export const ZERO = new Decimal(0);

export const dec = (value: DecimalInput | null | undefined): Decimal =>
  value === null || value === undefined ? ZERO : new Decimal(value);

/** Redondea a centavos con redondeo comercial (0.005 -> 0.01). */
export const round2 = (value: DecimalInput): Decimal =>
  new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

export const sum = (values: DecimalInput[]): Decimal =>
  values.reduce<Decimal>((acc, v) => acc.plus(v), ZERO);

/** Formato para documentos: $1,234.50 (solo presentación; nunca para calcular). */
export function formatMoney(value: DecimalInput, currency = 'MXN'): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(round2(value).toNumber());
}
