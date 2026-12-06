import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { z } from 'zod';
import { Audit } from '../../common/audit/audit.decorators.js';
import {
  idSchema,
  type Page,
  type ReferenceCompareDto,
  type ReferenceImportResult,
  type ReferenceQuarterDto,
  type ReferenceSuggestionsDto,
  type ReferenceWorkDto,
  referenceImportSchema,
  referenceListQuerySchema,
} from '../../contracts/index.js';
import { ReferenceWorksService } from './reference-works.service.js';

@ApiTags('reference')
@Controller('reference-works')
export class ReferenceWorksController {
  constructor(private readonly works: ReferenceWorksService) {}

  @Get()
  list(@Query('quarter') quarter?: string): Promise<ReferenceWorkDto[]> {
    return this.works.list(quarter);
  }

  @Get('page')
  page(
    @Query({ schema: referenceListQuerySchema }) query: z.output<typeof referenceListQuerySchema>,
  ): Promise<Page<ReferenceWorkDto>> {
    return this.works.page(query);
  }

  /** Единицы измерения квартала — для фильтра. */
  @Get('units')
  units(@Query('quarter') quarter?: string): Promise<string[]> {
    return this.works.units(quarter || undefined);
  }

  @Get('quarters')
  quarters(): Promise<ReferenceQuarterDto[]> {
    return this.works.quarters();
  }

  @Get('compare')
  compare(@Query('from') from: string, @Query('to') to: string): Promise<ReferenceCompareDto> {
    return this.works.compare(from, to);
  }

  @Audit('reference.import')
  @Post('import')
  import(
    @Body({ schema: referenceImportSchema })
    body: z.output<typeof referenceImportSchema>,
  ): Promise<ReferenceImportResult> {
    return this.works.import(body);
  }

  /** Квартал целиком: загрузили не тот файл или не тот квартал. */
  @Audit('reference.deleteQuarter', { id: false })
  @Delete('quarter')
  deleteQuarter(@Query('quarter') quarter: string): Promise<{ deleted: number }> {
    return this.works.removeQuarter(quarter);
  }

  /** Одна работа квартала. */
  @Audit('reference.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.works.remove(id);
  }

  @Get('export')
  async export(
    @Query('quarter') quarter: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.works.export(quarter);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    );
    return new StreamableFile(file.buffer);
  }
}

@ApiTags('reference')
@Controller('imports')
export class ImportReferenceController {
  constructor(private readonly works: ReferenceWorksService) {}

  @Get(':id/reference-suggestions')
  suggestions(
    @Param('id', { schema: idSchema }) id: string,
    @Query('quarter') quarter?: string,
  ): Promise<ReferenceSuggestionsDto> {
    return this.works.suggestions(id, quarter);
  }
}
