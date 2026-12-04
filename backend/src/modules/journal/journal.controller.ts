import { Controller, Get, Param, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  idSchema,
  type JournalDto,
  type JournalGrouping,
  type RegistryDto,
  XLSX_MIME,
} from '../../contracts/index.js';
import { JournalService } from './journal.service.js';

const groupingOf = (value?: string): JournalGrouping => (value === 'act' ? 'act' : 'day');
const disposition = (fileName: string) =>
  `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`;

@ApiTags('journal')
@Controller('imports/:importId')
export class JournalController {
  constructor(private readonly journalService: JournalService) {}

  /** Журнал работ: `group=day` (по умолчанию) или `group=act`. */
  @Get('journal')
  journal(
    @Param('importId', { schema: idSchema }) importId: string,
    @Query('group') group?: string,
  ): Promise<JournalDto> {
    return this.journalService.journal(importId, groupingOf(group));
  }

  @Get('journal/export')
  async journalExport(
    @Param('importId', { schema: idSchema }) importId: string,
    @Query('group') group: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.journalService.journalExport(importId, groupingOf(group));
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', disposition(file.fileName));
    return new StreamableFile(file.buffer);
  }

  /** Реестр ИД: СРО из справочника, затем акты с экземплярами и листами. */
  @Get('registry')
  registry(@Param('importId', { schema: idSchema }) importId: string): Promise<RegistryDto> {
    return this.journalService.registry(importId);
  }

  @Get('registry/export')
  async registryExport(
    @Param('importId', { schema: idSchema }) importId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.journalService.registryExport(importId);
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', disposition(file.fileName));
    return new StreamableFile(file.buffer);
  }
}
