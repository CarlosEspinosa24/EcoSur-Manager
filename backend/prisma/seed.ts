/** Carga la configuración base. Uso: npm run db:seed */
import { createPrisma } from '../scripts/db.js';
import { seedBase } from './seed-base.js';

const prisma = createPrisma();
await seedBase(prisma);
console.log('✔ Configuración base cargada (categorías, métodos de pago, folios).');
await prisma.$disconnect();
