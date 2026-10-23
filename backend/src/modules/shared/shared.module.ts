import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { FolioService } from './folio.service.js';
import { StorageService } from './storage.service.js';

@Global()
@Module({
  providers: [AuditService, FolioService, StorageService],
  exports: [AuditService, FolioService, StorageService],
})
export class SharedModule {}
