import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { validateEnv } from './config/env.validation.js';
import { AssistantModule } from './modules/assistant/assistant.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { QuotesModule } from './modules/quotes/quotes.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { ExpensesModule } from './modules/expenses/expenses.module.js';
import { SalesModule } from './modules/sales/sales.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { ServiceOrdersModule } from './modules/service-orders/service-orders.module.js';
import { WarrantiesModule } from './modules/warranties/warranties.module.js';
import { HealthController } from './modules/health/health.controller.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { SharedModule } from './modules/shared/shared.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv, cache: true }),
    // Límite general: 300 solicitudes por minuto por IP. Login y otras rutas sensibles
    // tienen límites más estrictos con @Throttle.
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }],
      // Solo las pruebas automatizadas lo desactivan (test/setup-env.ts).
      skipIf: () => process.env.THROTTLE_DISABLED === 'true',
    }),
    PrismaModule,
    SharedModule,
    AuthModule,
    SettingsModule,
    CustomersModule,
    CatalogModule,
    QuotesModule,
    DocumentsModule,
    SalesModule,
    ServiceOrdersModule,
    WarrantiesModule,
    ExpensesModule,
    ReportsModule,
    AssistantModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
