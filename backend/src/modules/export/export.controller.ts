import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { z } from 'zod';
import { Audit, NoAudit } from '../../common/audit/audit.decorators.js';
import {
  actsExportSchema,
  actUpdateSchema,
  DOCX_MIME,
  idSchema,
  type TemplateDto,
  type TemplateUploadResult,
  templateUploadBodySchema,
} from '../../contracts/index.js';
import { ExportService } from './export.service.js';
import { TemplatesService } from './templates.service.js';

const MAX_TEMPLATE_BYTES = 10 * 1024 * 1024;

const disposition = (fileName: string, inline = false) =>
  `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(fileName)}`;

@ApiTags('export')
@Controller()
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  /** Предпросмотр одного акта: тот же docx, но без отметки «выгружен». */
  @Get('imports/:importId/acts/:actId/preview')
  async preview(
    @Param('importId', { schema: idSchema }) importId: string,
    @Param('actId', { schema: idSchema }) actId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.exportService.single(importId, actId, false);
    res.setHeader('Content-Type', DOCX_MIME);
    res.setHeader('Content-Disposition', disposition(file.fileName, true));
    return new StreamableFile(file.buffer);
  }

  /** Предпросмотр с несохранёнными правками формы: документ меняется вместе с полями. */
  @NoAudit()
  @Post('imports/:importId/acts/:actId/preview')
  @HttpCode(200)
  async previewDraft(
    @Param('importId', { schema: idSchema }) importId: string,
    @Param('actId', { schema: idSchema }) actId: string,
    @Body({ schema: actUpdateSchema }) draft: z.output<typeof actUpdateSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.exportService.single(importId, actId, false, draft);
    res.setHeader('Content-Type', DOCX_MIME);
    res.setHeader('Content-Disposition', disposition(file.fileName, true));
    return new StreamableFile(file.buffer);
  }

  /** Один акт: после успешной сборки помечается выгруженным. */
  @Audit('act.export', { id: 'actId' })
  @Get('imports/:importId/acts/:actId/docx')
  async single(
    @Param('importId', { schema: idSchema }) importId: string,
    @Param('actId', { schema: idSchema }) actId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.exportService.single(importId, actId, true);
    res.setHeader('Content-Type', DOCX_MIME);
    res.setHeader('Content-Disposition', disposition(file.fileName));
    return new StreamableFile(file.buffer);
  }

  /** Пакет: zip с отдельными файлами и, по выбору, общим docx. */
  @Audit('act.export', { id: false })
  @Post('imports/:importId/acts/export')
  async package(
    @Param('importId', { schema: idSchema }) importId: string,
    @Body({ schema: actsExportSchema }) body: z.output<typeof actsExportSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.exportService.package(importId, body.actIds, body.combined);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', disposition(file.fileName));
    return new StreamableFile(file.buffer);
  }
}

@ApiTags('export')
@Controller('templates')
export class TemplatesController {
  constructor(private readonly templates: TemplatesService) {}

  @Get()
  list(): Promise<TemplateDto[]> {
    return this.templates.list();
  }

  @Audit('template.create')
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_TEMPLATE_BYTES } }))
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body({ schema: templateUploadBodySchema })
    body: z.output<typeof templateUploadBodySchema>,
  ): Promise<TemplateUploadResult> {
    return this.templates.upload(file, body.name, body.mapping);
  }

  @Audit('template.default')
  @Patch(':id/default')
  setDefault(@Param('id', { schema: idSchema }) id: string): Promise<TemplateDto> {
    return this.templates.setDefault(id);
  }

  @Audit('template.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.templates.remove(id);
  }
}
