import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Cliente de Prisma compartido por toda la aplicación.
 * Prisma 7 se conecta a PostgreSQL mediante el "driver adapter" de `pg`.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({ connectionString: config.getOrThrow<string>('DATABASE_URL') }),
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

/** Cliente dentro de una transacción interactiva (`prisma.$transaction(async (tx) => ...)`). */
export type PrismaTx = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];
