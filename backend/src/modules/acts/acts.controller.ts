import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { Audit } from '../../common/audit/audit.decorators.js';
import {
  type ActDto,
  type ActsDatesResult,
  type ActsMarksResult,
  type ActsOverview,
  actCreateSchema,
  actsDatesSchema,
  actsMarksSchema,
  actsMergeSchema,
  actsRenumberSchema,
  actUpdateSchema,
  idSchema,
  materialLinkSchema,
  placeRuleSchema,
  spRuleSchema,
  workLinkSchema,
} from '../../contracts/index.js';
import { ActsService } from './acts.service.js';
import { RulesService } from './rules.service.js';

@ApiTags('acts')
@Controller('imports/:importId/acts')
export class ActsController {
  constructor(private readonly acts: ActsService) {}

  @Get()
  list(@Param('importId', { schema: idSchema }) importId: string): Promise<ActDto[]> {
    return this.acts.list(importId);
  }

  /** Ручной акт в реестре. */
  @Audit('act.create')
  @Post()
  create(
    @Param('importId', { schema: idSchema }) importId: string,
    @Body({ schema: actCreateSchema }) body: z.output<typeof actCreateSchema>,
  ): Promise<ActDto> {
    return this.acts.create(importId, body);
  }

  /** Объединить акты: п.1 через запятую, материалы без дублей, даты min–max. */
  @Audit('act.merge')
  @Post('merge')
  merge(
    @Param('importId', { schema: idSchema }) importId: string,
    @Body({ schema: actsMergeSchema }) body: z.output<typeof actsMergeSchema>,
  ): Promise<ActDto[]> {
    return this.acts.merge(importId, body);
  }

  /** Перенумеровать незафиксированные номера. */
  @Audit('act.renumber')
  @Post('renumber')
  renumber(
    @Param('importId', { schema: idSchema }) importId: string,
    @Body({ schema: actsRenumberSchema }) body: z.output<typeof actsRenumberSchema>,
  ): Promise<ActDto[]> {
    return this.acts.renumber(importId, body.start);
  }

  /** Расставить даты по рабочим дням периода КС-2. */
  @Audit('act.dates')
  @Post('dates')
  dates(
    @Param('importId', { schema: idSchema }) importId: string,
    @Body({ schema: actsDatesSchema }) body: z.output<typeof actsDatesSchema>,
  ): Promise<ActsDatesResult> {
    return this.acts.assignDates(importId, body);
  }

  /** Отметки «напечатан» и «скачан» у выбранных актов: поставить или снять. */
  @Audit('act.marks')
  @Patch('marks')
  marks(
    @Param('importId', { schema: idSchema }) importId: string,
    @Body({ schema: actsMarksSchema }) body: z.output<typeof actsMarksSchema>,
  ): Promise<ActsMarksResult> {
    return this.acts.setMarks(importId, body);
  }

  /** Сводка: сколько готовых, сколько требуют схемы, какие материалы без работы. */
  @Get('overview')
  overview(@Param('importId', { schema: idSchema }) importId: string): Promise<ActsOverview> {
    return this.acts.overview(importId);
  }

  /** Заново собрать акты по правилам (ручные правки этого импорта теряются). */
  @Audit('act.recreate')
  @Post('recreate')
  recreate(@Param('importId', { schema: idSchema }) importId: string): Promise<ActDto[]> {
    return this.acts.recreate(importId);
  }

  /** Ручная перепривязка материала: другой акт (actId) или «без акта» (null). */
  @Audit('act.materials')
  @Patch('materials')
  linkMaterial(
    @Param('importId', { schema: idSchema }) importId: string,
    @Body({ schema: materialLinkSchema }) body: z.output<typeof materialLinkSchema>,
  ): Promise<ActDto[]> {
    return this.acts.linkMaterial(importId, body.positionId, body.actId);
  }
}

@ApiTags('acts')
@Controller('acts')
export class ActController {
  constructor(private readonly acts: ActsService) {}

  @Get()
  all(): Promise<ActDto[]> {
    return this.acts.all();
  }

  @Audit('act.update')
  @Patch(':id')
  update(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: actUpdateSchema }) body: z.output<typeof actUpdateSchema>,
  ): Promise<ActDto> {
    return this.acts.update(id, body);
  }

  @Audit('act.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.acts.remove(id);
  }
}

/** Связи работ для п.7 — п.7 заполняется только по ним. */
@ApiTags('acts')
@Controller('work-links')
export class WorkLinksController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  list() {
    return this.rules.links();
  }

  @Audit('work_link.create')
  @Post()
  save(@Body({ schema: workLinkSchema }) body: z.output<typeof workLinkSchema>) {
    return this.rules.saveLink(body);
  }

  @Audit('work_link.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.rules.removeLink(id);
  }
}

/** Места в родительном падеже для п.1. */
@ApiTags('acts')
@Controller('place-rules')
export class PlaceRulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  list() {
    return this.rules.places();
  }

  @Audit('place_rule.create')
  @Post()
  save(@Body({ schema: placeRuleSchema }) body: z.output<typeof placeRuleSchema>) {
    return this.rules.savePlace(body);
  }

  @Audit('place_rule.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.rules.removePlace(id);
  }
}

/** СП и СНиП по сборнику ГЭСН для п.6. */
@ApiTags('acts')
@Controller('sp-rules')
export class SpRulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  list() {
    return this.rules.spRules();
  }

  @Audit('sp_rule.create')
  @Post()
  save(@Body({ schema: spRuleSchema }) body: z.output<typeof spRuleSchema>) {
    return this.rules.saveSpRule(body);
  }

  @Audit('sp_rule.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.rules.removeSpRule(id);
  }
}
