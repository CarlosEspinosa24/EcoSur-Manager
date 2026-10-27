import { randomUUID } from 'node:crypto';
import {
  createCustomer,
  createItem,
  createTestApp,
  RUN,
  TestContext,
  uniquePhone,
} from './helpers.js';

describe('Clientes y catálogo (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  describe('Clientes', () => {
    it('crea, consulta y edita un cliente', async () => {
      const phone = uniquePhone();
      const created = await ctx.api
        .post('/customers', {
          name: '  Ana Torres  ',
          phone: `(${phone.slice(0, 2)}) ${phone.slice(2, 6)}-${phone.slice(6)}`,
          email: ` ANA-${RUN}@Example.com `,
          city: 'Guadalajara',
          locationReferences: 'Portón verde',
        })
        .expect(201);
      expect(created.body.name).toBe('Ana Torres');
      expect(created.body.email).toBe(`ana-${RUN}@example.com`);
      expect(created.body.phoneNormalized).toBe(phone);

      const detail = await ctx.api.get(`/customers/${created.body.id}`).expect(200);
      expect(detail.body.balance).toBe('0.00');
      expect(detail.body.counts.quotes).toBe(0);

      const updated = await ctx.api
        .patch(`/customers/${created.body.id}`, { notes: 'Prefiere WhatsApp', city: '' })
        .expect(200);
      expect(updated.body.notes).toBe('Prefiere WhatsApp');
      expect(updated.body.city).toBeNull();
    });

    it('valida campos obligatorios y formato', async () => {
      const res = await ctx.api
        .post('/customers', { name: 'A', email: 'no-es-correo' })
        .expect(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('advierte duplicados por teléfono y permite confirmar', async () => {
      const phone = uniquePhone();
      await ctx.api
        .post('/customers', { name: 'Luis Uno', phone: `${phone.slice(0, 2)} ${phone.slice(2)}` })
        .expect(201);
      const dup = await ctx.api.post('/customers', { name: 'Luis Dos', phone }).expect(409);
      expect(dup.body.code).toBe('CUSTOMER_POSSIBLE_DUPLICATE');
      expect(dup.body.details[0].name).toBe('Luis Uno');

      await ctx.api
        .post('/customers', { name: 'Luis Dos', phone, allowDuplicate: true })
        .expect(201);
    });

    it('permite nombres iguales con datos de contacto distintos', async () => {
      await ctx.api.post('/customers', { name: 'Juan Pérez', phone: uniquePhone() }).expect(201);
      await ctx.api.post('/customers', { name: 'Juan Pérez', phone: uniquePhone() }).expect(201);
    });

    it('busca por nombre, teléfono y correo', async () => {
      const phone = uniquePhone();
      const name = `Búsqueda ${RUN}`;
      await ctx.api.post('/customers', { name, phone, email: `busca-${RUN}@x.mx` }).expect(201);
      for (const q of [`búsqueda ${RUN}`, phone.slice(3), `busca-${RUN}@x`]) {
        const res = await ctx.api.get(`/customers?q=${encodeURIComponent(q)}`).expect(200);
        expect(res.body.items.some((c: { name: string }) => c.name === name)).toBe(true);
      }
    });

    it('desactiva sin perder el registro', async () => {
      const c = await createCustomer(ctx);
      await ctx.api.patch(`/customers/${c.id}/active`, { isActive: false }).expect(200);
      const active = await ctx.api.get(`/customers?q=${encodeURIComponent(c.name)}`).expect(200);
      expect(active.body.items).toHaveLength(0);
      const all = await ctx.api
        .get(`/customers?status=all&q=${encodeURIComponent(c.name)}`)
        .expect(200);
      expect(all.body.items).toHaveLength(1);
      await ctx.api.get(`/customers/${c.id}`).expect(200);
    });

    it('no permite cotizar ni vender a un cliente desactivado, y sí al reactivarlo', async () => {
      const c = await createCustomer(ctx);
      const item = { itemType: 'SERVICE', description: 'Mantenimiento', quantity: '1', unitPrice: '500', taxRateId: null };
      await ctx.api.patch(`/customers/${c.id}/active`, { isActive: false }).expect(200);

      const quote = await ctx.api.post('/quotes', { customerId: c.id, items: [item] }).expect(400);
      expect(quote.body.code).toBe('CUSTOMER_INACTIVE');
      const sale = await ctx.api.post('/sales', { customerId: c.id, clientRequestId: randomUUID(), items: [item] }).expect(400);
      expect(sale.body.code).toBe('CUSTOMER_INACTIVE');
      expect(await ctx.prisma.quote.count({ where: { customerId: c.id } })).toBe(0);
      expect(await ctx.prisma.sale.count({ where: { customerId: c.id } })).toBe(0);

      await ctx.api.patch(`/customers/${c.id}/active`, { isActive: true }).expect(200);
      await ctx.api.post('/quotes', { customerId: c.id, items: [item] }).expect(201);
    });

    it('no expone un endpoint para borrar clientes', async () => {
      const c = await createCustomer(ctx);
      await ctx.api.delete(`/customers/${c.id}`).expect(404);
    });

    it('devuelve 404 para ids inexistentes y 400 para ids mal formados', async () => {
      await ctx.api.get('/customers/00000000-0000-4000-8000-000000000000').expect(404);
      await ctx.api.get('/customers/abc').expect(400);
    });
  });

  describe('Catálogo', () => {
    it('lista categorías base', async () => {
      const res = await ctx.api.get('/catalog/categories').expect(200);
      expect(res.body.map((c: { name: string }) => c.name)).toContain('Paneles solares');
    });

    it('crea producto con precio decimal exacto y servicio', async () => {
      const cats = await ctx.api.get('/catalog/categories').expect(200);
      const ac = cats.body.find((c: { name: string }) => c.name === 'Aires acondicionados');
      const p = await ctx.api
        .post('/catalog/items', {
          type: 'PRODUCT',
          name: 'Minisplit 1 ton',
          categoryId: ac.id,
          brand: 'Marca',
          model: 'X-12',
          salePrice: '12999.99',
          cost: 9500,
          manufacturerWarrantyMonths: 12,
        })
        .expect(201);
      expect(p.body.salePrice).toBe('12999.99');
      expect(p.body.cost).toBe('9500');

      const s = await ctx.api
        .post('/catalog/items', {
          type: 'SERVICE',
          name: 'Instalación básica',
          salePrice: '2500',
          unit: 'servicio',
        })
        .expect(201);
      expect(s.body.type).toBe('SERVICE');
    });

    it('rechaza precios negativos o con más de 2 decimales', async () => {
      await ctx.api
        .post('/catalog/items', { type: 'PRODUCT', name: 'Malo', salePrice: '-1' })
        .expect(400);
      await ctx.api
        .post('/catalog/items', { type: 'PRODUCT', name: 'Malo', salePrice: '10.999' })
        .expect(400);
    });

    it('filtra por tipo y estado, y registra cambios de precio en la bitácora', async () => {
      const name = `Panel 550W ${RUN}`;
      const item = await createItem(ctx, { name });
      await ctx.api
        .patch(`/catalog/items/${item.id}`, { salePrice: '4200.00', status: 'UNAVAILABLE' })
        .expect(200);

      const active = await ctx.api.get(`/catalog/items?q=${encodeURIComponent(name)}`).expect(200);
      expect(active.body.items).toHaveLength(0);
      const all = await ctx.api
        .get(`/catalog/items?status=all&q=${encodeURIComponent(name)}`)
        .expect(200);
      expect(all.body.items[0].salePrice).toBe('4200');

      const log = await ctx.prisma.auditLog.findFirst({
        where: { entityId: item.id, action: 'UPDATED' },
      });
      expect(log?.data).toMatchObject({ salePriceFrom: '1000.00', salePriceTo: '4200.00' });
    });

    it('valida el tipo real de la imagen subida', async () => {
      const item = await createItem(ctx);
      const res = await ctx.api
        .post(`/catalog/items/${item.id}/image`)
        .attach('file', Buffer.from('no soy una imagen'), 'falso.png')
        .expect(400);
      expect(res.body.code).toBe('INVALID_FILE_TYPE');

      // PNG mínimo válido (1×1)
      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'base64',
      );
      await ctx.api
        .post(`/catalog/items/${item.id}/image`)
        .attach('file', png, 'ok.png')
        .expect(201);
      const img = await ctx.api.get(`/catalog/items/${item.id}/image`).expect(200);
      expect(img.headers['content-type']).toContain('image/png');
    });
  });

  describe('Configuración', () => {
    it('actualiza datos del negocio y rechaza zonas horarias inválidas', async () => {
      const res = await ctx.api
        .patch('/settings/business', { businessName: 'EcoSur Pruebas', phone: '33 0000 0000' })
        .expect(200);
      expect(res.body.businessName).toBe('EcoSur Pruebas');
      await ctx.api.patch('/settings/business', { timezone: 'Marte/Olympus' }).expect(400);
    });

    it('administra impuestos con un solo predeterminado', async () => {
      const a = await ctx.api
        .post('/settings/tax-rates', { name: `Impuesto A ${RUN}`, rate: '0.16', isDefault: true })
        .expect(201);
      const b = await ctx.api
        .post('/settings/tax-rates', { name: `Impuesto B ${RUN}`, rate: '0.08', isDefault: true })
        .expect(201);
      const list = await ctx.api.get('/settings/tax-rates').expect(200);
      const defaults = list.body.filter((t: { isDefault: boolean }) => t.isDefault);
      expect(defaults).toHaveLength(1);
      expect(defaults[0].id).toBe(b.body.id);
      await ctx.api.post('/settings/tax-rates', { name: 'Malo', rate: '16' }).expect(400);
      // limpiar para no afectar otras pruebas
      await ctx.api.patch(`/settings/tax-rates/${a.body.id}`, { isActive: false }).expect(200);
      await ctx.api
        .patch(`/settings/tax-rates/${b.body.id}`, { isActive: false, isDefault: false })
        .expect(200);
    });

    it('guarda las opciones rápidas para cotizar y valida su tamaño', async () => {
      const current = await ctx.api.get('/settings/business').expect(200);
      expect(Array.isArray(current.body.installationOptions)).toBe(true);
      const res = await ctx.api
        .patch('/settings/business', {
          installationOptions: ['Instalación en muro', 'Requiere andamio'],
          noteOptions: ['Incluye visita técnica'],
        })
        .expect(200);
      expect(res.body.installationOptions).toEqual(['Instalación en muro', 'Requiere andamio']);
      expect(res.body.noteOptions).toEqual(['Incluye visita técnica']);
      await ctx.api.patch('/settings/business', { noteOptions: [''] }).expect(400);
      await ctx.api.patch('/settings/business', { noteOptions: 'no-es-lista' }).expect(400);
      // restaurar para no afectar otras pruebas
      await ctx.api
        .patch('/settings/business', {
          installationOptions: current.body.installationOptions,
          noteOptions: current.body.noteOptions,
        })
        .expect(200);
    });

    it('cambia el formato de folio', async () => {
      await ctx.api.put('/settings/folio-formats', { type: 'QUOTE', prefix: 'cot' }).expect(400);
      const res = await ctx.api.get('/settings/folio-formats').expect(200);
      expect(res.body.find((f: { type: string }) => f.type === 'QUOTE').prefix).toBe('COT');
    });
  });
});
