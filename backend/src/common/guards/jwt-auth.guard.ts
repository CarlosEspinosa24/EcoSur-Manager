import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AppException } from '../errors.js';
import { AuthenticatedRequest, IS_PUBLIC_KEY } from '../decorators/auth.decorators.js';

interface AccessPayload {
  sub: string;
  email: string;
  role: string;
}

/**
 * Guard global: exige un access token válido en `Authorization: Bearer <token>`
 * y verifica en la base que el usuario siga activo.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'AUTH_REQUIRED', 'Debes iniciar sesión.');
    }

    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token);
    } catch (err) {
      const expired = err instanceof Error && err.name === 'TokenExpiredError';
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        expired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
        expired ? 'Tu sesión expiró.' : 'Sesión no válida.',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, isActive: true },
    });
    if (!user || !user.isActive) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'USER_INACTIVE', 'Usuario no autorizado.');
    }

    req.user = { id: user.id, email: user.email, role: user.role };
    return true;
  }
}
