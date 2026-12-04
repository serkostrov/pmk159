import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { type PlaceRuleDto, type SpRuleDto, type WorkLinkDto } from '../../contracts/index.js';
import { defaultRules, type RuleSet } from '../../core/index.js';
import type { PlaceRule, SpRule, WorkLink } from '../../generated/prisma/client.js';

const toLink = (row: WorkLink): WorkLinkDto => ({
  id: row.id,
  field: row.field === 'code' ? 'code' : 'name',
  from: row.from,
  to: row.to,
  note: row.note,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const toPlace = (row: PlaceRule): PlaceRuleDto => ({
  id: row.id,
  source: row.source,
  place: row.place,
});

const toSp = (row: SpRule): SpRuleDto => ({
  id: row.id,
  prefix: row.prefix,
  standards: row.standards,
});

/**
 * Справочники правил актов: связи работ (п.7), места в родительном падеже (п.1), СП по
 * сборникам (п.6). Пока правятся через API; экрана правки — этап 6.
 */
@Injectable()
export class RulesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Набор правил для ядра: встроенные значения плюс записи из базы. */
  async ruleSet(): Promise<RuleSet> {
    const [links, places, sp] = await Promise.all([
      this.prisma.workLink.findMany(),
      this.prisma.placeRule.findMany(),
      this.prisma.spRule.findMany(),
    ]);
    const base = defaultRules();
    const spByPrefix = new Map(base.spRules.map((rule) => [rule.prefix, rule.standards]));
    for (const rule of sp) spByPrefix.set(rule.prefix, rule.standards);
    return {
      ...base,
      links: links.map((l) => ({
        from: l.from,
        to: l.to,
        field: l.field === 'code' ? 'code' : 'name',
      })),
      places: places.map((p) => ({ source: p.source, place: p.place })),
      spRules: [...spByPrefix].map(([prefix, standards]) => ({ prefix, standards })),
    };
  }

  async links(): Promise<WorkLinkDto[]> {
    const rows = await this.prisma.workLink.findMany({ orderBy: { from: 'asc' } });
    return rows.map(toLink);
  }

  async saveLink(input: {
    field: 'code' | 'name';
    from: string;
    to: string;
    note?: string | null;
  }) {
    const row = await this.prisma.workLink.upsert({
      where: { field_from: { field: input.field, from: input.from } },
      update: { to: input.to, note: input.note ?? null },
      create: { field: input.field, from: input.from, to: input.to, note: input.note ?? null },
    });
    return toLink(row);
  }

  async removeLink(id: string): Promise<void> {
    await this.prisma.workLink.delete({ where: { id } });
  }

  async places(): Promise<PlaceRuleDto[]> {
    const rows = await this.prisma.placeRule.findMany({ orderBy: { source: 'asc' } });
    return rows.map(toPlace);
  }

  async savePlace(input: { source: string; place: string }) {
    const row = await this.prisma.placeRule.upsert({
      where: { source: input.source },
      update: { place: input.place },
      create: input,
    });
    return toPlace(row);
  }

  async removePlace(id: string): Promise<void> {
    await this.prisma.placeRule.delete({ where: { id } });
  }

  async spRules(): Promise<SpRuleDto[]> {
    const rows = await this.prisma.spRule.findMany({ orderBy: { prefix: 'asc' } });
    return rows.map(toSp);
  }

  async saveSpRule(input: { prefix: string; standards: string }) {
    const row = await this.prisma.spRule.upsert({
      where: { prefix: input.prefix },
      update: { standards: input.standards },
      create: input,
    });
    return toSp(row);
  }

  async removeSpRule(id: string): Promise<void> {
    const row = await this.prisma.spRule.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Правило не найдено');
    await this.prisma.spRule.delete({ where: { id } });
  }
}
