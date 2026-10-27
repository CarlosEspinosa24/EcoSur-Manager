import { randomUUID } from 'node:crypto';
import { createCustomer, createTestApp, RUN, TestContext } from './helpers.js';

/** Día pasado único por ejecución, para que los totales del reporte sean exactos. */
function uniquePastDay() {
  const base = Date.UTC(1990, 0, 1);
  const offset = Math.floor(Date.now() / 1000) % 10_000; // ~27 años de días posibles
  return new Date(base + offset * 86_400_000).toISOString().slice(0, 10);
}

describe('Dashboard, reportes y búsqueda (e2e)', () => {
  let ctx: TestContext;
  let customer: { id: string; name: string };
  let methodId: string;
  const day = uniquePastDay();
  // 12:00 hora de CDMX = 18:00 UTC
  const at = (hh: string) => `${day}T${hh}:00:00.000Z`;

  const sale = async (unitPrice: string, saleDate: string) =>
    (
      await ctx.api
        .post('/sales', {
          customerId: customer.id,
          clientRequestId: randomUUID(),
          saleDate,
          items: [
            {
              itemType: 'PRODUCT',
              description: `Equipo ${RUN}`,
              quantity: '1',
              unitPrice,
              taxRateId: null,
            },
          ],
        })
        .expect(201)
    ).body;

  const pay = (saleId: string, amount: string, paidAt?: string) =>
    ctx.api
      .post('/payments', {
        saleId,
        amount,
        paymentMethodId: methodId,
        clientRequestId: randomUUID(),
        paidAt,
      })
      .expect(201);

  beforeAll(async () => {
    ctx = await createTestApp();
    customer = await createCustomer(ctx, { name: `Reportes ${RUN}` });
    methodId = (await ctx.api.get('/settings/payment-methods').expect(200)).body[0].id;
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  it('distingue lo vendido de lo cobrado en el periodo', async () => {
    // Venta A: 10,000 a crédito (sin pagos). Venta B: 2,500 con anticipo de 1,000.
    await sale('10000', at('18'));
    const b = await sale('2500', at('19'));
    await pay(b.id, '1000', at('20'));
    // Venta cancelada: no debe sumar.
    const c = await sale('999', at('21'));
    await ctx.api.post(`/sales/${c.id}/cancel`, { reason: 'Error de captura' }).expect(201);

    const salesReport = await ctx.api.get(`/reports/sales?from=${day}&to=${day}`).expect(200);
    expect(salesReport.body.totals).toEqual({
      count: 2,
      total: '12500.00',
      pendingBalance: '11500.00',
    });
    expect(salesReport.body.cancelled.count).toBe(1);
    expect(salesReport.body.items[0].period).toBe(day);

    const income = await ctx.api.get(`/reports/income?from=${day}&to=${day}`).expect(200);
    expect(income.body.totals).toEqual({ count: 1, total: '1000.00' });
    expect(income.body.byMethod).toHaveLength(1);
  });

  it('agrupa correctamente por día local (zona horaria del negocio)', async () => {
    // 04:30 UTC del día siguiente sigue siendo el mismo día en CDMX: 22:30 local (UTC−6)
    // o 23:30 en fechas históricas con horario de verano (UTC−5, vigente en México hasta 2022).
    const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    await sale('100', `${next}T04:30:00.000Z`);
    const r = await ctx.api.get(`/reports/sales?from=${day}&to=${day}`).expect(200);
    expect(r.body.totals.total).toBe('12600.00');
  });

  it('exporta CSV con encabezados en español', async () => {
    const res = await ctx.api.get(`/reports/sales?from=${day}&to=${day}&format=csv`).expect(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('Periodo,Ventas,Total vendido,Saldo pendiente');
    expect(res.text).toContain(`${day},3,12600.00`);
  });

  it('el CSV de saldos neutraliza fórmulas sin alterar teléfonos ni importes', async () => {
    const phone = `+52 55 ${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
    const evil = await createCustomer(ctx, { name: `=HYPERLINK("http://ejemplo.invalid";"${RUN}")`, phone });
    await ctx.api
      .post('/sales', {
        customerId: evil.id,
        clientRequestId: randomUUID(),
        items: [{ itemType: 'SERVICE', description: 'Revisión', quantity: '1', unitPrice: '750', taxRateId: null }],
      })
      .expect(201);

    const res = await ctx.api.get('/reports/receivables?format=csv').expect(200);
    const row = res.text.split('\r\n').find((l) => l.includes(RUN) && l.includes('HYPERLINK'));
    expect(row).toBeDefined();
    // Nombre y teléfono empiezan con apóstrofo (texto para Excel); el nombre va entre comillas por sus comillas internas.
    expect(row).toContain(`"'=HYPERLINK(""http://ejemplo.invalid"";""${RUN}"")"`);
    expect(row).toContain(`,'${phone},`);
    expect(row).toMatch(/,750\.00,750\.00$/); // importes intactos
  });

  it('reporta productos más vendidos y saldos por cliente', async () => {
    const top = await ctx.api.get(`/reports/top-items?from=${day}&to=${day}`).expect(200);
    expect(top.body.items[0]).toMatchObject({
      description: `Equipo ${RUN}`,
      quantity: '3',
      revenue: '12600.00',
    });

    const rec = await ctx.api.get('/reports/receivables').expect(200);
    const mine = rec.body.customers.find(
      (c: { customer: { id: string } }) => c.customer.id === customer.id,
    );
    expect(mine).toMatchObject({ salesCount: 3, balance: '11600.00' });
  });

  it('rechaza periodos invertidos', async () => {
    await ctx.api.get('/reports/sales?from=2026-12-01&to=2026-01-01').expect(400);
  });

  it('el dashboard refleja ventas y cobros de hoy por separado', async () => {
    const before = (await ctx.api.get('/dashboard').expect(200)).body;
    const s = await sale('3000', new Date().toISOString());
    await pay(s.id, '500');
    const after = (await ctx.api.get('/dashboard').expect(200)).body;

    const diff = (a: string, b: string) => (Number(a) - Number(b)).toFixed(2);
    expect(diff(after.sales.today.total, before.sales.today.total)).toBe('3000.00');
    expect(diff(after.collected.today.total, before.collected.today.total)).toBe('500.00');
    expect(diff(after.receivables.balance, before.receivables.balance)).toBe('2500.00');
    expect(after.quotes).toHaveProperty('pending');
    expect(after.services).toHaveProperty('upcoming');
    expect(after.warranties).toHaveProperty('expiringIn30Days');
  });

  it('reporta cotizaciones por estado y órdenes de servicio', async () => {
    const q = await ctx.api.get('/reports/quotes').expect(200);
    expect(q.body.totals).toHaveProperty('conversionRate');
    const so = await ctx.api.get('/reports/service-orders').expect(200);
    expect(so.body.totals).toHaveProperty('open');
  });

  it('busca globalmente e incluye la ruta del PDF', async () => {
    const res = await ctx.api.get(`/search?q=${encodeURIComponent(`Reportes ${RUN}`)}`).expect(200);
    expect(res.body.customers[0].id).toBe(customer.id);
    expect(res.body.sales.length).toBeGreaterThan(0);
    expect(res.body.sales[0].pdfPath).toMatch(/^\/sales\/.+\/pdf$/);
    await ctx.api.get('/search?q=a').expect(400);
  });
});
