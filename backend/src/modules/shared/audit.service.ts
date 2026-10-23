import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, PrismaTx } from '../../prisma/prisma.service.js';

export interface AuditEntry {
  userId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  data?: Prisma.InputJsonValue;
}

/** Registra operaciones relevantes en la bitácora `audit_logs`. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Usa `tx` cuando el registro deba confirmarse junto con la operación. */
  async log(entry: AuditEntry, tx?: PrismaTx) {
    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        userId: entry.userId ?? null,
        entityType: entry.entityType,
        entityId: entry.entityId,
        action: entry.action,
        data: entry.data,
      },
    });
  }

  history(entityType: string, entityId: string) {
    return this.prisma.auditLog.findMany({
      where: { entityType, entityId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        action: true,
        data: true,
        createdAt: true,
        user: { select: { name: true } },
      },
    });
  }
}
