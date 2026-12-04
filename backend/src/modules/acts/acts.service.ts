import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import {
  ACT_STATUSES,
  type ActDto,
  type ActMaterialDto,
  type ActStatusDto,
  type ActsOverview,
  type ActUpdate,
} from '../../contracts/index.js';
import {
  type ActMaterial,
  buildActs,
  groupPositions,
  type Position,
  type WorkAct,
} from '../../core/index.js';
import type { Act, ImportPosition } from '../../generated/prisma/client.js';
import { RulesService } from './rules.service.js';

/** Материалы, перепривязанные вручную: материал → id акта или null («без акта»). */
type ManualLinks = Record<string, string | null>;

const toPosition = (p: ImportPosition): Position => ({
  id: p.id,
  row: p.row,
  kind: p.kind as Position['kind'],
  seq: p.seq,
  pos: p.pos,
  name: p.name,
  code: p.code,
  codeNote: p.codeNote,
  unit: p.unit,
  qty: p.qty,
  price: p.price,
  cost: p.cost,
  section: p.section,
  subsection: p.subsection,
  notes: p.notes,
  excluded: p.excluded === 'negative' ? 'negative' : null,
});

const statusOf = (value: string): ActStatusDto =>
  (ACT_STATUSES as readonly string[]).includes(value) ? (value as ActStatusDto) : 'ready';

const toDto = (row: Act): ActDto => ({
  id: row.id,
  importId: row.importId,
  workPositionId: row.workPositionId,
  number: row.number,
  section: row.section,
  subsection: row.subsection,
  works: row.works,
  materials: row.materials as ActMaterialDto[],
  scheme: row.scheme,
  standards: row.standards,
  subsequent: row.subsequent,
  status: statusOf(row.status),
  notes: row.notes,
  order: row.order,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

@Injectable()
export class ActsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rules: RulesService,
  ) {}

  /**
   * Акты импорта. При первом открытии собираются по правилам; дальше не трогаем —
   * ручные правки и удаления живут до «Пересобрать акты» или нового импорта.
   */
  async list(importId: string): Promise<ActDto[]> {
    await this.ensureImport(importId);
    await this.sync(importId);
    const rows = await this.prisma.act.findMany({
      where: { importId },
      orderBy: [{ order: 'asc' }, { number: 'asc' }],
    });
    return rows.map(toDto);
  }

  async recreate(importId: string): Promise<ActDto[]> {
    await this.ensureImport(importId);
    await this.reset(importId);
    await this.sync(importId);
    return this.list(importId);
  }

  async update(actId: string, patch: ActUpdate): Promise<ActDto> {
    const act = await this.prisma.act.findUnique({ where: { id: actId } });
    if (!act) throw new NotFoundException('Акт не найден');
    if (patch.number !== undefined && patch.number !== act.number) {
      const busy = await this.prisma.act.findFirst({
        where: { importId: act.importId, number: patch.number, NOT: { id: actId } },
        select: { id: true },
      });
      if (busy) throw new ConflictException(`Акт №${patch.number} уже есть`);
    }
    const row = await this.prisma.act.update({
      where: { id: actId },
      data: {
        ...(patch.number !== undefined ? { number: patch.number } : {}),
        ...(patch.works !== undefined ? { works: patch.works } : {}),
        ...(patch.materials !== undefined
          ? { materials: patch.materials as ActMaterialDto[] }
          : patch.materialTexts
            ? {
                materials: (act.materials as ActMaterialDto[]).map((m) =>
                  patch.materialTexts?.[m.positionId] !== undefined
                    ? { ...m, name: patch.materialTexts[m.positionId] as string }
                    : m,
                ),
              }
            : {}),
        ...(patch.scheme !== undefined ? { scheme: patch.scheme } : {}),
        ...(patch.standards !== undefined ? { standards: patch.standards } : {}),
        ...(patch.subsequent !== undefined ? { subsequent: patch.subsequent } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.section !== undefined ? { section: patch.section } : {}),
        ...(patch.subsection !== undefined ? { subsection: patch.subsection } : {}),
      },
    });
    return toDto(row);
  }

  /**
   * Ручная перепривязка материала: в другой акт (`actId`) или «без акта» (`null`).
   * Позиция остаётся в акте, откуда её убрали, — этого не хочется: материал убираем.
   */
  async linkMaterial(
    importId: string,
    positionId: string,
    actId: string | null,
  ): Promise<ActDto[]> {
    await this.ensureImport(importId);
    await this.sync(importId);
    const acts = await this.prisma.act.findMany({ where: { importId }, orderBy: { order: 'asc' } });
    if (actId !== null && !acts.some((a) => a.id === actId)) {
      throw new BadRequestException('Акт для перепривязки не из этого импорта');
    }
    const position = await this.prisma.importPosition.findFirst({
      where: { id: positionId, importId },
    });
    if (!position) throw new NotFoundException('Позиция не найдена в этом импорте');

    const material: ActMaterial = {
      positionId,
      name: position.name,
      code: position.code,
      unit: position.unit,
      qty: position.qty,
    };

    await this.prisma.$transaction(
      acts.map((act) => {
        const materials = act.materials as ActMaterialDto[];
        const manual: ManualLinks = {
          ...(act.manualMaterials as ManualLinks),
          [positionId]: actId,
        };
        const has = materials.some((m) => m.positionId === positionId);
        const keep = actId !== null && act.id === actId;
        const next = has ? materials.filter((m) => m.positionId !== positionId) : materials;
        return this.prisma.act.update({
          where: { id: act.id },
          data: { materials: keep ? [...next, material] : next, manualMaterials: manual },
        });
      }),
    );
    return this.list(importId);
  }

  async overview(importId: string): Promise<ActsOverview> {
    const acts = await this.list(importId);
    const [positions, rows] = await Promise.all([
      this.positions(importId),
      this.prisma.act.findMany({ where: { importId }, select: { manualMaterials: true } }),
    ]);
    // Без работы — то, что правила не привязали, и то, что отвязали вручную; кроме
    // материалов, которые сейчас стоят в каком-то акте (в том числе привязанных вручную)
    const inActs = new Set(acts.flatMap((a) => a.materials.map((m) => m.positionId)));
    const manuallyUnlinked = new Set(
      rows.flatMap((r) =>
        Object.entries(r.manualMaterials as ManualLinks)
          .filter(([, actId]) => actId === null)
          .map(([positionId]) => positionId),
      ),
    );
    const byRules = groupPositions(positions).unlinked;
    const ruled = new Set(byRules.map((m) => m.positionId));
    const unlinked = [
      ...byRules,
      ...positions
        .filter((p) => p.id && manuallyUnlinked.has(p.id) && !ruled.has(p.id))
        .map((p) => ({ positionId: p.id as string, code: p.code, name: p.name, reason: 'manual' })),
    ].filter((m) => !inActs.has(m.positionId));
    return {
      importId,
      total: acts.length,
      ready: acts.filter((a) => a.status === 'ready').length,
      noQualityDoc: acts.filter((a) => a.status === 'no_quality_doc').length,
      needsScheme: acts.filter((a) => a.status === 'needs_scheme').length,
      unlinkedMaterials: unlinked.map((m) => ({
        positionId: m.positionId,
        code: m.code,
        name: m.name,
        reason:
          m.reason === 'before_first_work'
            ? 'до первой работы'
            : m.reason === 'manual'
              ? 'отвязан вручную'
              : 'нет работы',
      })),
    };
  }

  /** Все акты всех импортов — без создания новых. */
  async all(): Promise<ActDto[]> {
    const rows = await this.prisma.act.findMany({
      orderBy: [{ importId: 'asc' }, { order: 'asc' }],
    });
    return rows.map(toDto);
  }

  async remove(actId: string): Promise<void> {
    await this.prisma.act.delete({ where: { id: actId } });
  }

  private async ensureImport(importId: string) {
    const row = await this.prisma.import.findUnique({
      where: { id: importId },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Импорт не найден');
  }

  private async positions(importId: string): Promise<Position[]> {
    const rows = await this.prisma.importPosition.findMany({
      where: { importId },
      orderBy: { row: 'asc' },
    });
    return rows.map(toPosition);
  }

  /**
   * Собрать акты, если их у импорта ещё нет. Позиции импорта не меняются, поэтому досоздавать
   * «недостающие» не нужно: иначе удалённый пользователем акт возвращался бы при каждом
   * открытии списка.
   */
  private async sync(importId: string) {
    const exists = await this.prisma.act.findFirst({ where: { importId }, select: { id: true } });
    if (exists) return;
    const [positions, ruleSet] = await Promise.all([
      this.positions(importId),
      this.rules.ruleSet(),
    ]);
    const { acts } = buildActs(positions, { rules: ruleSet });
    if (!acts.length) return;
    // createMany — одним запросом; при гонке двух первых открытий уникальный индекс
    // (importId, workPositionId) не даст задвоить акты
    await this.prisma.act.createMany({
      data: acts.map((act, index) => this.rowData(importId, act, index)),
      skipDuplicates: true,
    });
  }

  private async reset(importId: string) {
    await this.prisma.act.deleteMany({ where: { importId } });
  }

  private rowData(importId: string, act: WorkAct, order: number) {
    return {
      importId,
      workPositionId: act.workPositionId,
      number: act.number,
      section: act.section,
      subsection: act.subsection,
      works: act.works,
      materials: act.materials as ActMaterialDto[],
      scheme: act.scheme,
      standards: act.standards,
      subsequent: act.subsequent,
      status: act.status,
      notes: act.notes,
      manualMaterials: {},
      order,
    };
  }
}
