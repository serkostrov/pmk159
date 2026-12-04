import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { idSchema, XLSX_MIME } from '../../contracts/index.js';
import { MergeExcelService } from './merge-excel.service.js';

const disposition = (fileName: string) =>
  `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`;

@ApiTags('merge')
@Controller('imports/:importId')
export class MergeExcelController {
  constructor(private readonly mergeExcel: MergeExcelService) {}

  /** Excel для старого слияния Word: лист «работы» с полями заказчика. */
  @Get('merge/export')
  async export(
    @Param('importId', { schema: idSchema }) importId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.mergeExcel.export(importId);
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', disposition(file.fileName));
    return new StreamableFile(file.buffer);
  }
}
