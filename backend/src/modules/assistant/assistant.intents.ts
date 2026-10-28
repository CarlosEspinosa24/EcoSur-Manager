import { addDays, addMonths, parseDateString } from '../../common/dates/business-time.js';

/**
 * Asistente sin IA: reconoce la pregunta por palabras clave (sin modelos de lenguaje, sin internet y
 * sin costo). Cada intención corresponde a un cálculo que ya existe en los reportes.
 */
export const INTENTS = [
  'summary',
  'sales',
  'collected',
  'receivables',
  'expenses',
  'profit',
  'cashFlow',
  'topItems',
  'quotes',
  'serviceOrders',
  'warranties',
] as const;
export type Intent = (typeof INTENTS)[number];

export interface AssistantPeriod {
  from: string;
  to: string;
  /** Texto para la respuesta: "este mes", "hoy", "en marzo de 2026"… */
  label: string;
}

/** Minúsculas, sin acentos ni signos y con espacios simples ("¿Cuánto vendí?" → "cuanto vendi"). */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Reglas en orden: gana la primera que coincide. El orden resuelve las ambigüedades
 * ("por cobrar" antes que "cobré", "más vendido" antes que "vendí", "flujo" antes que "gasto").
 */
const RULES: [Intent, RegExp][] = [
  [
    'receivables',
    /\b(me deben|nos deben|debe|deben|adeud\w*|por cobrar|saldos?|deudor\w*|pendientes? de (pago|cobro)|(cobros?|pagos?) pendientes?)\b/,
  ],
  ['profit', /\b(utilidad\w*|ganancia\w*|gane|ganamos|gano|ganado|margen\w*|rentab\w*)\b/],
  ['cashFlow', /\b(flujo|entradas y salidas|entro y salio)\b/],
  ['topItems', /\b(mas vendid\w*|mejor\w* vendid\w*|mas se vend\w*|lo que mas|top)\b/],
  ['expenses', /\b(gast\w*|egreso\w*|pague|pagamos|compre|compramos)\b/],
  ['collected', /\b(cobr\w*|ingreso\w*|me pagaron|nos pagaron|pagos|recibi\w*|entro)\b/],
  ['sales', /\b(vend\w*|venta\w*)\b/],
  ['quotes', /\b(cotiza\w*|presupuesto\w*)\b/],
  ['warranties', /\b(garantia\w*)\b/],
  [
    'serviceOrders',
    /\b(orden\w*|servicio\w*|instalac\w*|instalar|mantenimiento\w*|reparac\w*|agenda\w*|visita\w*|pendiente\w*|trabajo\w*)\b/,
  ],
  ['summary', /\b(resumen|como vamos|como va|como estamos|como me va|general|todo)\b/],
];

export function detectIntent(text: string): Intent | null {
  const t = normalize(text);
  for (const [intent, re] of RULES) if (re.test(t)) return intent;
  return null;
}

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const monthRange = (year: number, month: number) => {
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  return { from, to: addDays(addMonths(from, 1), -1) };
};

/** Lunes de la semana de `day` (semanas de lunes a domingo). */
const monday = (day: string) => {
  const { year, month, day: d } = parseDateString(day);
  const weekday = new Date(Date.UTC(year, month - 1, d)).getUTCDay(); // 0 = domingo
  return addDays(day, -((weekday + 6) % 7));
};

/**
 * Periodo mencionado en la pregunta, relativo a `today` (fecha local del negocio). Sin mención, el mes
 * actual. Un mes sin año ("en marzo") es el más reciente: si aún no llega este año, el del año pasado.
 */
export function detectPeriod(text: string, today: string): AssistantPeriod {
  const t = normalize(text);
  const { year, month } = parseDateString(today);

  if (/\bhoy\b/.test(t)) return { from: today, to: today, label: 'hoy' };
  if (/\bayer\b/.test(t)) {
    const d = addDays(today, -1);
    return { from: d, to: d, label: 'ayer' };
  }
  if (/\bsemana (pasada|anterior)\b/.test(t)) {
    const from = addDays(monday(today), -7);
    return { from, to: addDays(from, 6), label: 'la semana pasada' };
  }
  if (/\b(esta|la) semana\b/.test(t)) {
    const from = monday(today);
    return { from, to: addDays(from, 6), label: 'esta semana' };
  }
  if (/\bmes (pasado|anterior)\b/.test(t)) {
    const prev = parseDateString(addMonths(`${year}-${String(month).padStart(2, '0')}-01`, -1));
    return { ...monthRange(prev.year, prev.month), label: 'el mes pasado' };
  }
  if (/\bano (pasado|anterior)\b/.test(t)) {
    return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31`, label: `en ${year - 1}` };
  }
  if (/\b(este|el|del|en el) ano\b/.test(t)) {
    return { from: `${year}-01-01`, to: `${year}-12-31`, label: `en ${year}` };
  }
  const named = MONTHS.findIndex((m) => new RegExp(`\\b${m}\\b`).test(t));
  if (named >= 0 || /\bsetiembre\b/.test(t)) {
    const m = named >= 0 ? named + 1 : 9;
    const explicitYear = /\b(20\d{2})\b/.exec(t);
    const y = explicitYear ? Number(explicitYear[1]) : m > month ? year - 1 : year;
    return { ...monthRange(y, m), label: `en ${MONTHS[m - 1]} de ${y}` };
  }
  return { ...monthRange(year, month), label: 'este mes' };
}
