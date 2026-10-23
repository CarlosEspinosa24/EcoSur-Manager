import { createCustomer, createItem, createTestApp, RUN, TestContext } from './helpers.js';

describe('Cotizaciones y PDF (e2e)', () => {
  let ctx: TestContext;
  let customerId: string;
  let taxId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    customerId = (await createCustomer(ctx, { street: 'Av. Sol 123', city: 'Zapopan' })).id;
    // Impuesto de prueba explícito (no se asume ninguna tasa por defecto).
    const tax = await ctx.api
      .post('/settings/tax-rates', { name: `IVA prueba ${RUN}`, rate: '0.16' })
      .expect(201);
    taxId = tax.body.id;
  });
  afterAll(async () => {
    await ctx.api.patch(`/settings/tax-rates/${taxId}`, { isActive: false });
    await ctx.app.close();
  });

  it('crea un borrador con conceptos del catálogo y personalizados, calculando en el servidor', async () => {
    const item = await createItem(ctx, { name: `Minisplit ${RUN}`, salePrice: '12999.00' });
    const res = await ctx.api
      .post('/quotes', {
        customerId,
        notes: 'Incluye visita técnica',
        items: [
          { catalogItemId: item.id, quantity: '1', taxRateId: taxId },
          {
            catalogItemId: item.id,
            quantity: '2',
            unitPrice: '11500.00', // precio especial solo en esta cotización
            discountType: 'PERCENT',
            discountValue: '10',
            taxRateId: taxId,
          },
          {
            itemType: 'SERVICE',
            description: 'Instalación en azotea',
            quantity: '1',
            unitPrice: '3500',
            taxRateId: null,
          },
        ],
      })
      .expect(201);

    const q = res.body;
    expect(q.status).toBe('DRAFT');
    expect(q.folio).toMatch(/^COT-\d{4}-\d{4,}$/);
    expect(q.items).toHaveLength(3);
    // 12999 + 23000 + 3500 = 39499 ; desc 2300 ; IVA (12999 + 20700) × 0.16 = 5391.84
    expect(q.subtotal).toBe('39499');
    expect(q.discountTotal).toBe('2300');
    expect(q.taxTotal).toBe('5391.84');
    expect(q.total).toBe('42590.84');
    expect(q.items[1].catalogUnitPrice).toBe('12999');
    expect(q.items[1].unitPrice).toBe('11500');

    // El precio general del catálogo no cambió.
    const catalog = await ctx.api.get(`/catalog/items/${item.id}`).expect(200);
    expect(catalog.body.salePrice).toBe('12999');
  });

  it('ignora importes enviados por el cliente y rechaza datos inválidos', async () => {
    await ctx.api
      .post('/quotes', {
        customerId,
        items: [
          { itemType: 'PRODUCT', description: 'X', quantity: '1', unitPrice: '10', total: '1' },
        ],
      })
      .expect(400); // propiedad no permitida
    const r1 = await ctx.api
      .post('/quotes', {
        customerId,
        items: [{ itemType: 'PRODUCT', description: 'X', quantity: '0', unitPrice: '10' }],
      })
      .expect(400);
    expect(r1.body.code).toBe('INVALID_QUANTITY');
    const r2 = await ctx.api
      .post('/quotes', {
        customerId,
        items: [
          {
            itemType: 'PRODUCT',
            description: 'X',
            quantity: '1',
            unitPrice: '10',
            discountType: 'AMOUNT',
            discountValue: '11',
          },
        ],
      })
      .expect(400);
    expect(r2.body.code).toBe('INVALID_DISCOUNT');
    const r3 = await ctx.api
      .post('/quotes', { customerId, items: [{ quantity: '1' }] })
      .expect(400);
    expect(r3.body.code).toBe('CUSTOM_LINE_INCOMPLETE');
  });

  it('conserva los datos del documento aunque cambie el catálogo', async () => {
    const item = await createItem(ctx, { name: `Panel ${RUN}`, salePrice: '4000.00' });
    const q = await ctx.api
      .post('/quotes', {
        customerId,
        items: [{ catalogItemId: item.id, quantity: '10', taxRateId: null }],
      })
      .expect(201);
    await ctx.api.post(`/quotes/${q.body.id}/issue`).expect(201);

    await ctx.api
      .patch(`/catalog/items/${item.id}`, { salePrice: '5000.00', name: 'Nombre nuevo' })
      .expect(200);

    const after = await ctx.api.get(`/quotes/${q.body.id}`).expect(200);
    expect(after.body.items[0].unitPrice).toBe('4000');
    expect(after.body.items[0].description).toBe(`Panel ${RUN}`);
    expect(after.body.total).toBe('40000');
  });

  it('recorre el flujo borrador → enviada → aceptada con bloqueo de edición', async () => {
    const q = await ctx.api
      .post('/quotes', {
        customerId,
        items: [
          { itemType: 'SERVICE', description: 'Mantenimiento', quantity: '1', unitPrice: '800' },
        ],
      })
      .expect(201);
    const id = q.body.id;

    const edited = await ctx.api
      .patch(`/quotes/${id}`, {
        items: [
          { itemType: 'SERVICE', description: 'Mantenimiento x2', quantity: '2', unitPrice: '800' },
        ],
      })
      .expect(200);
    expect(edited.body.total).toBe('1600');

    // No se puede aceptar un borrador sin emitirlo.
    await ctx.api.post(`/quotes/${id}/status`, { status: 'ACCEPTED' }).expect(409);

    const issued = await ctx.api.post(`/quotes/${id}/issue`).expect(201);
    expect(issued.body.status).toBe('SENT');
    expect(issued.body.customerSnapshot.address).toContain('Av. Sol 123');
    expect(issued.body.businessSnapshot.businessName).toBeTruthy();

    // Emitir dos veces o editar después de emitir falla.
    await ctx.api.post(`/quotes/${id}/issue`).expect(409);
    const locked = await ctx.api.patch(`/quotes/${id}`, { notes: 'cambio' }).expect(409);
    expect(locked.body.code).toBe('QUOTE_NOT_EDITABLE');

    const accepted = await ctx.api.post(`/quotes/${id}/status`, { status: 'ACCEPTED' }).expect(201);
    expect(accepted.body.status).toBe('ACCEPTED');
    await ctx.api.post(`/quotes/${id}/status`, { status: 'REJECTED' }).expect(409);

    const history = await ctx.api.get(`/quotes/${id}/history`).expect(200);
    expect(history.body.map((h: { action: string }) => h.action)).toEqual([
      'CREATED',
      'UPDATED',
      'ISSUED',
      'ACCEPTED',
    ]);
  });

  it('calcula una vista previa sin guardar', async () => {
    const before = await ctx.prisma.quote.count();
    const res = await ctx.api
      .post('/quotes/preview', {
        items: [
          {
            itemType: 'SERVICE',
            description: 'Visita',
            quantity: '2',
            unitPrice: '350',
            taxRateId: taxId,
          },
        ],
      })
      .expect(200);
    expect(res.body.totals).toEqual({
      subtotal: '700.00',
      discountTotal: '0.00',
      taxTotal: '112.00',
      total: '812.00',
    });
    expect(await ctx.prisma.quote.count()).toBe(before);
  });

  it('no permite emitir una cotización vacía', async () => {
    const q = await ctx.api.post('/quotes', { customerId }).expect(201);
    const res = await ctx.api.post(`/quotes/${q.body.id}/issue`).expect(400);
    expect(res.body.code).toBe('QUOTE_EMPTY');
  });

  it('duplica y cancela con motivo', async () => {
    const q = await ctx.api
      .post('/quotes', {
        customerId,
        items: [
          { itemType: 'PRODUCT', description: 'Cable', quantity: '12.5', unitPrice: '18.40' },
        ],
      })
      .expect(201);
    await ctx.api.post(`/quotes/${q.body.id}/issue`).expect(201);

    const dup = await ctx.api.post(`/quotes/${q.body.id}/duplicate`).expect(201);
    expect(dup.body.status).toBe('DRAFT');
    expect(dup.body.folio).not.toBe(q.body.folio);
    expect(dup.body.total).toBe('230');
    expect(dup.body.duplicatedFrom.folio).toBe(q.body.folio);

    await ctx.api.post(`/quotes/${q.body.id}/cancel`, {}).expect(400);
    const cancelled = await ctx.api
      .post(`/quotes/${q.body.id}/cancel`, { reason: 'Cliente pidió otra opción' })
      .expect(201);
    expect(cancelled.body.status).toBe('CANCELLED');
  });

  it('marca como vencidas las cotizaciones enviadas fuera de vigencia', async () => {
    const q = await ctx.api
      .post('/quotes', {
        customerId,
        items: [{ itemType: 'SERVICE', description: 'Visita', quantity: '1', unitPrice: '300' }],
      })
      .expect(201);
    await ctx.api.post(`/quotes/${q.body.id}/issue`).expect(201);
    // Simula que la vigencia pasó.
    await ctx.prisma.quote.update({
      where: { id: q.body.id },
      data: { validUntil: new Date('2020-01-01') },
    });
    const res = await ctx.api.get(`/quotes/${q.body.id}`).expect(200);
    expect(res.body.status).toBe('EXPIRED');
    await ctx.api.post(`/quotes/${q.body.id}/status`, { status: 'ACCEPTED' }).expect(409);
  });

  it('genera folios únicos bajo solicitudes simultáneas', async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, () => ctx.api.post('/quotes', { customerId })),
    );
    const folios = results.map((r) => r.body.folio as string);
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect(new Set(folios).size).toBe(8);
  });

  it('filtra y busca cotizaciones', async () => {
    const res = await ctx.api.get(`/quotes?customerId=${customerId}&status=DRAFT`).expect(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.items.every((q: { status: string }) => q.status === 'DRAFT')).toBe(true);
  });

  it('genera el PDF solo con sesión', async () => {
    const q = await ctx.api
      .post('/quotes', {
        customerId,
        items: [
          {
            itemType: 'PRODUCT',
            description: 'Inversor híbrido 5 kW — instalación incluida',
            quantity: '1',
            unitPrice: '25999.90',
          },
        ],
      })
      .expect(201);
    const pdf = await ctx.api
      .get(`/quotes/${q.body.id}/pdf`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    const { default: request } = await import('supertest');
    await request(ctx.app.getHttpServer()).get(`/api/v1/quotes/${q.body.id}/pdf`).expect(401);
  });
});
