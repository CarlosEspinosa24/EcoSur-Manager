import { randomUUID } from 'node:crypto';
import { createCustomer, createItem, createTestApp, RUN, TestContext } from './helpers.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * Día pasado único por ejecución (1950-1977), distinto del rango que usa reports.e2e-spec (1990-2017),
 * para que los totales de este archivo sean exactos aunque la base de pruebas acumule datos.
 */
function uniquePastDay(baseYear = 1950) {
  const base = Date.UTC(baseYear, 0, 1);
  const offset = Math.floor(Date.now() / 1000) % 10_000;
  return new Date(base + offset * 86_400_000).toISOString().slice(0, 10);
}

interface Category {
  id: string;
  name: string;
  isMerchandise: boolean;
  isActive: boolean;
}

describe('Gastos, utilidad y flujo de efectivo (e2e)', () => {
  let ctx: TestContext;
  let customerId: string;
  let cashId: string;
  let categories: Category[];
  const day = uniquePastDay(); // solo para los reportes de periodo
  const otherDay = uniquePastDay(1920); // para el resto de las pruebas

  const category = (name: string) => categories.find((c) => c.name === name)!.id;
  const fuel = () => category('Combustible y transporte');
  const merchandise = () => category('Compra de equipos para venta');

  const expense = (body: object) =>
    ctx.api.post('/expenses', {
      clientRequestId: randomUUID(),
      categoryId: fuel(),
      description: `Gasolina ${RUN}`,
      amount: '100',
      expenseDate: otherDay,
      ...body,
    });

  beforeAll(async () => {
    ctx = await createTestApp();
    customerId = (await createCustomer(ctx)).id;
    cashId = (await ctx.api.get('/settings/payment-methods').expect(200)).body[0].id;
    categories = (await ctx.api.get('/settings/expense-categories').expect(200)).body;
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  describe('Categorías', () => {
    it('incluye las categorías iniciales y distingue la compra de mercancía', () => {
      expect(categories.length).toBeGreaterThanOrEqual(12);
      expect(categories.find((c) => c.name === 'Compra de equipos para venta')?.isMerchandise).toBe(
        true,
      );
      expect(categories.find((c) => c.name === 'Combustible y transporte')?.isMerchandise).toBe(
        false,
      );
    });

    it('crea, rechaza nombres repetidos y desactiva categorías', async () => {
      const name = `Papelería ${RUN}`;
      const c = await ctx.api.post('/settings/expense-categories', { name }).expect(201);
      expect(c.body.isMerchandise).toBe(false);

      const dup = await ctx.api
        .post('/settings/expense-categories', { name: name.toUpperCase() })
        .expect(409);
      expect(dup.body.code).toBe('EXPENSE_CATEGORY_EXISTS');

      await ctx.api
        .patch(`/settings/expense-categories/${c.body.id}`, { isActive: false })
        .expect(200);
      const active = (await ctx.api.get('/settings/expense-categories').expect(200))
        .body as Category[];
      expect(active.some((x) => x.id === c.body.id)).toBe(false);
      const all = (
        await ctx.api.get('/settings/expense-categories?includeInactive=true').expect(200)
      ).body as Category[];
      expect(all.some((x) => x.id === c.body.id)).toBe(true);

      const rejected = await expense({ categoryId: c.body.id }).expect(400);
      expect(rejected.body.code).toBe('EXPENSE_CATEGORY_INVALID');
    });
  });

  describe('Registro', () => {
    it('registra un gasto con folio GTO y copia el nombre del método de pago', async () => {
      const res = await expense({
        amount: '350.5',
        paymentMethodId: cashId,
        supplier: 'Gasolinera Sur',
        reference: 'T-123',
      }).expect(201);
      expect(res.body.folio).toMatch(/^GTO-\d{4}-\d{4,}$/);
      expect(res.body.folio.slice(4, 8)).toBe(otherDay.slice(0, 4));
      expect(res.body.amount).toBe('350.5');
      expect(res.body.expenseDate.slice(0, 10)).toBe(otherDay);
      expect(res.body.methodName).toBe('Efectivo');
      expect(res.body.category.name).toBe('Combustible y transporte');
      expect(res.body.status).toBe('VALID');
    });

    it('es idempotente y detecta un identificador reutilizado con otros datos', async () => {
      const clientRequestId = randomUUID();
      const a = await expense({ clientRequestId, amount: '80' }).expect(201);
      const b = await expense({ clientRequestId, amount: '80' }).expect(201);
      expect(b.body.id).toBe(a.body.id);
      const reused = await expense({ clientRequestId, amount: '81' }).expect(409);
      expect(reused.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    });

    it('valida importe, fecha, descripción y vínculos', async () => {
      expect((await expense({ amount: '0' }).expect(400)).body.code).toBe('INVALID_AMOUNT');
      expect((await expense({ expenseDate: '2999-01-01' }).expect(400)).body.code).toBe(
        'INVALID_DATE',
      );
      await expense({ description: '   ' }).expect(400);
      await expense({ amount: '10.555' }).expect(400);
      await expense({ saleId: randomUUID() }).expect(404);
    });

    it('sin fecha usa el día de hoy', async () => {
      const res = await expense({ expenseDate: undefined }).expect(201);
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(
        new Date(),
      );
      expect(res.body.expenseDate.slice(0, 10)).toBe(today);
      await ctx.api.post(`/expenses/${res.body.id}/cancel`, { reason: 'Limpieza de prueba' });
    });
  });

  describe('Corrección y cancelación', () => {
    it('corrige un gasto y deja el cambio en la bitácora', async () => {
      const e = await expense({ amount: '120' }).expect(201);
      const upd = await ctx.api
        .patch(`/expenses/${e.body.id}`, { amount: '125.00', description: 'Gasolina corregida' })
        .expect(200);
      expect(upd.body.amount).toBe('125');
      expect(upd.body.description).toBe('Gasolina corregida');

      const history = (await ctx.api.get(`/expenses/${e.body.id}/history`).expect(200)).body as {
        action: string;
        data: { changes?: Record<string, { from: string; to: string }> };
      }[];
      const updated = history.find((h) => h.action === 'UPDATED');
      expect(updated?.data.changes?.amount).toEqual({ from: '120.00', to: '125.00' });

      // Sin cambios reales no se registra otra entrada.
      await ctx.api.patch(`/expenses/${e.body.id}`, { amount: '125' }).expect(200);
      const again = (await ctx.api.get(`/expenses/${e.body.id}/history`).expect(200)).body as {
        action: string;
      }[];
      expect(again.filter((h) => h.action === 'UPDATED')).toHaveLength(1);
    });

    it('cancela una sola vez y un gasto cancelado ya no se modifica', async () => {
      const e = await expense({ amount: '60' }).expect(201);
      await ctx.api.post(`/expenses/${e.body.id}/cancel`, { reason: 'Duplicado' }).expect(201);
      const twice = await ctx.api
        .post(`/expenses/${e.body.id}/cancel`, { reason: 'Duplicado' })
        .expect(409);
      expect(twice.body.code).toBe('EXPENSE_ALREADY_CANCELLED');
      const upd = await ctx.api.patch(`/expenses/${e.body.id}`, { amount: '61' }).expect(409);
      expect(upd.body.code).toBe('EXPENSE_CANCELLED');
      const detail = await ctx.api.get(`/expenses/${e.body.id}`).expect(200);
      expect(detail.body.status).toBe('CANCELLED');
      expect(detail.body.cancelReason).toBe('Duplicado');
    });

    it('adjunta, reemplaza y quita la foto del comprobante', async () => {
      const e = await expense({}).expect(201);
      const withReceipt = await ctx.api
        .post(`/expenses/${e.body.id}/receipt`)
        .attach('file', PNG, 'ticket.png')
        .expect(201);
      expect(withReceipt.body.receiptPath).toMatch(/^expense-receipts\//);
      const img = await ctx.api.get(`/expenses/${e.body.id}/receipt`).expect(200);
      expect(img.headers['content-type']).toContain('image/png');

      const bad = await ctx.api
        .post(`/expenses/${e.body.id}/receipt`)
        .attach('file', Buffer.from('no es imagen'), 'x.png')
        .expect(400);
      expect(bad.body.code).toBe('INVALID_FILE_TYPE');

      await ctx.api.delete(`/expenses/${e.body.id}/receipt`).expect(204);
      await ctx.api.get(`/expenses/${e.body.id}/receipt`).expect(404);
    });
  });

  describe('Utilidad y flujo de efectivo del periodo', () => {
    let saleId: string;
    let itemId: string;

    beforeAll(async () => {
      // Equipo de catálogo: precio 1,000 y costo 600.
      itemId = (await createItem(ctx, { salePrice: '1000.00', cost: '600.00' })).id;
      const sale = await ctx.api
        .post('/sales', {
          customerId,
          clientRequestId: randomUUID(),
          saleDate: `${day}T18:00:00.000Z`,
          items: [
            { catalogItemId: itemId, quantity: '2', taxRateId: null },
            {
              itemType: 'SERVICE',
              description: 'Instalación',
              quantity: '1',
              unitPrice: '500',
              taxRateId: null,
            },
            {
              itemType: 'PRODUCT',
              description: 'Soporte sin costo registrado',
              quantity: '1',
              unitPrice: '300',
              taxRateId: null,
            },
          ],
        })
        .expect(201);
      saleId = sale.body.id;
      expect(sale.body.total).toBe('2800');
      expect(sale.body.items[0].unitCost).toBe('600');

      // Cambiar el costo del catálogo después no altera la utilidad de la venta ya registrada.
      await ctx.api.patch(`/catalog/items/${itemId}`, { cost: '900.00' }).expect(200);

      await ctx.api
        .post('/payments', {
          saleId,
          amount: '1000',
          paymentMethodId: cashId,
          clientRequestId: randomUUID(),
          paidAt: `${day}T19:00:00.000Z`,
        })
        .expect(201);

      // Gastos del día: 200 operación (efectivo), 1,000 compra de mercancía, 100 ligado a la venta,
      // 999 cancelado (no cuenta) y 50 ligado a una orden de servicio de la venta.
      const onDay = (body: object) => expense({ expenseDate: day, ...body });
      await onDay({ amount: '200', paymentMethodId: cashId }).expect(201);
      await onDay({ amount: '1000', categoryId: merchandise(), description: 'Minisplit' }).expect(
        201,
      );
      await onDay({ amount: '100', saleId, description: 'Viáticos instalación' }).expect(201);
      const cancelled = await onDay({ amount: '999' }).expect(201);
      await ctx.api
        .post(`/expenses/${cancelled.body.id}/cancel`, { reason: 'Capturado por error' })
        .expect(201);
      const order = await ctx.api
        .post('/service-orders', {
          customerId,
          saleId,
          type: 'INSTALLATION',
          description: 'Instalación del equipo vendido',
        })
        .expect(201);
      await onDay({
        amount: '50',
        serviceOrderId: order.body.id,
        description: `Taquetes ${RUN}`,
      }).expect(201);
    });

    it('calcula la utilidad con el costo del momento de la venta', async () => {
      const r = (await ctx.api.get(`/reports/profit?from=${day}&to=${day}`).expect(200)).body;
      expect(r.sales.count).toBe(1);
      expect(r.sales.revenue).toBe('2800.00');
      expect(r.costOfSales.total).toBe('1200.00');
      expect(r.costOfSales.productsWithoutCost).toBe(1);
      expect(r.costOfSales.servicesWithoutCost).toBe(1);
      expect(r.costOfSales.revenueWithoutCost).toBe('300.00');
      expect(r.grossProfit).toBe('1600.00');
      expect(r.expenses.operating).toBe('350.00');
      expect(r.expenses.merchandisePurchases).toBe('1000.00');
      expect(r.netProfit).toBe('1250.00');
      expect(r.netMargin).toBe(44.6);
      expect(r.grossMargin).toBe(57.1);
    });

    it('resume los gastos por categoría y método', async () => {
      const r = (await ctx.api.get(`/reports/expenses?from=${day}&to=${day}`).expect(200)).body;
      expect(r.totals).toEqual({
        count: 4,
        total: '1350.00',
        operating: '350.00',
        merchandise: '1000.00',
      });
      expect(r.items).toEqual([{ period: day, count: 4, total: '1350.00' }]);
      expect(r.byMethod).toEqual(
        expect.arrayContaining([
          { method: 'Efectivo', count: 1, total: '200.00' },
          { method: 'Sin indicar', count: 3, total: '1150.00' },
        ]),
      );
    });

    it('exporta los gastos en CSV, un renglón por gasto válido', async () => {
      const res = await ctx.api
        .get(`/reports/expenses?from=${day}&to=${day}&format=csv`)
        .buffer(true)
        .expect(200);
      expect(res.headers['content-type']).toContain('text/csv');
      // trimStart() también quita el BOM inicial (U+FEFF cuenta como espacio en JavaScript).
      const lines = res.text.trimStart().split('\r\n');
      expect(lines[0]).toBe(
        'Fecha,Folio,Categoría,Descripción,Proveedor,Método,Referencia,Importe,Venta,Orden de servicio',
      );
      expect(lines).toHaveLength(5);
    });

    it('calcula el flujo de efectivo con entradas y salidas', async () => {
      const r = (await ctx.api.get(`/reports/cash-flow?from=${day}&to=${day}`).expect(200)).body;
      expect(r.totals).toEqual({ inflow: '1000.00', outflow: '1350.00', net: '-350.00' });
      expect(r.items).toEqual([
        {
          period: day,
          inflow: '1000.00',
          outflow: '1350.00',
          net: '-350.00',
          cumulative: '-350.00',
        },
      ]);
      expect(r.byMethod).toEqual(
        expect.arrayContaining([
          { method: 'Efectivo', inflow: '1000.00', outflow: '200.00', net: '800.00' },
          { method: 'Sin indicar', inflow: '0.00', outflow: '1150.00', net: '-1150.00' },
        ]),
      );
    });

    it('muestra los gastos del periodo y el flujo neto en el dashboard', async () => {
      const d = (await ctx.api.get(`/dashboard?from=${day}&to=${day}`).expect(200)).body;
      expect(d.expenses.period).toEqual({ count: 4, total: '1350.00' });
      expect(d.netCashFlow).toBe('-350.00');
    });

    it('calcula la utilidad de la venta con sus gastos ligados', async () => {
      const r = (await ctx.api.get(`/sales/${saleId}/profit`).expect(200)).body;
      expect(r.revenue).toBe('2800.00');
      expect(r.cost).toBe('1200.00');
      expect(r.productsWithoutCost).toBe(1);
      expect(r.expenses.operating).toBe('150.00');
      expect(r.expenses.items).toHaveLength(2);
      expect(r.profit).toBe('1450.00');
      expect(r.margin).toBe(51.8);
    });

    it('filtra la lista por venta y suma solo los gastos válidos', async () => {
      const bySale = (await ctx.api.get(`/expenses?saleId=${saleId}`).expect(200)).body;
      expect(bySale.total).toBe(1);
      expect(bySale.totalAmount).toBe('100.00');

      const ofDay = (await ctx.api.get(`/expenses?from=${day}&to=${day}&pageSize=100`).expect(200))
        .body;
      expect(ofDay.total).toBe(5); // incluye el cancelado en la lista…
      expect(ofDay.totalAmount).toBe('1350.00'); // …pero no en la suma

      const cancelled = (
        await ctx.api.get(`/expenses?from=${day}&to=${day}&status=CANCELLED`).expect(200)
      ).body;
      expect(cancelled.total).toBe(1);
      expect(cancelled.totalAmount).toBe('999.00');
    });

    it('encuentra gastos en la búsqueda global', async () => {
      const r = (
        await ctx.api.get(`/search?q=${encodeURIComponent(`Taquetes ${RUN}`)}`).expect(200)
      ).body;
      expect(
        r.expenses.some((e: { description: string }) => e.description === `Taquetes ${RUN}`),
      ).toBe(true);
    });
  });
});
