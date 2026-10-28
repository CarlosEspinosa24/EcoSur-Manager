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

/**
 * Categorías de gastos iniciales (las mismas que crea la migración de gastos). "merchandise" = compra
 * de mercancía para revender: su costo se cuenta al venderse, no como gasto del mes.
 */
export const EXPENSE_CATEGORIES: { name: string; merchandise?: boolean }[] = [
  { name: 'Compra de equipos para venta', merchandise: true },
  { name: 'Material de instalación' },
  { name: 'Herramienta y equipo de trabajo' },
  { name: 'Combustible y transporte' },
  { name: 'Mantenimiento de vehículos' },
  { name: 'Sueldos y mano de obra' },
  { name: 'Renta y servicios (luz, agua, internet)' },
  { name: 'Publicidad y promoción' },
  { name: 'Comisiones bancarias' },
  { name: 'Impuestos y trámites' },
  { name: 'Comida y viáticos' },
  { name: 'Otros gastos' },
];

const PAYMENT_METHODS = ['Efectivo', 'Transferencia', 'Tarjeta de débito', 'Tarjeta de crédito'];

const FOLIOS = [
  { type: 'QUOTE', prefix: 'COT' },
  { type: 'SALE', prefix: 'VTA' },
  { type: 'PAYMENT', prefix: 'PAG' },
  { type: 'SERVICE_ORDER', prefix: 'OS' },
  { type: 'WARRANTY', prefix: 'GAR' },
  { type: 'EXPENSE', prefix: 'GTO' },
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
  for (const [i, c] of EXPENSE_CATEGORIES.entries()) {
    await prisma.expenseCategory.upsert({
      where: { name: c.name },
      create: { name: c.name, isMerchandise: c.merchandise ?? false, sortOrder: i },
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
