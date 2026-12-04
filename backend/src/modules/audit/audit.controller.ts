import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import {
  AUDIT_ACTIONS,
  type AuditLogDto,
  auditListQuerySchema,
  type Page,
} from '../../contracts/index.js';
import { AuditReadService } from './audit-read.service.js';

@ApiTags('audit')
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditReadService) {}

  /** Постраничный журнал действий. Доступен обеим ролям. */
  @Get('page')
  page(
    @Query({ schema: auditListQuerySchema }) query: z.output<typeof auditListQuerySchema>,
  ): Promise<Page<AuditLogDto>> {
    return this.audit.page(query);
  }

  /** Каталог действий для фильтра. */
  @Get('actions')
  actions(): typeof AUDIT_ACTIONS {
    return AUDIT_ACTIONS;
  }
}
