import { Module } from '@nestjs/common';
import { PaymentsService } from './payments.service.js';
import { PaymentsController, SalesController } from './sales.controller.js';
import { SalesService } from './sales.service.js';

@Module({
  controllers: [SalesController, PaymentsController],
  providers: [SalesService, PaymentsService],
  exports: [SalesService],
})
export class SalesModule {}
