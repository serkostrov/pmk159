import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { audit } from '../../common/audit/audit.context.js';
import { diff } from '../../common/audit/diff.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import {
  ACT_STATUSES,
  type ActCreate,
  type ActDto,
  type ActMaterialDto,
  type ActStatusDto,
  type ActsDates,
  type ActsDatesResult,
  type ActsMarks,
  type ActsMarksResult,
  type ActsMerge,
  type ActsOverview,
  type ActUpdate,
  type ImportMetaDto,
  REPRESENTATIVE_ROLE_LABELS,
  type RepresentativeRole,
} from '../../contracts/index.js';
import {
  type ActMaterial,
  assignDates,
  buildActs,
  documentWarning,
  groupPositions,
  maxDate,
  mergeStandards,
  minDate,
  type Position,
  parseDateRu,
  refersToWorks,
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

/** Date из Postgres (@db.Date) → `YYYY-MM-DD` без сдвига часового пояса. */
const isoDate = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);
const dbDate = (value: string | null | undefined) =>
  value === null ? null : value ? new Date(`${value}T00:00:00.000Z`) : undefined;

/** Документы представителей, не действующие на дату акта. */
const warningsFor = (object: ActObject, dates: (string | null)[]): string[] => {
  if (!object) return [];
  const warnings: string[] = [];
  // Документ должен действовать и в начале, и в конце работ: акт подписывают по окончании
  for (const date of new Set(dates.filter((d): d is string => Boolean(d))))
    for (const assignment of object.representatives) {
      const person = assignment.representative;
      const warning = documentWarning(
        person.fullName,
        person.documents.map((d) => ({
          kind: d.kind,
          number: d.number,
          issuedAt: isoDate(d.issuedAt),
          validFrom: isoDate(d.validFrom),
          validTo: isoDate(d.validTo),
        })),
        date,
      );
      if (warning) {
        const role =
          REPRESENTATIVE_ROLE_LABELS[assignment.role as RepresentativeRole] ?? assignment.role;
        warnings.push(`${role}: ${warning}`);
      }
    }
  return [...new Set(warnings)];
};

const statusOf = (value: string): ActStatusDto =>
  (ACT_STATUSES as readonly string[]).includes(value) ? (value as ActStatusDto) : 'ready';

type ActObject = {
  id: string;
  name: string;
  contractDate: Date | null;
  representatives: {
    role: string;
    representative: {
      fullName: string;
      documents: {
        kind: string;
        number: string;
        issuedAt: Date | null;
        validFrom: Date | null;
        validTo: Date | null;
      }[];
    };
  }[];
} | null;

const objectInclude = {
  representatives: {
    include: {
      representative: {
        include: { documents: true },
      },
    },
  },
} as const;

const toDto = (row: Act, object: ActObject = null): ActDto => ({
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
  numberLocked: row.numberLocked,
  startDate: isoDate(row.startDate),
  endDate: isoDate(row.endDate),
  objectId: row.objectId,
  objectName: object?.name ?? null,
  representativeWarnings: warningsFor(object, [isoDate(row.startDate), isoDate(row.endDate)]),
  order: row.order,
  exportedAt: row.exportedAt?.toISOString() ?? null,
  printedAt: row.printedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** Подписи полей акта для журнала действий. */
const ACT_FIELD_LABELS: Record<string, string> = {
  number: 'номер',
  status: 'статус',
  startDate: 'дата начала',
  endDate: 'дата окончания',
  works: 'п.1 работы',
  materials: 'п.3 материалы',
  scheme: 'п.4 схемы',
  standards: 'п.6 нормативы',
  subsequent: 'п.7 последующие работы',
  section: 'раздел',
  subsection: 'подраздел',
};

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
    const [rows, object] = await Promise.all([
      this.prisma.act.findMany({
        where: { importId },
        orderBy: [{ order: 'asc' }, { number: 'asc' }],
      }),
      this.objectOfImport(importId),
    ]);
    return rows.map((row) => toDto(row, object));
  }

  async recreate(importId: string): Promise<ActDto[]> {
    await this.ensureImport(importId);
    const exported = await this.prisma.act.findFirst({
      where: { importId, exportedAt: { not: null } },
      select: { number: true },
    });
    if (exported) {
      throw new ConflictException(`Акт №${exported.number} уже выгружен — пересобрать акты нельзя`);
    }
    await this.reset(importId);
    await this.sync(importId);
    const ctx = audit();
    if (ctx) {
      ctx.summary = 'Акты пересобраны заново';
      ctx.importId = importId;
    }
    return this.list(importId);
  }

  async update(actId: string, patch: ActUpdate): Promise<ActDto> {
    const act = await this.prisma.act.findUnique({ where: { id: actId } });
    if (!act) throw new NotFoundException('Акт не найден');
    if (act.exportedAt) {
      throw new ConflictException('Акт уже выгружен в Word — правки запрещены');
    }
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
        ...(patch.numberLocked !== undefined
          ? { numberLocked: patch.numberLocked }
          : patch.number !== undefined && patch.number !== act.number
            ? { numberLocked: true }
            : {}),
        ...(patch.startDate !== undefined ? { startDate: dbDate(patch.startDate) } : {}),
        ...(patch.endDate !== undefined ? { endDate: dbDate(patch.endDate) } : {}),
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

    // Журнал: что поменялось — { поле: [было, стало] } и подпись «Акт №N — изменены …»
    const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
    const changes = diff(
      {
        number: act.number,
        status: act.status,
        startDate: day(act.startDate),
        endDate: day(act.endDate),
        works: act.works,
        scheme: act.scheme ?? null,
        standards: act.standards,
        subsequent: act.subsequent ?? null,
        section: act.section ?? null,
        subsection: act.subsection ?? null,
      },
      {
        number: patch.number,
        status: patch.status,
        startDate: patch.startDate,
        endDate: patch.endDate,
        works: patch.works,
        scheme: patch.scheme,
        standards: patch.standards,
        subsequent: patch.subsequent,
        section: patch.section,
        subsection: patch.subsection,
      },
    ) as Record<string, unknown>;
    // Материалы сравниваем по сути (позиция, текст, количество, документ качества),
    // а не по JSON: порядок ключей и значения по умолчанию дали бы ложные «изменения»
    const sig = (list: ActMaterialDto[]) =>
      JSON.stringify(list.map((m) => [m.positionId, m.name, m.qty, m.qualityDocumentId ?? null]));
    const beforeMaterials = act.materials as ActMaterialDto[];
    const afterMaterials = row.materials as ActMaterialDto[];
    if (sig(beforeMaterials) !== sig(afterMaterials)) {
      changes.materials = [`${beforeMaterials.length} шт.`, `${afterMaterials.length} шт.`];
    }
    const auditCtx = audit();
    if (auditCtx) {
      const fields = Object.keys(changes).map((k) => ACT_FIELD_LABELS[k] ?? k);
      auditCtx.entityId = actId;
      auditCtx.importId = act.importId;
      auditCtx.summary = fields.length
        ? `Акт №${row.number} — изменены: ${fields.join(', ')}`
        : `Акт №${row.number} — сохранён без изменений`;
      if (fields.length) auditCtx.changes = changes;
    }
    return this.dtoFor(row);
  }

  /** Ручной акт в реестре: без работы из сметы, заполняется в боковой панели. */
  async create(importId: string, input: ActCreate): Promise<ActDto> {
    await this.ensureImport(importId);
    const last = await this.prisma.act.findFirst({
      where: { importId },
      orderBy: { order: 'desc' },
      select: { order: true },
    });
    const number = input.number ?? (await this.nextNumber(importId));
    const imp = await this.prisma.import.findUnique({
      where: { id: importId },
      select: { objectId: true },
    });
    const row = await this.prisma.act.create({
      data: {
        importId,
        objectId: imp?.objectId ?? null,
        workPositionId: `manual-${randomUUID()}`,
        number,
        works: input.works || 'Новый акт',
        section: input.section ?? null,
        subsection: input.subsection ?? null,
        materials: [],
        standards: '',
        status: 'ready',
        notes: [],
        manualMaterials: {},
        order: (last?.order ?? -1) + 1,
        startDate: input.startDate ? dbDate(input.startDate) : null,
        endDate: input.endDate ? dbDate(input.endDate) : null,
      },
    });
    return this.dtoFor(row);
  }

  /**
   * Объединить акты: п.1 через запятую, материалы без дублей по позиции, даты от min до max.
   * Ручные привязки материалов сохраняются; п.7 соседа до объединения пересчитывается на
   * объединённый акт. Номера — только незафиксированные.
   */
  async merge(importId: string, body: ActsMerge): Promise<ActDto[]> {
    await this.ensureImport(importId);
    const ids = [...new Set(body.actIds)];
    const acts = await this.prisma.act.findMany({
      where: { importId, id: { in: ids } },
      orderBy: { order: 'asc' },
    });
    if (acts.length !== ids.length || acts.length < 2) {
      throw new BadRequestException('Для объединения нужны два акта из этого импорта');
    }
    if (acts.some((act) => act.exportedAt)) {
      throw new ConflictException('Среди актов есть выгруженные — объединять их нельзя');
    }
    const target = acts[0];
    const removed = acts.slice(1).map((a) => a.id);
    const mergedWorks = [...new Set(acts.map((a) => a.works).filter(Boolean))].join(', ');
    const mergedMaterials = [
      ...new Map(
        acts.flatMap((a) => a.materials as ActMaterialDto[]).map((m) => [m.positionId, m]),
      ).values(),
    ];
    const manual: ManualLinks = Object.assign(
      {},
      ...acts.map((a) => a.manualMaterials as ManualLinks),
    );
    for (const [positionId, actId] of Object.entries(manual)) {
      if (actId && removed.includes(actId)) manual[positionId] = target.id;
    }
    const schemes = [...new Set(acts.map((a) => a.scheme).filter((s): s is string => !!s))];
    const standards = [...new Set(acts.map((a) => a.standards).filter((s): s is string => !!s))];
    const notes = [...new Set(acts.flatMap((a) => a.notes))];
    const status = acts.some((a) => a.status === 'needs_scheme')
      ? 'needs_scheme'
      : acts.some((a) => a.status === 'no_quality_doc')
        ? 'no_quality_doc'
        : 'ready';

    await this.prisma.$transaction(async (tx) => {
      await tx.act.update({
        where: { id: target.id },
        data: {
          works: mergedWorks,
          materials: mergedMaterials,
          manualMaterials: manual,
          scheme: schemes.length ? schemes.join('; ') : null,
          standards: mergeStandards(standards),
          subsequent: acts.at(-1)?.subsequent ?? null,
          status,
          notes,
          startDate: dbDate(minDate(acts.map((a) => isoDate(a.startDate)))),
          endDate: dbDate(maxDate(acts.map((a) => isoDate(a.endDate)))),
        },
      });
      await tx.act.deleteMany({ where: { id: { in: removed } } });

      // Ручные привязки в остальных актах, которые указывали на удалённые акты
      const rest = await tx.act.findMany({ where: { importId } });
      for (const act of rest) {
        const links = act.manualMaterials as ManualLinks;
        let changed = false;
        for (const [positionId, actId] of Object.entries(links)) {
          if (actId && removed.includes(actId)) {
            links[positionId] = target.id;
            changed = true;
          }
        }
        if (changed) {
          await tx.act.update({ where: { id: act.id }, data: { manualMaterials: links } });
        }
      }

      // п.7 других актов, ссылавшихся на одну из объединённых работ, — на общий акт.
      // п.7 — название без объёма, п.1 — с объёмом: сравниваем через refersToWorks
      for (const act of rest) {
        if (act.id === target.id) continue;
        if (acts.some((a) => refersToWorks(act.subsequent, a.works))) {
          await tx.act.update({ where: { id: act.id }, data: { subsequent: mergedWorks } });
        }
      }
    });

    await this.renumber(importId);
    const ctx = audit();
    if (ctx) {
      ctx.summary = `Объединены акты: ${body.actIds.length} → 1`;
      ctx.changes = { merged: body.actIds.length as unknown, into: 1 };
      ctx.importId = importId;
    }
    return this.list(importId);
  }

  /**
   * Отметки «напечатан» и «скачан». Ставит печать фронтенд после диалога печати, скачивание —
   * сама выгрузка; здесь — ручная отметка и снятие. Без «скачан» акт снова можно править.
   */
  async setMarks(importId: string, body: ActsMarks): Promise<ActsMarksResult> {
    await this.ensureImport(importId);
    const now = new Date();
    const data = {
      ...(body.printed !== undefined ? { printedAt: body.printed ? now : null } : {}),
      ...(body.exported !== undefined ? { exportedAt: body.exported ? now : null } : {}),
    };
    const ids = [...new Set(body.actIds)];
    const result = await this.prisma.act.updateMany({
      where: { importId, id: { in: ids } },
      data,
    });
    const ctx = audit();
    if (ctx) {
      const parts = [
        body.printed !== undefined &&
          (body.printed ? 'отмечены напечатанными' : 'снята отметка печати'),
        body.exported !== undefined &&
          (body.exported ? 'отмечены скачанными' : 'снята отметка скачивания'),
      ].filter(Boolean);
      ctx.summary = `Акты (${result.count} шт.): ${parts.join(', ')}`;
      ctx.changes = {
        affected: result.count as unknown,
        ...(body.printed !== undefined ? { printed: body.printed as unknown } : {}),
        ...(body.exported !== undefined ? { exported: body.exported as unknown } : {}),
      };
      ctx.importId = importId;
    }
    return { updated: result.count };
  }

  /** Перенумеровать только незафиксированные номера; зафиксированные не трогаем. */
  async renumber(importId: string, start = 1): Promise<ActDto[]> {
    await this.ensureImport(importId);
    await this.sync(importId);
    const acts = await this.prisma.act.findMany({
      where: { importId },
      orderBy: [{ order: 'asc' }, { number: 'asc' }],
    });
    const locked = new Set(acts.filter((a) => a.numberLocked || a.exportedAt).map((a) => a.number));
    let next = start;
    const updates: { id: string; number: string }[] = [];
    for (const act of acts) {
      if (act.numberLocked || act.exportedAt) continue;
      while (locked.has(String(next))) next++;
      if (act.number !== String(next)) updates.push({ id: act.id, number: String(next) });
      next++;
    }
    if (updates.length) {
      await this.prisma.$transaction(
        updates.map((u) =>
          this.prisma.act.update({ where: { id: u.id }, data: { number: u.number } }),
        ),
      );
    }
    const ctx = audit();
    if (ctx) {
      ctx.summary = `Перенумерованы акты: ${updates.length} шт.`;
      ctx.changes = { affected: updates.length as unknown };
      ctx.importId = importId;
    }
    return this.list(importId);
  }

  /**
   * Расставить даты по порядку актов. Старт — из договора (этап 4, TODO(заказчик)),
   * пока начало периода КС-2. За период КС-2 не выходим; праздники — встроенная таблица.
   */
  async assignDates(importId: string, body: ActsDates): Promise<ActsDatesResult> {
    const imp = await this.prisma.import.findUnique({
      where: { id: importId },
      select: { meta: true, object: { select: { contractDate: true } } },
    });
    if (!imp) throw new NotFoundException('Импорт не найден');
    await this.sync(importId);
    const meta = imp.meta as ImportMetaDto;
    const periodFrom = parseDateRu(meta.periodFrom);
    const periodTo = parseDateRu(meta.periodTo);
    if (!periodFrom || !periodTo) {
      throw new BadRequestException('В импорте нет периода КС-2 — расставить даты не от чего');
    }
    // Старт: ручная дата → дата договора из объекта → начало периода КС-2. Договор обычно
    // подписан раньше периода, поэтому старт не раньше начала периода: даты — внутри КС-2
    const contractStart = isoDate(imp.object?.contractDate ?? null);
    const wanted = body.startDate ?? contractStart ?? periodFrom;
    const from = maxDate([wanted, periodFrom]) ?? periodFrom;
    if (from > periodTo) throw new BadRequestException('Начало периода позже его окончания');

    // Выгруженные акты ушли заказчику: их даты не трогаем, расставляем остальным
    const acts = await this.prisma.act.findMany({
      where: { importId, exportedAt: null },
      orderBy: [{ order: 'asc' }, { number: 'asc' }],
    });
    if (!acts.length) throw new ConflictException('Все акты уже выгружены — даты не меняются');
    const result = assignDates(acts.length, from, periodTo, body.mode, body.perDay);
    // Акты, которым не хватило рабочих дней, остаются без даты — старые даты не оставляем,
    // иначе в реестре смешаются даты двух расстановок
    const updates = acts.map((act, index) => {
      const date = result.dates[index] ? dbDate(result.dates[index]) : null;
      return this.prisma.act.update({
        where: { id: act.id },
        data: { startDate: date, endDate: date },
      });
    });
    if (updates.length) await this.prisma.$transaction(updates);
    const actCtx = audit();
    if (actCtx) {
      actCtx.summary = `Расставлены даты: ${result.assigned} из ${result.unassigned + result.assigned} актов`;
      actCtx.changes = {
        assigned: result.assigned as unknown,
        unassigned: result.unassigned as unknown,
      };
      actCtx.importId = importId;
    }
    return {
      assigned: result.assigned,
      unassigned: result.unassigned,
      start: from,
      periodFrom,
      periodTo,
      dates: result.used,
    };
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
    // Запрет — только если материал уходит из выгруженного акта или в него
    const touched = acts.filter(
      (act) =>
        act.id === actId ||
        (act.materials as ActMaterialDto[]).some((m) => m.positionId === positionId),
    );
    const locked = touched.find((act) => act.exportedAt);
    if (locked) {
      throw new ConflictException(`Акт №${locked.number} уже выгружен — его материалы не меняются`);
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
      acts
        .filter((act) => !act.exportedAt)
        .map((act) => {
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
    const mctx = audit();
    if (mctx) {
      const target = actId ? acts.find((a) => a.id === actId) : null;
      mctx.summary = `Материал «${position.name}» — ${target ? `в акт №${target.number}` : 'без акта'}`;
      mctx.changes = { positionId, targetActId: actId };
      mctx.importId = importId;
    }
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
    const objects = await this.prisma.import.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.importId))] } },
      select: { id: true, object: { include: objectInclude } },
    });
    const byImport = new Map(objects.map((i) => [i.id, i.object]));
    return rows.map((row) => toDto(row, byImport.get(row.importId) ?? null));
  }

  async remove(actId: string): Promise<void> {
    const act = await this.prisma.act.findUnique({ where: { id: actId } });
    if (!act) throw new NotFoundException('Акт не найден');
    if (act.exportedAt) throw new ConflictException('Выгруженный акт удалять нельзя');
    await this.prisma.act.delete({ where: { id: actId } });
    // После удаления номера незафиксированных актов идут подряд
    await this.renumber(act.importId);
    // Подпись — после renumber: он кладёт в журнал свою
    const ctx = audit();
    if (ctx) {
      ctx.summary = `Удалён акт №${act.number}`;
      ctx.changes = undefined;
      ctx.importId = act.importId;
    }
  }

  private objectOfImport(importId: string): Promise<ActObject> {
    return this.prisma.import
      .findUnique({
        where: { id: importId },
        select: { object: { include: objectInclude } },
      })
      .then((row) => row?.object ?? null);
  }

  private async dtoFor(row: Act): Promise<ActDto> {
    const object = row.objectId
      ? await this.prisma.constructionObject.findUnique({
          where: { id: row.objectId },
          include: objectInclude,
        })
      : await this.objectOfImport(row.importId);
    return toDto(row, object);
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
    const imp = await this.prisma.import.findUnique({
      where: { id: importId },
      select: { actsBuiltAt: true, objectId: true },
    });
    if (!imp || imp.actsBuiltAt) return;
    const [positions, ruleSet] = await Promise.all([
      this.positions(importId),
      this.rules.ruleSet(),
    ]);
    const { acts } = buildActs(positions, { rules: ruleSet });
    // createMany — одним запросом; при гонке двух первых открытий уникальный индекс
    // (importId, workPositionId) не даст задвоить акты
    await this.prisma.$transaction([
      this.prisma.act.createMany({
        data: acts.map((act, index) => this.rowData(importId, act, index, imp.objectId)),
        skipDuplicates: true,
      }),
      this.prisma.import.update({ where: { id: importId }, data: { actsBuiltAt: new Date() } }),
    ]);
  }

  private async reset(importId: string) {
    await this.prisma.$transaction([
      this.prisma.act.deleteMany({ where: { importId } }),
      this.prisma.import.update({ where: { id: importId }, data: { actsBuiltAt: null } }),
    ]);
  }

  /** Свободный целый номер; зафиксированные и занятые пропускаем. */
  private async nextNumber(importId: string): Promise<string> {
    const rows = await this.prisma.act.findMany({ where: { importId }, select: { number: true } });
    const used = new Set(rows.map((r) => r.number));
    let n = 1;
    while (used.has(String(n))) n++;
    return String(n);
  }

  private rowData(importId: string, act: WorkAct, order: number, objectId: string | null) {
    return {
      importId,
      objectId,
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
