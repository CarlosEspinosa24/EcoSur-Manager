/**
 * Se ejecuta UNA vez antes de las pruebas de integración: aplica las migraciones
 * pendientes a la base de pruebas con `migrate deploy` (no destructivo, nunca borra datos).
 * Las pruebas usan datos únicos por ejecución, así que no requieren una base vacía.
 */
import 'dotenv/config';
import { execSync } from 'node:child_process';

export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('Define TEST_DATABASE_URL en backend/.env');
  // Candado: las pruebas solo corren contra una base cuyo nombre indique que es de pruebas.
  const dbName = new URL(url).pathname.slice(1);
  if (!dbName.includes('test')) {
    throw new Error(
      `TEST_DATABASE_URL debe apuntar a una base cuyo nombre contenga "test" (actual: ${dbName})`,
    );
  }
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
}
