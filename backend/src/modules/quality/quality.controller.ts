import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { z } from 'zod';
import { Audit } from '../../common/audit/audit.decorators.js';
import {
  type ImportQualityReport,
  idSchema,
  type Page,
  PDF_MAX_BYTES,
  type QualityApplyResult,
  type QualityDocumentDto,
  qualityApplySchema,
  qualityDocumentInputSchema,
  qualityListQuerySchema,
} from '../../contracts/index.js';
import { QualityDocumentsService } from './quality-documents.service.js';

@ApiTags('quality')
@Controller('quality-documents')
export class QualityDocumentsController {
  constructor(private readonly documents: QualityDocumentsService) {}

  @Get()
  list(): Promise<QualityDocumentDto[]> {
    return this.documents.list();
  }

  @Get('page')
  page(
    @Query({ schema: qualityListQuerySchema }) query: z.output<typeof qualityListQuerySchema>,
  ): Promise<Page<QualityDocumentDto>> {
    return this.documents.page(query);
  }

  @Audit('quality.create')
  @Post()
  create(
    @Body({ schema: qualityDocumentInputSchema })
    body: z.output<typeof qualityDocumentInputSchema>,
  ): Promise<QualityDocumentDto> {
    return this.documents.create(body);
  }

  @Audit('quality.update')
  @Patch(':id')
  update(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: qualityDocumentInputSchema })
    body: z.output<typeof qualityDocumentInputSchema>,
  ): Promise<QualityDocumentDto> {
    return this.documents.update(id, body);
  }

  @Audit('quality.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.documents.remove(id);
  }

  @Audit('quality.pdf')
  @Post(':id/pdf')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PDF_MAX_BYTES } }))
  attachPdf(
    @Param('id', { schema: idSchema }) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<QualityDocumentDto> {
    return this.documents.attachPdf(id, file);
  }

  @Get(':id/pdf')
  async pdf(
    @Param('id', { schema: idSchema }) id: string,
    @Query('download') download: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.documents.readPdf(id);
    const type = download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${type}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(file.body);
  }
}

@ApiTags('quality')
@Controller('imports')
export class ImportQualityController {
  constructor(private readonly documents: QualityDocumentsService) {}

  @Get(':id/quality')
  report(@Param('id', { schema: idSchema }) id: string): Promise<ImportQualityReport> {
    return this.documents.importReport(id);
  }

  @Audit('quality.apply')
  @Post(':id/quality/apply')
  apply(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: qualityApplySchema }) body: z.output<typeof qualityApplySchema>,
  ): Promise<QualityApplyResult> {
    return this.documents.apply(id, body);
  }
}
