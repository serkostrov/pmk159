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
  type ImportDetails,
  type ImportListItem,
  type ImportProfileDto,
  idSchema,
  importListQuerySchema,
  importObjectSchema,
  importProfileRenameSchema,
  importProfileSaveSchema,
  importUploadBodySchema,
  type Page,
} from '../../contracts/index.js';
import { ImportProfilesService } from './import-profiles.service.js';
import { ImportsService, MAX_IMPORT_BYTES } from './imports.service.js';

@ApiTags('imports')
@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get()
  list(): Promise<ImportListItem[]> {
    return this.imports.list();
  }

  @Get('page')
  page(
    @Query({ schema: importListQuerySchema }) query: z.output<typeof importListQuerySchema>,
  ): Promise<Page<ImportListItem>> {
    return this.imports.page(query);
  }

  /** multipart: файл Excel + поле `payload` — JSON с листом и разметкой. */
  @Audit('import.create')
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES } }))
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body({ schema: importUploadBodySchema }) body: z.output<typeof importUploadBodySchema>,
  ): Promise<ImportDetails> {
    return this.imports.upload(file, body.payload);
  }

  @Get(':id')
  get(@Param('id', { schema: idSchema }) id: string): Promise<ImportDetails> {
    return this.imports.get(id);
  }

  /** Связать импорт с объектом: из карточки берутся шапка и дата договора. */
  @Audit('import.update')
  @Patch(':id/object')
  setObject(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: importObjectSchema }) body: z.output<typeof importObjectSchema>,
  ): Promise<ImportDetails> {
    return this.imports.setObject(id, body);
  }

  /** Исходный файл — чтобы скачать и сверить с тем, что загружали. */
  @Get(':id/file')
  async file(
    @Param('id', { schema: idSchema }) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { fileName, body } = await this.imports.openFile(id);
    const type = fileName.toLowerCase().endsWith('.xls')
      ? 'application/vnd.ms-excel'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    res.setHeader('Content-Type', type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(body);
  }

  @Audit('import.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.imports.remove(id);
  }
}

@ApiTags('imports')
@Controller('import-profiles')
export class ImportProfilesController {
  constructor(private readonly profiles: ImportProfilesService) {}

  @Get()
  list(): Promise<ImportProfileDto[]> {
    return this.profiles.list();
  }

  /** Сохранение разметки: тот же формат (отпечаток + лист) обновляет существующий профиль. */
  @Audit('profile.create')
  @Post()
  save(
    @Body({ schema: importProfileSaveSchema }) body: z.output<typeof importProfileSaveSchema>,
  ): Promise<ImportProfileDto> {
    return this.profiles.save(body);
  }

  @Audit('profile.update')
  @Patch(':id')
  rename(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: importProfileRenameSchema }) body: z.output<typeof importProfileRenameSchema>,
  ): Promise<ImportProfileDto> {
    return this.profiles.rename(id, body.name);
  }

  @Audit('profile.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.profiles.remove(id);
  }
}
