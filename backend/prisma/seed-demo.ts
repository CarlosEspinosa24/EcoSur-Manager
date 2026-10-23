/**
 * Datos de DEMOSTRACIÓN para desarrollo (ficticios; precios ilustrativos, no reales).
 * No ejecutar en producción. Es idempotente: si ya existen, no los duplica.
 *
 *   npm run db:seed:demo
 */
import { createPrisma } from '../scripts/db.js';
import { seedBase } from './seed-base.js';
import { buildLines } from '../src/modules/shared/line-items.js';
import { FolioService } from '../src/modules/shared/folio.service.js';
import { addDays, dateOnly, toZonedDateString } from '../src/common/dates/business-time.js';
import { customerSnapshot } from '../src/modules/shared/snapshots.js';

if (process.env.NODE_ENV === 'production') {
  console.error('✖ seed-demo no debe ejecutarse en producción.');
  process.exit(1);
}

const prisma = createPrisma();
await seedBase(prisma);

const MARKER = 'demo.cliente1@example.com';
if (await prisma.customer.findFirst({ where: { email: MARKER } })) {
  console.log('Los datos demo ya existen; no se modificó nada.');
  await prisma.$disconnect();
  process.exit(0);
}

const cat = async (name: string) =>
  (await prisma.category.findUniqueOrThrow({ where: { name } })).id;

const customers = await Promise.all(
  [
    {
      name: 'Cliente Demo Uno',
      phone: '33 1000 0001',
      email: MARKER,
      street: 'Calle Ficticia 101',
      neighborhood: 'Centro',
      city: 'Guadalajara',
      state: 'Jalisco',
      postalCode: '44100',
      locationReferences: 'Casa blanca con portón negro',
    },
    {
      name: 'Cliente Demo Dos',
      phone: '33 1000 0002',
      email: 'demo.cliente2@example.com',
      city: 'Zapopan',
      state: 'Jalisco',
    },
    { name: 'Negocio Demo SA', phone: '33 1000 0003', notes: 'Cliente comercial de demostración' },
  ].map((c) =>
    prisma.customer.create({ data: { ...c, phoneNormalized: c.phone.replace(/\D/g, '') } }),
  ),
);

const items = [
  {
    type: 'PRODUCT',
    name: 'Minisplit inverter 1 ton (DEMO)',
    categoryId: await cat('Aires acondicionados'),
    brand: 'MarcaDemo',
    model: 'MD-12',
    salePrice: '10000.00',
    unit: 'pieza',
  },
  {
    type: 'PRODUCT',
    name: 'Minisplit inverter 2 ton (DEMO)',
    categoryId: await cat('Aires acondicionados'),
    brand: 'MarcaDemo',
    model: 'MD-24',
    salePrice: '16000.00',
    unit: 'pieza',
  },
  {
    type: 'PRODUCT',
    name: 'Panel solar 550 W (DEMO)',
    categoryId: await cat('Paneles solares'),
    brand: 'SolDemo',
    model: 'SD-550',
    salePrice: '3000.00',
    unit: 'pieza',
  },
  {
    type: 'PRODUCT',
    name: 'Microinversor (DEMO)',
    categoryId: await cat('Paneles solares'),
    brand: 'SolDemo',
    model: 'MI-800',
    salePrice: '4500.00',
    unit: 'pieza',
  },
  {
    type: 'PRODUCT',
    name: 'Cable THW calibre 10 (DEMO)',
    categoryId: await cat('Material eléctrico'),
    salePrice: '20.00',
    unit: 'metro',
  },
  {
    type: 'PRODUCT',
    name: 'Base para condensadora (DEMO)',
    categoryId: await cat('Accesorios'),
    salePrice: '600.00',
    unit: 'pieza',
  },
  {
    type: 'SERVICE',
    name: 'Instalación de minisplit (DEMO)',
    categoryId: await cat('Instalaciones'),
    salePrice: '2500.00',
    unit: 'servicio',
  },
  {
    type: 'SERVICE',
    name: 'Mantenimiento preventivo (DEMO)',
    categoryId: await cat('Mantenimiento'),
    salePrice: '800.00',
    unit: 'servicio',
  },
] as const;
const created: { id: string }[] = [];
for (const i of items) created.push(await prisma.catalogItem.create({ data: { ...i } }));

const settings = await prisma.businessSettings.findUniqueOrThrow({ where: { id: 1 } });
const folios = new FolioService();
const today = toZonedDateString(new Date(), settings.timezone);

await prisma.$transaction(async (tx) => {
  const { lines, totals } = await buildLines(tx, [
    { catalogItemId: created[0].id, quantity: '2' },
    { catalogItemId: created[6].id, quantity: '2', discountType: 'PERCENT', discountValue: '10' },
    { catalogItemId: created[4].id, quantity: '15' },
    {
      itemType: 'SERVICE',
      description: 'Retiro de equipo anterior',
      quantity: '1',
      unitPrice: '500.00',
    },
  ]);
  await tx.quote.create({
    data: {
      folio: await folios.next(tx, 'QUOTE', settings.timezone),
      customerId: customers[0].id,
      status: 'SENT',
      issuedAt: new Date(),
      validUntil: dateOnly(addDays(today, 15)),
      notes: 'Cotización de demostración.',
      installationAddress: 'Calle Ficticia 101, Centro, Guadalajara',
      customerSnapshot: { ...customerSnapshot(customers[0]) },
      businessSnapshot: {
        businessName: settings.businessName,
        legalName: null,
        taxId: null,
        phone: settings.phone,
        email: settings.email,
        address: settings.address,
        website: null,
      },
      ...totals,
      items: { create: lines },
    },
  });
});

console.log(
  `✔ Datos demo creados: ${customers.length} clientes, ${created.length} artículos, 1 cotización.`,
);
await prisma.$disconnect();
