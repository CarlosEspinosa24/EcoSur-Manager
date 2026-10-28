import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { formatMoney } from '../src/common/money/money.js';
import { createCustomer, createTestApp, RUN, TestContext } from './helpers.js';

interface Answer {
  intent: string | null;
  title: string;
  period: { from: string; to: string; label: string } | null;
  summary: string;
  facts: { label: string; value: string }[];
  items: {
    title: string;
    subtitle?: string;
    value?: string;
    link?: { kind: string; id: string };
  }[];
  note?: string;
}

/**
 * El asistente no calcula nada propio: sus cifras deben coincidir con los reportes del mismo periodo.
 * Por eso aquí se compara contra los reportes en vez de esperar totales fijos (la base de pruebas
 * acumula datos de otras corridas).
 */
describe('Asistente de preguntas rápidas (e2e)', () => {
  let ctx: TestContext;
  let customer: { id: string; name: string };
  let today: string;

  const ask = async (q: string) =>
    (await ctx.api.get(`/assistant/answer?q=${encodeURIComponent(q)}`).expect(200)).body as Answer;
  const fact = (a: Answer, label: string) => a.facts.find((f) => f.label === label)?.value;

  beforeAll(async () => {
    ctx = await createTestApp();
    customer = await createCustomer(ctx, { name: `Asistente ${RUN}` });
    today = (await ctx.api.get('/dashboard').expect(200)).body.period.today;
    // Venta de hoy a crédito: el cliente queda con saldo.
    await ctx.api
      .post('/sales', {
        customerId: customer.id,
        clientRequestId: randomUUID(),
        items: [
          {
            itemType: 'PRODUCT',
            description: `Minisplit ${RUN}`,
            quantity: '1',
            unitPrice: '8500',
            taxRateId: null,
          },
        ],
      })
      .expect(201);
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  it('exige sesión y una pregunta válida', async () => {
    await request(ctx.app.getHttpServer()).get('/api/v1/assistant/answer?q=ventas').expect(401);
    const short = await ctx.api.get('/assistant/answer?q=a').expect(400);
    expect(JSON.stringify(short.body)).toContain('al menos 2 caracteres');
  });

  it('responde ventas de hoy igual que el reporte, con enlace a la venta', async () => {
    const a = await ask('¿Cuánto vendí hoy?');
    const report = (await ctx.api.get(`/reports/sales?from=${today}&to=${today}`).expect(200)).body;
    expect(a.intent).toBe('sales');
    expect(a.period).toEqual({ from: today, to: today, label: 'hoy' });
    expect(fact(a, 'Total vendido')).toBe(formatMoney(report.totals.total));
    expect(a.summary).toContain(formatMoney(report.totals.total));
    const mine = a.items.find((i) => i.title.endsWith(customer.name));
    expect(mine?.link?.kind).toBe('sale');
    expect(mine?.subtitle).toContain(`debe ${formatMoney('8500')}`);
  });

  it('lista a quién le deben, con enlace al cliente', async () => {
    const a = await ask('¿Quién me debe?');
    const report = (await ctx.api.get('/reports/receivables').expect(200)).body;
    expect(a.intent).toBe('receivables');
    expect(a.period).toBeNull();
    expect(a.summary).toContain(formatMoney(report.totals.balance));
    // Solo se muestran los 10 saldos más altos: 8,500 puede quedar fuera si hay muchos datos.
    const top = report.customers
      .slice(0, 10)
      .map((c: { customer: { id: string } }) => c.customer.id);
    expect(a.items.map((i) => i.link?.id)).toEqual(top);
  });

  it('utilidad y flujo coinciden con los reportes del mes', async () => {
    const profit = await ask('¿cuánto gané este mes?');
    const p = (await ctx.api.get('/reports/profit').expect(200)).body;
    expect(profit.intent).toBe('profit');
    expect(fact(profit, 'Utilidad neta')).toBe(formatMoney(p.netProfit));
    expect(fact(profit, 'Ventas sin impuestos')).toBe(formatMoney(p.sales.revenue));

    const flow = await ask('flujo de efectivo del mes pasado');
    const f = (
      await ctx.api
        .get(`/reports/cash-flow?from=${flow.period!.from}&to=${flow.period!.to}`)
        .expect(200)
    ).body;
    expect(flow.intent).toBe('cashFlow');
    expect(flow.period?.label).toBe('el mes pasado');
    expect(fact(flow, 'Neto')).toBe(formatMoney(f.totals.net));
  });

  it('cuenta una orden de servicio nueva entre las abiertas', async () => {
    const before = await ask('¿Qué órdenes tengo pendientes?');
    await ctx.api
      .post('/service-orders', {
        customerId: customer.id,
        type: 'MAINTENANCE',
        description: `Mantenimiento ${RUN}`,
      })
      .expect(201);
    const after = await ask('¿Qué órdenes tengo pendientes?');
    const open = (a: Answer) => Number(/(\d+) (orden|órdenes)/.exec(a.summary)?.[1] ?? 0);
    expect(after.intent).toBe('serviceOrders');
    expect(open(after)).toBe(open(before) + 1);
  });

  it('gastos, cotizaciones, lo más vendido, garantías y resumen responden', async () => {
    expect((await ask('¿Cuánto gasté en marzo?')).period?.label).toMatch(/^en marzo de \d{4}$/);
    expect((await ask('cotizaciones')).intent).toBe('quotes');
    const top = await ask('lo más vendido hoy');
    expect(top.intent).toBe('topItems');
    expect(top.items.some((i) => i.title === `Minisplit ${RUN}`)).toBe(true);
    expect((await ask('garantías por vencer')).intent).toBe('warranties');
    const summary = await ask('resumen');
    expect(summary.intent).toBe('summary');
    expect(summary.facts.length).toBeGreaterThan(5);
  });

  it('si no entiende, lo dice sin fallar', async () => {
    const a = await ask('¿va a llover mañana?');
    expect(a.intent).toBeNull();
    expect(a.title).toBe('No entendí la pregunta');
  });
});
