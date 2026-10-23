/**
 * Datos base de configuración (idempotente: se puede ejecutar varias veces).
 * NO crea impuestos, datos fiscales ni condiciones comerciales: esos los define el negocio
 * desde Configuración en la app.
 */
import type { PrismaClient } from '../src/generated/prisma/client.js';

const CATEGORIES = [
  'Aires acondicionados',
  'Paneles solares',
  'Material eléctrico',
  'Accesorios',
  'Instalaciones',
  'Mantenimiento',
  'Reparaciones',
  'Otros',
];

const PAYMENT_METHODS = ['Efectivo', 'Transferencia', 'Tarjeta de débito', 'Tarjeta de crédito'];

const FOLIOS = [
  { type: 'QUOTE', prefix: 'COT' },
  { type: 'SALE', prefix: 'VTA' },
  { type: 'PAYMENT', prefix: 'PAG' },
  { type: 'SERVICE_ORDER', prefix: 'OS' },
  { type: 'WARRANTY', prefix: 'GAR' },
] as const;

export async function seedBase(prisma: PrismaClient) {
  await prisma.businessSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });

  for (const [i, name] of CATEGORIES.entries()) {
    await prisma.category.upsert({ where: { name }, create: { name, sortOrder: i }, update: {} });
  }
  for (const [i, name] of PAYMENT_METHODS.entries()) {
    await prisma.paymentMethod.upsert({
      where: { name },
      create: { name, sortOrder: i },
      update: {},
    });
  }
  for (const f of FOLIOS) {
    await prisma.folioFormat.upsert({
      where: { type: f.type },
      create: { ...f, padding: 4 },
      update: {},
    });
  }
  return prisma;
}
