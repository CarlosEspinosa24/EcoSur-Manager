import { randomUUID } from 'node:crypto';
import { createCustomer, createItem, createTestApp, RUN, TestContext } from './helpers.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

describe('Órdenes de servicio y garantías (e2e)', () => {
  let ctx: TestContext;
  let customer: { id: string; name: string };

  beforeAll(async () => {
    ctx = await createTestApp();
    customer = await createCustomer(ctx, {
      street: 'Calle Luna 45',
      city: 'Tlaquepaque',
      locationReferences: 'Frente al parque',
    });
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  describe('Órdenes de servicio', () => {
    it('crea una orden tomando el domicilio del cliente y la deja pendiente', async () => {
      const res = await ctx.api
        .post('/service-orders', {
          customerId: customer.id,
          type: 'INSTALLATION',
          description: 'Instalar minisplit en recámara',
          relatedEquipment: 'Minisplit 1 ton',
          materials: [{ description: 'Cable', quantity: '8', unit: 'metro' }],
        })
        .expect(201);
      expect(res.body.folio).toMatch(/^OS-/);
      expect(res.body.status).toBe('PENDING');
      expect(res.body.serviceAddress).toContain('Calle Luna 45');
      expect(res.body.locationReferences).toBe('Frente al parque');
      expect(res.body.materials).toHaveLength(1);
    });

    it('guarda el precio de los materiales del catálogo y no cambia si el catálogo cambia', async () => {
      const tubo = await createItem(ctx, {
        name: `Tubería ${RUN}`,
        salePrice: '85.50',
        unit: 'metro',
      });
      const o = await ctx.api
        .post('/service-orders', {
          customerId: customer.id,
          type: 'INSTALLATION',
          description: 'Instalación con materiales',
          materials: [
            { catalogItemId: tubo.id, quantity: '5' },
            { description: 'Cinta aislante', quantity: '2', unit: 'pieza', unitPrice: '25' },
            { description: 'Tornillería', quantity: '1', unit: 'kit' },
          ],
        })
        .expect(201);
      const [m1, m2, m3] = o.body.materials;
      expect(m1).toMatchObject({ description: `Tubería ${RUN}`, unit: 'metro', unitPrice: '85.5' });
      expect(m2.unitPrice).toBe('25');
      expect(m3.unitPrice).toBeNull();

      await ctx.api.patch(`/catalog/items/${tubo.id}`, { salePrice: '120.00' }).expect(200);
      const again = await ctx.api.get(`/service-orders/${o.body.id}`).expect(200);
      expect(again.body.materials[0].unitPrice).toBe('85.5');
    });

    it('recorre programar → reprogramar → iniciar → completar con confirmación', async () => {
      const o = await ctx.api
        .post('/service-orders', {
          customerId: customer.id,
          type: 'MAINTENANCE',
          description: 'Mantenimiento preventivo',
          scheduledAt: '2030-01-10T16:00:00.000Z',
        })
        .expect(201);
      expect(o.body.status).toBe('SCHEDULED');
      const id = o.body.id;

      const r = await ctx.api
        .post(`/service-orders/${id}/schedule`, {
          scheduledAt: '2030-01-12T17:00:00.000Z',
          assignedTo: 'Técnico A',
        })
        .expect(201);
      expect(r.body.scheduledAt).toBe('2030-01-12T17:00:00.000Z');
      expect(r.body.assignedTo).toBe('Técnico A');

      await ctx.api.post(`/service-orders/${id}/start`).expect(201);

      // Completar sin confirmación explícita o sin notas debe fallar.
      await ctx.api
        .post(`/service-orders/${id}/complete`, { workPerformed: 'Limpieza' })
        .expect(400);
      await ctx.api
        .post(`/service-orders/${id}/complete`, { confirm: 'true', workPerformed: 'Limpieza' })
        .expect(400);
      await ctx.api.post(`/service-orders/${id}/complete`, { confirm: true }).expect(400);

      const done = await ctx.api
        .post(`/service-orders/${id}/complete`, {
          confirm: true,
          workPerformed: 'Limpieza de filtros y serpentín',
        })
        .expect(201);
      expect(done.body.status).toBe('COMPLETED');
      expect(done.body.completedAt).toBeTruthy();

      // Una orden completada ya no se modifica ni se reprograma.
      await ctx.api.patch(`/service-orders/${id}`, { observations: 'x' }).expect(409);
      await ctx.api
        .post(`/service-orders/${id}/schedule`, { scheduledAt: '2030-02-01T10:00:00Z' })
        .expect(409);

      const history = await ctx.api.get(`/service-orders/${id}/history`).expect(200);
      expect(history.body.map((h: { action: string }) => h.action)).toEqual([
        'CREATED',
        'RESCHEDULED',
        'STARTED',
        'COMPLETED',
      ]);
      expect(history.body[1].data.from).toBe('2030-01-10T16:00:00.000Z');
    });

    it('cancela con motivo y filtra por estado abierto', async () => {
      const o = await ctx.api
        .post('/service-orders', {
          customerId: customer.id,
          type: 'REPAIR',
          description: 'No enfría',
        })
        .expect(201);
      await ctx.api
        .post(`/service-orders/${o.body.id}/cancel`, { reason: 'El cliente reprogramará' })
        .expect(201);
      const open = await ctx.api
        .get(`/service-orders?status=open&customerId=${customer.id}`)
        .expect(200);
      expect(open.body.items.some((x: { id: string }) => x.id === o.body.id)).toBe(false);
    });

    it('administra evidencias fotográficas con acceso autenticado', async () => {
      const o = await ctx.api
        .post('/service-orders', {
          customerId: customer.id,
          type: 'INSPECTION',
          description: 'Revisión',
        })
        .expect(201);
      const photo = await ctx.api
        .post(`/service-orders/${o.body.id}/photos`)
        .field('caption', 'Antes')
        .attach('file', PNG, 'antes.png')
        .expect(201);
      expect(photo.body.caption).toBe('Antes');
      const img = await ctx.api
        .get(`/service-orders/${o.body.id}/photos/${photo.body.id}`)
        .expect(200);
      expect(img.headers['content-type']).toContain('image/png');
      await ctx.api.delete(`/service-orders/${o.body.id}/photos/${photo.body.id}`).expect(204);
    });

    it('rechaza vincular una venta de otro cliente', async () => {
      const other = await createCustomer(ctx);
      const sale = await ctx.api
        .post('/sales', {
          customerId: other.id,
          clientRequestId: randomUUID(),
          items: [{ itemType: 'SERVICE', description: 'X', quantity: '1', unitPrice: '1' }],
        })
        .expect(201);
      const res = await ctx.api
        .post('/service-orders', {
          customerId: customer.id,
          saleId: sale.body.id,
          type: 'OTHER',
          description: 'Prueba',
        })
        .expect(400);
      expect(res.body.code).toBe('SALE_CUSTOMER_MISMATCH');
    });

    it('genera el PDF de la orden', async () => {
      const o = await ctx.api
        .post('/service-orders', {
          customerId: customer.id,
          type: 'INSTALLATION',
          description: 'Instalación con firma',
        })
        .expect(201);
      await ctx.api
        .get(`/service-orders/${o.body.id}/pdf`)
        .expect(200)
        .expect('Content-Type', 'application/pdf');
    });
  });

  describe('Garantías', () => {
    it('sugiere garantías solo con los meses registrados en el catálogo y las crea', async () => {
      const withWarranty = await createItem(ctx, {
        name: `Inversor ${RUN}`,
        manufacturerWarrantyMonths: 24,
        manufacturerWarrantyNotes: 'Según póliza del fabricante',
        serviceWarrantyMonths: 6,
      });
      const withoutWarranty = await createItem(ctx, { name: `Tornillería ${RUN}` });
      const sale = await ctx.api
        .post('/sales', {
          customerId: customer.id,
          clientRequestId: randomUUID(),
          saleDate: '2026-01-31T18:00:00.000Z',
          items: [
            { catalogItemId: withWarranty.id, quantity: '1' },
            { catalogItemId: withoutWarranty.id, quantity: '10' },
          ],
        })
        .expect(201);

      const sug = await ctx.api.get(`/warranties/suggestions/sale/${sale.body.id}`).expect(200);
      expect(sug.body).toHaveLength(2); // fabricante + instalación del inversor; nada para tornillería
      const manufacturer = sug.body.find((s: { type: string }) => s.type === 'MANUFACTURER');
      expect(manufacturer.startDate).toBe('2026-01-31');
      expect(manufacturer.endDate).toBe('2028-01-31');

      const created = await ctx.api
        .post('/warranties', {
          customerId: customer.id,
          type: 'MANUFACTURER',
          saleId: sale.body.id,
          saleItemId: manufacturer.saleItemId,
          startDate: manufacturer.startDate,
          durationMonths: 24,
          serialNumber: `SN-${RUN}`,
          coverage: manufacturer.coverage,
        })
        .expect(201);
      expect(created.body.folio).toMatch(/^GAR-/);
      expect(created.body.itemDescription).toBe(`Inversor ${RUN}`);
      expect(created.body.endDate.slice(0, 10)).toBe('2028-01-31');
    });

    it('calcula vigente, por vencer, vencida, sin fecha y anulada', async () => {
      const today = new Date().toISOString().slice(0, 10);
      const plusDays = (n: number) =>
        new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
      const make = (body: object) =>
        ctx.api
          .post('/warranties', {
            customerId: customer.id,
            type: 'WORKMANSHIP',
            itemDescription: `Instalación ${RUN}`,
            ...body,
          })
          .expect(201);

      const active = await make({ startDate: today, endDate: plusDays(200) });
      const expiring = await make({ startDate: '2025-01-01', endDate: plusDays(10) });
      const expired = await make({ startDate: '2024-01-01', endDate: '2025-01-01' });
      const noEnd = await make({ startDate: today });
      expect(active.body.effectiveStatus).toBe('ACTIVE');
      expect(expiring.body.effectiveStatus).toBe('EXPIRING');
      expect(expired.body.effectiveStatus).toBe('EXPIRED');
      expect(noEnd.body.effectiveStatus).toBe('NO_END_DATE');

      const voided = await ctx.api
        .post(`/warranties/${active.body.id}/void`, { reason: 'Capturada por error' })
        .expect(201);
      expect(voided.body.effectiveStatus).toBe('VOID');

      const list = async (state: string) =>
        (
          await ctx.api
            .get(`/warranties?state=${state}&customerId=${customer.id}&pageSize=100`)
            .expect(200)
        ).body.items.map((w: { id: string }) => w.id);
      expect(await list('expiring')).toContain(expiring.body.id);
      expect(await list('expired')).toContain(expired.body.id);
      expect(await list('active')).toEqual(
        expect.arrayContaining([expiring.body.id, noEnd.body.id]),
      );
      expect(await list('active')).not.toContain(active.body.id);
      expect(await list('void')).toContain(active.body.id);
    });

    it('valida fechas y datos obligatorios', async () => {
      await ctx.api
        .post('/warranties', {
          customerId: customer.id,
          type: 'MANUFACTURER',
          itemDescription: 'X',
          startDate: '2026-05-01',
          endDate: '2026-04-01',
        })
        .expect(400);
      await ctx.api
        .post('/warranties', {
          customerId: customer.id,
          type: 'MANUFACTURER',
          itemDescription: 'X',
          startDate: '2026-05-01',
          endDate: '2027-05-01',
          durationMonths: 12,
        })
        .expect(400);
      const res = await ctx.api
        .post('/warranties', {
          customerId: customer.id,
          type: 'MANUFACTURER',
          startDate: '2026-05-01',
        })
        .expect(400);
      expect(res.body.code).toBe('DESCRIPTION_REQUIRED');
    });

    it('no vincula una garantía a la venta o al concepto de otro cliente', async () => {
      const other = await createCustomer(ctx);
      const sellTo = (customerId: string) =>
        ctx.api
          .post('/sales', {
            customerId,
            clientRequestId: randomUUID(),
            items: [{ itemType: 'PRODUCT', description: `Batería ${RUN}`, quantity: '1', unitPrice: '2000', taxRateId: null }],
          })
          .expect(201);
      const otherSale = (await sellTo(other.id)).body;
      const ownSale = (await sellTo(customer.id)).body;
      const base = { customerId: customer.id, type: 'MANUFACTURER', startDate: '2026-02-01', durationMonths: 12 };

      const bySale = await ctx.api.post('/warranties', { ...base, saleId: otherSale.id }).expect(400);
      expect(bySale.body.code).toBe('CUSTOMER_MISMATCH');
      const byItem = await ctx.api.post('/warranties', { ...base, saleItemId: otherSale.items[0].id }).expect(400);
      expect(byItem.body.code).toBe('CUSTOMER_MISMATCH');
      const crossed = await ctx.api
        .post('/warranties', { ...base, saleId: ownSale.id, saleItemId: otherSale.items[0].id })
        .expect(400);
      expect(crossed.body.code).toBe('CUSTOMER_MISMATCH');
      expect(await ctx.prisma.warranty.count({ where: { saleId: otherSale.id } })).toBe(0);
    });

    it('una garantía anulada no se puede editar ni anular otra vez', async () => {
      const w = await ctx.api
        .post('/warranties', { customerId: customer.id, type: 'WORKMANSHIP', itemDescription: `Cableado ${RUN}`, startDate: '2026-03-01', durationMonths: 6 })
        .expect(201);
      await ctx.api.post(`/warranties/${w.body.id}/void`, { reason: 'Duplicada' }).expect(201);

      const edit = await ctx.api.patch(`/warranties/${w.body.id}`, { durationMonths: 24 }).expect(409);
      expect(edit.body.code).toBe('WARRANTY_VOID');
      const again = await ctx.api.post(`/warranties/${w.body.id}/void`, { reason: 'Otra vez' }).expect(409);
      expect(again.body.code).toBe('WARRANTY_VOID');

      const detail = await ctx.api.get(`/warranties/${w.body.id}`).expect(200);
      expect(detail.body.effectiveStatus).toBe('VOID');
      expect(detail.body.voidReason).toBe('Duplicada'); // conserva el motivo original
      expect(detail.body.endDate.slice(0, 10)).toBe('2026-09-01');
    });

    it('registra incidencias y su resolución', async () => {
      const w = await ctx.api
        .post('/warranties', {
          customerId: customer.id,
          type: 'WORKMANSHIP',
          itemDescription: 'Instalación',
          startDate: '2026-01-01',
          durationMonths: 12,
        })
        .expect(201);
      const claim = await ctx.api
        .post(`/warranties/${w.body.id}/claims`, { description: 'Gotea agua' })
        .expect(201);
      expect(claim.body.status).toBe('OPEN');
      const resolved = await ctx.api
        .patch(`/warranties/${w.body.id}/claims/${claim.body.id}`, {
          status: 'RESOLVED',
          resolution: 'Se reajustó el drenaje',
        })
        .expect(200);
      expect(resolved.body.resolvedAt).toBeTruthy();
      const detail = await ctx.api.get(`/warranties/${w.body.id}`).expect(200);
      expect(detail.body.claims).toHaveLength(1);
      await ctx.api
        .get(`/warranties/${w.body.id}/pdf`)
        .expect(200)
        .expect('Content-Type', 'application/pdf');
    });
  });
});
