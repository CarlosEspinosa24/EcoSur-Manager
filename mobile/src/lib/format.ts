/**
 * Formatos de presentación. Los importes llegan del servidor como texto decimal
 * ("1500.5"); aquí solo se formatean para mostrarse, nunca se usan para calcular.
 */

const TZ = 'America/Mexico_City';

const moneyFmt = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
});

export const money = (value: string | number | null | undefined) =>
  moneyFmt.format(Number(value ?? 0));

/** Importe que se resta ("− $1,200.00"); el espacio no separable evita que el signo quede en otra línea. */
export const minusMoney = (value: string | number | null | undefined) => `−\u00a0${money(value)}`;

export const qty = (value: string | number) => {
  const n = Number(value);
  return Number.isInteger(n) ? String(n) : n.toLocaleString('es-MX', { maximumFractionDigits: 3 });
};

const dateFmt = new Intl.DateTimeFormat('es-MX', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dateTimeFmt = new Intl.DateTimeFormat('es-MX', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** Instante (timestamptz) → "23 oct 2026" en hora de México. */
export const date = (iso: string | null | undefined) => (iso ? dateFmt.format(new Date(iso)) : '—');

export const dateTime = (iso: string | null | undefined) =>
  iso ? dateTimeFmt.format(new Date(iso)) : '—';

/** Fecha sin hora ("2026-11-07" o "2026-11-07T00:00:00.000Z") → "7 nov 2026" sin recorrer el día. */
// Formateador creado una sola vez (crear Intl.* en cada llamada es costoso).
const dateOnlyFmt = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });

export const dateOnly = (value: string | null | undefined) => {
  if (!value) return '—';
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return dateOnlyFmt.format(new Date(Date.UTC(y, m - 1, d)));
};

/** Fecha local de hoy en México como 'AAAA-MM-DD'. */
export const todayString = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

export const toDateString = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const monthStart = () => `${todayString().slice(0, 8)}01`;

/** Suma días a una fecha 'AAAA-MM-DD' (aritmética de calendario). */
export const addDays = (dateString: string, days: number) => {
  const [y, m, d] = dateString.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};
