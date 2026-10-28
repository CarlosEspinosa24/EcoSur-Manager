import { Module } from '@nestjs/common';
import { FinanceService } from './finance.service.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
import { SearchService } from './search.service.js';

@Module({
  controllers: [ReportsController],
  providers: [ReportsService, SearchService, FinanceService],
  exports: [ReportsService, FinanceService],
})
export class ReportsModule {}
