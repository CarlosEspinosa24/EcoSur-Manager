/**
 * Utilidades de fecha con zona horaria del negocio.
 *
 * Estrategia: la base guarda instantes en UTC. Cuando el usuario pide
 * "las ventas de hoy" o "de octubre", el día/mes se interpreta en la zona
 * horaria configurada (p. ej. America/Mexico_City) y se convierte a un rango UTC.
 * Las fechas sin hora (vigencias, garantías) se manejan como 'YYYY-MM-DD'.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Diferencia (ms) entre la hora local de `timeZone` y UTC en el instante dado. */
function tzOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Instante UTC que corresponde a la medianoche local del día indicado. */
export function zonedMidnightToUtc(
  year: number,
  month: number,
  day: number,
  timeZone: string,
): Date {
  const guess = Date.UTC(year, month - 1, day);
  let result = guess - tzOffsetMs(new Date(guess), timeZone);
  // Segunda pasada por si el desfase cambia ese día (horario de verano).
  result = guess - tzOffsetMs(new Date(result), timeZone);
  return new Date(result);
}

/** Fecha local 'YYYY-MM-DD' de un instante en la zona dada. */
export function toZonedDateString(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

export function parseDateString(value: string): { year: number; month: number; day: number } {
  const m = DATE_RE.exec(value);
  if (!m) throw new Error(`Fecha inválida: ${value}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

/** Suma días a una fecha 'YYYY-MM-DD' (aritmética de calendario, sin zonas). */
export function addDays(dateString: string, days: number): string {
  const { year, month, day } = parseDateString(dateString);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function addMonths(dateString: string, months: number): string {
  const { year, month, day } = parseDateString(dateString);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

/** Convierte 'YYYY-MM-DD' al Date que Prisma espera para columnas @db.Date. */
export function dateOnly(value: string): Date {
  const { year, month, day } = parseDateString(value);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Convierte un Date de columna @db.Date a 'YYYY-MM-DD'. */
export function dateOnlyToString(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/**
 * Rango UTC [gte, lt) para un periodo de días locales, ambos inclusivos.
 * from = '2026-10-01', to = '2026-10-31' -> desde el 1 a las 00:00 hasta el 1 de nov a las 00:00 locales.
 */
export function zonedRange(from: string, to: string, timeZone: string): { gte: Date; lt: Date } {
  const f = parseDateString(from);
  const t = parseDateString(addDays(to, 1));
  return {
    gte: zonedMidnightToUtc(f.year, f.month, f.day, timeZone),
    lt: zonedMidnightToUtc(t.year, t.month, t.day, timeZone),
  };
}

/** Primer y último día del mes local que contiene `instant`. */
export function zonedMonthBounds(instant: Date, timeZone: string): { from: string; to: string } {
  const today = toZonedDateString(instant, timeZone);
  const { year, month } = parseDateString(today);
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  const to = addDays(addMonths(from, 1), -1);
  return { from, to };
}
