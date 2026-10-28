import { Module } from '@nestjs/common';
import { ReportsModule } from '../reports/reports.module.js';
import { AssistantController } from './assistant.controller.js';
import { AssistantService } from './assistant.service.js';

@Module({
  imports: [ReportsModule],
  controllers: [AssistantController],
  providers: [AssistantService],
})
export class AssistantModule {}
