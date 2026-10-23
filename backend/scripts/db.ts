import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

/** Cliente de Prisma para scripts de línea de comandos (fuera de NestJS). */
export function createPrisma(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL no está definida');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}
