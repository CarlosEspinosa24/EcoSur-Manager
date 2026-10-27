import { randomUUID } from 'node:crypto';
import { createCustomer, createTestApp, TestContext } from './helpers.js';

describe('Ventas y pagos (e2e)', () => {
  let ctx: TestContext;
  let customerId: string;
  let methodId: string;

  const pdfOf = (path: string) =>
    ctx.api
      .get(path)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });

  /** Crea una cotización aceptada con total 10,000.00 */
  async function acceptedQuote() {
    const q = await ctx.api
      .post('/quotes', {
        customerId,
        items: [
          {
            itemType: 'PRODUCT',
            description: 'Equipo',
            quantity: '1',
            unitPrice: '10000',
            taxRateId: null,
          },
        ],
      })
      .expect(201);
    await ctx.api.post(`/quotes/${q.body.id}/issue`).expect(201);
    await ctx.api.post(`/quotes/${q.body.id}/status`, { status: 'ACCEPTED' }).expect(201);
    return q.body.id as string;
  }

  async function directSale(total = '3000') {
    const res = await ctx.api
      .post('/sales', {
        customerId,
        clientRequestId: randomUUID(),
        items: [
          {
            itemType: 'SERVICE',
            description: 'Servicio',
            quantity: '1',
            unitPrice: total,
            taxRateId: null,
          },
        ],
      })
      .expect(201);
    return res.body as { id: string; total: string };
  }

  const pay = (saleId: string, amount: string, clientRequestId = randomUUID()) =>
    ctx.api.post('/payments', { saleId, amount, paymentMethodId: methodId, clientRequestId });

  beforeAll(async () => {
    ctx = await createTestApp();
    customerId = (await createCustomer(ctx)).id;
    methodId = (await ctx.api.get('/settings/payment-methods').expect(200)).body[0].id;
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  describe('Conversión de cotización a venta', () => {
    it('convierte una cotización aceptada copiando sus conceptos', async () => {
      const quoteId = await acceptedQuote();
      const res = await ctx.api.post(`/sales/from-quote/${quoteId}`).expect(201);
      expect(res.body.folio).toMatch(/^VTA-/);
      expect(res.body.total).toBe('10000');
      expect(res.body.balance).toBe('10000');
      expect(res.body.paymentStatus).toBe('PENDING');
      expect(res.body.items[0].description).toBe('Equipo');
      expect(res.body.quote.id).toBe(quoteId);
    });

    it('no convierte cotizaciones que no estén aceptadas', async () => {
      const q = await ctx.api
        .post('/quotes', {
          customerId,
          items: [{ itemType: 'PRODUCT', description: 'X', quantity: '1', unitPrice: '1' }],
        })
        .expect(201);
      const res = await ctx.api.post(`/sales/from-quote/${q.body.id}`).expect(409);
      expect(res.body.code).toBe('QUOTE_NOT_ACCEPTED');
    });

    it('no crea dos ventas ante solicitudes repetidas o simultáneas', async () => {
      const quoteId = await acceptedQuote();
      const results = await Promise.all(
        Array.from({ length: 5 }, () => ctx.api.post(`/sales/from-quote/${quoteId}`)),
      );
      expect(results.every((r) => r.status === 201)).toBe(true);
      expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
      expect(await ctx.prisma.sale.count({ where: { quoteId } })).toBe(1);

      // Reintento posterior: misma venta.
      const again = await ctx.api.post(`/sales/from-quote/${quoteId}`).expect(201);
      expect(again.body.id).toBe(results[0].body.id);
    });
  });

  describe('Ventas directas', () => {
    it('es idempotente por clientRequestId', async () => {
      const body = {
        customerId,
        clientRequestId: randomUUID(),
        items: [{ itemType: 'PRODUCT', description: 'Base', quantity: '2', unitPrice: '600' }],
      };
      const results = await Promise.all([
        ctx.api.post('/sales', body),
        ctx.api.post('/sales', body),
      ]);
      expect(results.map((r) => r.status)).toEqual([201, 201]);
      expect(results[0].body.id).toBe(results[1].body.id);
      expect(
        await ctx.prisma.sale.count({ where: { clientRequestId: body.clientRequestId } }),
      ).toBe(1);
    });

    it('requiere al menos un concepto', async () => {
      await ctx.api
        .post('/sales', { customerId, clientRequestId: randomUUID(), items: [] })
        .expect(400);
    });
  });

  describe('Pagos', () => {
    it('registra pagos parciales y completos actualizando saldo y estado', async () => {
      const sale = await directSale('3000');
      const p1 = await pay(sale.id, '1000.50').expect(201);
      expect(p1.body.folio).toMatch(/^PAG-/);
      let s = await ctx.api.get(`/sales/${sale.id}`).expect(200);
      expect(s.body.amountPaid).toBe('1000.5');
      expect(s.body.balance).toBe('1999.5');
      expect(s.body.paymentStatus).toBe('PARTIAL');

      await pay(sale.id, '1999.50').expect(201);
      s = await ctx.api.get(`/sales/${sale.id}`).expect(200);
      expect(s.body.balance).toBe('0');
      expect(s.body.paymentStatus).toBe('PAID');

      const extra = await pay(sale.id, '1').expect(409);
      expect(extra.body.code).toBe('SALE_ALREADY_PAID');
    });

    it('rechaza pagos mayores al saldo, en cero o negativos', async () => {
      const sale = await directSale('500');
      const over = await pay(sale.id, '500.01').expect(422);
      expect(over.body.code).toBe('PAYMENT_EXCEEDS_BALANCE');
      await pay(sale.id, '0').expect(400);
      await pay(sale.id, '-10').expect(400);
    });

    it('rechaza métodos de pago desactivados o inexistentes sin tocar el saldo', async () => {
      const sale = await directSale('900');
      // sortOrder alto: no cambia el método que usan las demás pruebas (el primero de la lista)
      const method = await ctx.api
        .post('/settings/payment-methods', { name: `Vales ${randomUUID().slice(0, 8)}`, sortOrder: 9999 })
        .expect(201);
      await ctx.api.post('/payments', { saleId: sale.id, amount: '100', paymentMethodId: method.body.id, clientRequestId: randomUUID() }).expect(201);

      await ctx.api.patch(`/settings/payment-methods/${method.body.id}`, { isActive: false }).expect(200);
      const inactive = await ctx.api
        .post('/payments', { saleId: sale.id, amount: '100', paymentMethodId: method.body.id, clientRequestId: randomUUID() })
        .expect(400);
      expect(inactive.body.code).toBe('PAYMENT_METHOD_INVALID');
      const missing = await ctx.api
        .post('/payments', { saleId: sale.id, amount: '100', paymentMethodId: randomUUID(), clientRequestId: randomUUID() })
        .expect(400);
      expect(missing.body.code).toBe('PAYMENT_METHOD_INVALID');

      const s = await ctx.api.get(`/sales/${sale.id}`).expect(200);
      expect(s.body.balance).toBe('800'); // solo cuenta el pago con el método activo
    });

    it('rechaza pagos con fecha futura', async () => {
      const sale = await directSale('400');
      const future = new Date(Date.now() + 2 * 86400000).toISOString();
      const res = await ctx.api
        .post('/payments', { saleId: sale.id, amount: '100', paymentMethodId: methodId, clientRequestId: randomUUID(), paidAt: future })
        .expect(400);
      expect(res.body.code).toBe('INVALID_DATE');
      const s = await ctx.api.get(`/sales/${sale.id}`).expect(200);
      expect(s.body.balance).toBe('400');
    });

    it('no duplica un pago reintentado con el mismo clientRequestId', async () => {
      const sale = await directSale('2000');
      const key = randomUUID();
      const [a, b] = await Promise.all([pay(sale.id, '500', key), pay(sale.id, '500', key)]);
      expect([a.status, b.status]).toEqual([201, 201]);
      expect(a.body.id).toBe(b.body.id);
      const s = await ctx.api.get(`/sales/${sale.id}`).expect(200);
      expect(s.body.balance).toBe('1500');

      const misuse = await pay(sale.id, '700', key).expect(409);
      expect(misuse.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    });

    it('no permite que pagos simultáneos rebasen el saldo', async () => {
      const sale = await directSale('1000');
      const results = await Promise.all(Array.from({ length: 4 }, () => pay(sale.id, '400')));
      const ok = results.filter((r) => r.status === 201).length;
      expect(ok).toBe(2); // 400 + 400 = 800; el tercero ya no cabe
      const s = await ctx.api.get(`/sales/${sale.id}`).expect(200);
      expect(s.body.amountPaid).toBe('800');
      expect(s.body.balance).toBe('200');
    });

    it('cancela un pago de forma auditable y recalcula el saldo', async () => {
      const sale = await directSale('1000');
      const p = await pay(sale.id, '1000').expect(201);
      const cancelled = await ctx.api
        .post(`/payments/${p.body.id}/cancel`, { reason: 'Transferencia rechazada' })
        .expect(201);
      expect(cancelled.body.status).toBe('CANCELLED');

      const s = await ctx.api.get(`/sales/${sale.id}`).expect(200);
      expect(s.body.balance).toBe('1000');
      expect(s.body.paymentStatus).toBe('PENDING');
      expect(s.body.payments).toHaveLength(1); // el pago sigue registrado

      await ctx.api.post(`/payments/${p.body.id}/cancel`, { reason: 'otra vez' }).expect(409);
      const history = await ctx.api.get(`/sales/${sale.id}/history`).expect(200);
      expect(history.body.map((h: { action: string }) => h.action)).toEqual([
        'CREATED_DIRECT',
        'PAYMENT_ADDED',
        'PAYMENT_CANCELLED',
      ]);
    });

    it('no cancela ventas con pagos válidos ni registra pagos en ventas canceladas', async () => {
      const sale = await directSale('800');
      const p = await pay(sale.id, '100').expect(201);
      const blocked = await ctx.api
        .post(`/sales/${sale.id}/cancel`, { reason: 'Error de captura' })
        .expect(409);
      expect(blocked.body.code).toBe('SALE_HAS_PAYMENTS');

      await ctx.api
        .post(`/payments/${p.body.id}/cancel`, { reason: 'Error de captura' })
        .expect(201);
      await ctx.api.post(`/sales/${sale.id}/cancel`, { reason: 'Error de captura' }).expect(201);
      const res = await pay(sale.id, '100').expect(409);
      expect(res.body.code).toBe('SALE_CANCELLED');
    });

    it('lista pagos por venta y genera comprobante y nota de venta en PDF', async () => {
      const sale = await directSale('1500');
      const p = await pay(sale.id, '700').expect(201);
      const list = await ctx.api.get(`/payments?saleId=${sale.id}`).expect(200);
      expect(list.body.total).toBe(1);

      for (const path of [`/payments/${p.body.id}/pdf`, `/sales/${sale.id}/pdf`]) {
        const pdf = await pdfOf(path).expect(200);
        expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
      }
    });
  });
});
