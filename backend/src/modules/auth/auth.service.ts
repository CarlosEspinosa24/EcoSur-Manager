import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AppException } from '../../common/errors.js';
import { AuditService } from '../shared/audit.service.js';
import { hashPassword, verifyPassword } from './password.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

const invalidCredentials = () =>
  new AppException(
    HttpStatus.UNAUTHORIZED,
    'INVALID_CREDENTIALS',
    'Correo o contraseña incorrectos.',
  );

const invalidRefresh = () =>
  new AppException(
    HttpStatus.UNAUTHORIZED,
    'REFRESH_INVALID',
    'Tu sesión expiró. Inicia sesión nuevamente.',
  );

@Injectable()
export class AuthService {
  // Hash válido de una contraseña aleatoria: se verifica cuando el correo no existe
  // para que la respuesta tarde lo mismo y no revele qué correos están registrados.
  private dummyHash: Promise<string> = hashPassword(randomBytes(16).toString('hex'));

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string, userAgent?: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      await verifyPassword(await this.dummyHash, password);
      throw invalidCredentials();
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        'ACCOUNT_LOCKED',
        `Demasiados intentos fallidos. Intenta de nuevo en ${minutes} minuto(s).`,
      );
    }

    const valid = await verifyPassword(user.passwordHash, password);
    if (!valid || !user.isActive) {
      const attempts = user.failedLoginAttempts + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: attempts >= MAX_FAILED_ATTEMPTS ? 0 : attempts,
          lockedUntil:
            attempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
        },
      });
      if (attempts >= MAX_FAILED_ATTEMPTS) {
        await this.audit.log({
          userId: user.id,
          entityType: 'User',
          entityId: user.id,
          action: 'LOCKED',
        });
      }
      throw invalidCredentials();
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    await this.audit.log({
      userId: user.id,
      entityType: 'User',
      entityId: user.id,
      action: 'LOGIN',
    });

    return this.issueTokens(user, randomUUID(), userAgent);
  }

  /**
   * Rotación de refresh tokens: cada uso entrega uno nuevo y revoca el anterior.
   * Si llega un token ya revocado, alguien pudo haberlo copiado: se revoca toda la familia.
   */
  async refresh(refreshToken: string, userAgent?: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      include: { user: true },
    });
    if (!stored) throw invalidRefresh();

    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.log({
        userId: stored.userId,
        entityType: 'User',
        entityId: stored.userId,
        action: 'REFRESH_TOKEN_REUSE',
      });
      throw invalidRefresh();
    }
    if (stored.expiresAt < new Date() || !stored.user.isActive) throw invalidRefresh();

    // Revocación condicional: si dos solicitudes usan el mismo token a la vez, solo una gana.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) throw invalidRefresh();

    return this.issueTokens(stored.user, stored.familyId, userAgent);
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, name: true, role: true, lastLoginAt: true },
    });
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'WRONG_PASSWORD',
        'La contraseña actual no es correcta.',
      );
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await hashPassword(newPassword) },
      }),
      // Cierra todas las sesiones abiertas en otros dispositivos.
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      userId,
      entityType: 'User',
      entityId: userId,
      action: 'PASSWORD_CHANGED',
    });
  }

  private async issueTokens(
    user: { id: string; email: string; role: string; name: string },
    familyId: string,
    userAgent?: string,
  ) {
    const accessTtl = this.config.getOrThrow<number>('JWT_ACCESS_TTL_SECONDS');
    const refreshDays = this.config.getOrThrow<number>('REFRESH_TOKEN_TTL_DAYS');

    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role: user.role },
      { expiresIn: accessTtl },
    );
    const refreshToken = randomBytes(48).toString('base64url');

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + refreshDays * 86_400_000),
        userAgent: userAgent?.slice(0, 200),
      },
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: accessTtl,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    };
  }
}
