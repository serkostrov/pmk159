import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { audit } from '../../common/audit/audit.context.js';
import { contains, orderBy, pageArgs, paged, words } from '../../common/list.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type {
  Page,
  ReferenceCompareDto,
  ReferenceImport,
  ReferenceImportResult,
  ReferenceListQuery,
  ReferenceQuarterDto,
  ReferenceSuggestionsDto,
  ReferenceWorkDto,
} from '../../contracts/index.js';
import {
  applyReferenceName,
  findReferenceCandidates,
  normalizeWorkCode,
} from '../../core/index.js';
import type { Prisma, ReferenceWork } from '../../generated/prisma/client.js';
import { ActsService } from '../acts/acts.service.js';

const toDto = (row: ReferenceWork): ReferenceWorkDto => ({
  id: row.id,
  quarter: row.quarter,
  code: row.code,
  name: row.name,
  unit: row.unit,
});

@Injectable()
export class ReferenceWorksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly acts: ActsService,
  ) {}

  async list(quarter?: string): Promise<ReferenceWorkDto[]> {
    const rows = await this.prisma.referenceWork.findMany({
      where: quarter ? { quarter } : undefined,
      orderBy: [{ quarter: 'desc' }, { code: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toDto);
  }

  /** Страница квартала: поиск по коду и наименованию (все слова), фильтр по единице измерения. */
  async page(query: ReferenceListQuery): Promise<Page<ReferenceWorkDto>> {
    const where: Prisma.ReferenceWorkWhereInput = {
      quarter: query.quarter,
      unit: query.unit,
      AND: words(query.q).map((w) => ({ OR: [{ code: contains(w) }, { name: contains(w) }] })),
    };
    const sort = query.sort ?? 'code';
    const dir = query.dir ?? 'asc';
    return paged(
      query,
      this.prisma.referenceWork.count({ where }),
      this.prisma.referenceWork.findMany({
        where,
        orderBy: orderBy(
          { [sort]: dir } as Prisma.ReferenceWorkOrderByWithRelationInput,
          dir,
        ) as Prisma.ReferenceWorkOrderByWithRelationInput[],
        ...pageArgs(query),
      }),
      toDto,
    );
  }

  /** Единицы измерения квартала — для фильтра. */
  async units(quarter?: string): Promise<string[]> {
    const rows = await this.prisma.referenceWork.groupBy({
      by: ['unit'],
      where: { quarter, unit: { not: '' } },
      orderBy: { unit: 'asc' },
    });
    return rows.map((row) => row.unit);
  }

  async quarters(): Promise<ReferenceQuarterDto[]> {
    const rows = await this.prisma.referenceWork.groupBy({
      by: ['quarter'],
      _count: { _all: true },
      orderBy: { quarter: 'desc' },
    });
    return rows.map((row) => ({ quarter: row.quarter, count: row._count._all }));
  }

  /** Импорт квартала: старые строки этого квартала заменяются целиком. */
  async import(body: ReferenceImport): Promise<ReferenceImportResult> {
    const byKey = new Map<string, { code: string; name: string; unit: string }>();
    let duplicates = 0;
    for (const row of body.rows) {
      const key = normalizeWorkCode(row.code) || `name:${row.name.toLowerCase()}`;
      if (byKey.has(key)) duplicates++;
      byKey.set(key, { code: row.code, name: row.name, unit: row.unit });
    }
    const rows = [...byKey.values()];
    if (!rows.length) throw new BadRequestException('В файле нет работ');
    await this.prisma.$transaction([
      this.prisma.referenceWork.deleteMany({ where: { quarter: body.quarter } }),
      this.prisma.referenceWork.createMany({
        data: rows.map((row) => ({ ...row, quarter: body.quarter })),
      }),
    ]);
    return { quarter: body.quarter, imported: rows.length, duplicates };
  }

  /** Удалить одну работу. Акты, куда название уже подставили, не меняются. */
  async remove(id: string): Promise<void> {
    const row = await this.prisma.referenceWork.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Работа не найдена');
    await this.prisma.referenceWork.delete({ where: { id } });
    const ctx = audit();
    if (ctx) ctx.summary = `Трансмет ${row.quarter}: удалена работа ${row.code || row.name}`;
  }

  /** Удалить квартал целиком. Акты, куда названия уже подставили, не меняются. */
  async removeQuarter(quarter: string | undefined): Promise<{ deleted: number }> {
    if (!quarter?.trim()) throw new BadRequestException('Не указан квартал');
    const { count } = await this.prisma.referenceWork.deleteMany({ where: { quarter } });
    if (!count) throw new NotFoundException('В этом квартале нет работ');
    const ctx = audit();
    if (ctx) ctx.summary = `Трансмет: удалён квартал ${quarter}, работ: ${count}`;
    return { deleted: count };
  }

  async export(quarter: string): Promise<{ buffer: Buffer; fileName: string }> {
    const rows = await this.list(quarter);
    if (!rows.length) throw new NotFoundException('В этом квартале нет работ');
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(
      rows.map((row) => ({
        Код: row.code,
        Наименование: row.name,
        'Ед. изм.': row.unit,
        Квартал: row.quarter,
      })),
      { header: ['Код', 'Наименование', 'Ед. изм.', 'Квартал'] },
    );
    XLSX.utils.book_append_sheet(wb, sheet, 'Трансмет');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return { buffer, fileName: `Трансмет_${quarter}.xlsx` };
  }

  async compare(from: string, to: string): Promise<ReferenceCompareDto> {
    if (from === to) throw new BadRequestException('Выберите два разных квартала');
    const [beforeRows, afterRows] = await Promise.all([this.list(from), this.list(to)]);
    if (!beforeRows.length || !afterRows.length) {
      throw new NotFoundException('В одном из кварталов нет работ');
    }
    const keyOf = (row: ReferenceWorkDto) =>
      normalizeWorkCode(row.code) || `name:${row.name.toLowerCase()}`;
    const before = new Map(beforeRows.map((row) => [keyOf(row), row]));
    const after = new Map(afterRows.map((row) => [keyOf(row), row]));
    const added = afterRows.filter((row) => !before.has(keyOf(row)));
    const removed = beforeRows.filter((row) => !after.has(keyOf(row)));
    const changed: ReferenceCompareDto['changed'] = [];
    for (const [key, oldRow] of before) {
      const newRow = after.get(key);
      if (!newRow) continue;
      if (newRow.name !== oldRow.name || newRow.unit !== oldRow.unit) {
        changed.push({ before: oldRow, after: newRow });
      }
    }
    return { from, to, added, removed, changed };
  }

  /** Подсказки для п.1: сопоставляем работу акта с последним кварталом базы. */
  async suggestions(importId: string, quarter?: string): Promise<ReferenceSuggestionsDto> {
    const importRow = await this.prisma.import.findUnique({
      where: { id: importId },
      select: { id: true },
    });
    if (!importRow) throw new NotFoundException('Импорт не найден');
    // Акты могли ещё не собираться: list() синхронизирует их по правилам
    await this.acts.list(importId);
    const selected =
      quarter ??
      (
        await this.prisma.referenceWork.findFirst({
          orderBy: { quarter: 'desc' },
          select: { quarter: true },
        })
      )?.quarter ??
      null;
    if (!selected) return { quarter: null, suggestions: [] };

    const [acts, positions, references] = await Promise.all([
      this.prisma.act.findMany({ where: { importId }, orderBy: { order: 'asc' } }),
      this.prisma.importPosition.findMany({ where: { importId } }),
      this.prisma.referenceWork.findMany({ where: { quarter: selected } }),
    ]);
    const byId = new Map(positions.map((position) => [position.id, position]));
    const suggestions = acts.flatMap((act) => {
      const position = byId.get(act.workPositionId);
      if (!position) return [];
      const candidates = findReferenceCandidates(
        { code: position.code, name: position.name, unit: position.unit },
        references,
      );
      if (!candidates.length) return [];
      return [
        {
          actId: act.id,
          number: act.number,
          currentWorks: act.works,
          workCode: position.code,
          workName: position.name,
          candidates: candidates.map((candidate) => ({
            ...toDto(candidate.work),
            score: candidate.score,
            reason: candidate.reason,
            suggestedWorks: applyReferenceName(act.works, candidate.work.name, position.name),
          })),
        },
      ];
    });
    return { quarter: selected, suggestions };
  }
}
