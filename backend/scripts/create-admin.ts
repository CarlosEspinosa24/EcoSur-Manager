/**
 * Crea el administrador inicial. No existe registro público de administradores.
 *
 * Uso (PowerShell):
 *   $env:ADMIN_EMAIL="tu@correo.com"; $env:ADMIN_NAME="Tu Nombre"; $env:ADMIN_PASSWORD="..."; npm run admin:create
 * o define esas variables en backend/.env, ejecuta el comando y después BÓRRALAS del .env.
 */
import { createPrisma } from './db.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { PASSWORD_RULE, PASSWORD_RULE_MESSAGE } from '../src/modules/auth/auth.dto.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const name = process.env.ADMIN_NAME?.trim() || 'Administrador';
const password = process.env.ADMIN_PASSWORD ?? '';

if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
  console.error('✖ Define ADMIN_EMAIL con un correo válido.');
  process.exit(1);
}
if (!PASSWORD_RULE.test(password)) {
  console.error(`✖ ADMIN_PASSWORD inválida: ${PASSWORD_RULE_MESSAGE}.`);
  process.exit(1);
}

const prisma = createPrisma();
const existing = await prisma.user.findUnique({ where: { email } });
if (existing) {
  console.error(
    `✖ Ya existe un usuario con el correo ${email}. Usa "npm run admin:reset-password" para cambiar su contraseña.`,
  );
  await prisma.$disconnect();
  process.exit(1);
}
const user = await prisma.user.create({
  data: { email, name, passwordHash: await hashPassword(password), role: 'ADMIN' },
});
await prisma.auditLog.create({
  data: { userId: user.id, entityType: 'User', entityId: user.id, action: 'CREATED_BY_CLI' },
});
console.log(`✔ Administrador creado: ${user.email}`);
await prisma.$disconnect();
