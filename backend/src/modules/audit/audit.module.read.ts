import { Module } from '@nestjs/common';
import { AuditController } from './audit.controller.js';
import { AuditReadService } from './audit-read.service.js';

@Module({ controllers: [AuditController], providers: [AuditReadService] })
export class AuditModuleRead {}
