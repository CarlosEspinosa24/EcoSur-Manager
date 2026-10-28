import { detectIntent, detectPeriod, normalize } from './assistant.intents.js';

describe('normalize', () => {
  it('quita acentos, signos y mayúsculas', () => {
    expect(normalize('¿Cuánto VENDÍ este año?')).toBe('cuanto vendi este ano');
  });
});

describe('detectIntent', () => {
  it.each([
    ['¿Cuánto vendí este mes?', 'sales'],
    ['ventas de hoy', 'sales'],
    ['¿Cuánto cobré la semana pasada?', 'collected'],
    ['¿cuánto me pagaron ayer?', 'collected'],
    ['¿Quién me debe?', 'receivables'],
    ['saldos por cobrar', 'receivables'],
    ['ventas pendientes de pago', 'receivables'],
    ['cobros pendientes', 'receivables'],
    ['¿Cuánto gasté en marzo?', 'expenses'],
    ['¿cuánto gané este mes?', 'profit'],
    ['utilidad del año', 'profit'],
    ['flujo de efectivo', 'cashFlow'],
    ['¿cuánto entró y salió?', 'cashFlow'],
    ['¿qué es lo más vendido?', 'topItems'],
    ['servicios más vendidos', 'topItems'],
    ['cotizaciones pendientes', 'quotes'],
    ['¿qué garantías vencen?', 'warranties'],
    ['¿qué instalaciones tengo pendientes?', 'serviceOrders'],
    ['órdenes de servicio', 'serviceOrders'],
    ['resumen del mes', 'summary'],
    ['¿cómo vamos?', 'summary'],
  ])('"%s" → %s', (question, intent) => {
    expect(detectIntent(question)).toBe(intent);
  });

  it('devuelve null si no reconoce la pregunta', () => {
    expect(detectIntent('¿qué clima hace?')).toBeNull();
  });
});

describe('detectPeriod', () => {
  // Miércoles 28 de octubre de 2026.
  const today = '2026-10-28';

  it.each([
    ['ventas', '2026-10-01', '2026-10-31', 'este mes'],
    ['ventas de hoy', '2026-10-28', '2026-10-28', 'hoy'],
    ['ventas de ayer', '2026-10-27', '2026-10-27', 'ayer'],
    ['ventas de esta semana', '2026-10-26', '2026-11-01', 'esta semana'],
    ['ventas de la semana pasada', '2026-10-19', '2026-10-25', 'la semana pasada'],
    ['ventas del mes pasado', '2026-09-01', '2026-09-30', 'el mes pasado'],
    ['ventas de este año', '2026-01-01', '2026-12-31', 'en 2026'],
    ['ventas del año pasado', '2025-01-01', '2025-12-31', 'en 2025'],
    ['ventas de marzo', '2026-03-01', '2026-03-31', 'en marzo de 2026'],
    ['ventas de diciembre', '2025-12-01', '2025-12-31', 'en diciembre de 2025'],
    ['ventas de febrero 2024', '2024-02-01', '2024-02-29', 'en febrero de 2024'],
  ])('"%s" → %s a %s', (question, from, to, label) => {
    expect(detectPeriod(question, today)).toEqual({ from, to, label });
  });

  it('la semana empieza en lunes también si hoy es domingo', () => {
    expect(detectPeriod('esta semana', '2026-11-01')).toMatchObject({
      from: '2026-10-26',
      to: '2026-11-01',
    });
  });

  it('el mes pasado de enero es diciembre del año anterior', () => {
    expect(detectPeriod('mes pasado', '2026-01-15')).toMatchObject({
      from: '2025-12-01',
      to: '2025-12-31',
    });
  });
});
