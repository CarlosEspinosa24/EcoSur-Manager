/**
 * Procedimiento de recuperación de acceso: restablece la contraseña de un administrador.
 * Requiere acceso al servidor (terminal + DATABASE_URL), por lo que no puede usarse desde internet.
 * Cierra todas las sesiones abiertas de ese usuario y lo desbloquea.
 *
 * Uso (PowerShell):
 *   $env:ADMIN_EMAIL="tu@correo.com"; $env:ADMIN_PASSWORD="NuevaClave123"; npm run admin:reset-password
 */
import { createPrisma } from './db.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { PASSWORD_RULE, PASSWORD_RULE_MESSAGE } from '../src/modules/auth/auth.dto.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? '';

if (!email) {
  console.error('✖ Define ADMIN_EMAIL.');
  process.exit(1);
}
if (!PASSWORD_RULE.test(password)) {
  console.error(`✖ ADMIN_PASSWORD inválida: ${PASSWORD_RULE_MESSAGE}.`);
  process.exit(1);
}

const prisma = createPrisma();
const user = await prisma.user.findUnique({ where: { email } });
if (!user) {
  console.error(`✖ No existe un usuario con el correo ${email}.`);
  await prisma.$disconnect();
  process.exit(1);
}
await prisma.$transaction([
  prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(password),
      failedLoginAttempts: 0,
      lockedUntil: null,
      isActive: true,
    },
  }),
  prisma.refreshToken.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  }),
  prisma.auditLog.create({
    data: {
      userId: user.id,
      entityType: 'User',
      entityId: user.id,
      action: 'PASSWORD_RESET_BY_CLI',
    },
  }),
]);
console.log(`✔ Contraseña restablecida para ${email}. Se cerraron sus sesiones abiertas.`);
await prisma.$disconnect();
