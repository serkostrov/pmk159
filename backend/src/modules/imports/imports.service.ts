import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { decodeUploadName } from '../../common/files/file-name.js';
import { FilesService } from '../../common/files/files.service.js';
import { contains, nullsLast, orderBy, pageArgs, paged, words } from '../../common/list.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import {
  type ColumnMappingDto,
  type HeaderInfoDto,
  IMPORT_COLUMN_ROLES,
  IMPORT_EXTENSIONS,
  type ImportChecksDto,
  type ImportColumnRole,
  type ImportDetails,
  type ImportedPositionDto,
  type ImportKind,
  type ImportListItem,
  type ImportListQuery,
  type ImportMetaDto,
  type ImportObject,
  type ImportPayload,
  type ImportRowKind,
  importPayloadSchema,
  type Page,
  type RowOverridesDto,
} from '../../contracts/index.js';
import { analyzeSheet, COLUMN_ROLE_LABELS, pickSheet, readWorkbook } from '../../core/index.js';
import type { ImportPosition, Import as ImportRow, Prisma } from '../../generated/prisma/client.js';

/** Сметы и КС-2 небольшие; 20 МБ хватает с запасом. */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

type ImportWithProfile = ImportRow & {
  profile: { id: string; name: string } | null;
  object: { id: string; name: string } | null;
  positions?: ImportPosition[];
};

const positionRow = (p: ImportedPositionDto) => ({
  row: p.row,
  kind: p.kind,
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
  excluded: p.excluded,
});

const toPositionDto = (p: ImportPosition): ImportedPositionDto => ({
  id: p.id,
  row: p.row,
  kind: p.kind as ImportedPositionDto['kind'],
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

const listItemOf = (row: ImportWithProfile): ImportListItem => ({
  id: row.id,
  fileName: row.fileName,
  fileSize: row.fileSize,
  kind: row.kind as ImportKind,
  sheetName: row.sheetName,
  createdAt: row.createdAt.toISOString(),
  positionsCount: row.positionsCount,
  works: row.works,
  corrections: row.corrections,
  materials: row.materials,
  negative: row.negative,
  sections: row.sections,
  costSum: row.costSum,
  totalMatch:
    row.totalLabel !== null && row.totalValue !== null
      ? { label: row.totalLabel, value: row.totalValue }
      : null,
  profile: row.profile ? { id: row.profile.id, name: row.profile.name } : null,
  objectId: row.object?.id ?? null,
  objectName: row.object?.name ?? null,
});

const detailsOf = (row: ImportWithProfile): ImportDetails => ({
  ...listItemOf(row),
  sheetNames: row.sheetNames as string[],
  header: row.header as HeaderInfoDto,
  mapping: row.mapping as ColumnMappingDto,
  confidence: row.confidence as Partial<Record<ImportColumnRole, number>>,
  rowOverrides: row.rowOverrides as RowOverridesDto,
  fingerprint: row.fingerprint,
  checks: row.checks as ImportChecksDto,
  meta: row.meta as ImportMetaDto,
  positions: (row.positions ?? []).map(toPositionDto),
});

/** Ключи объекта JSON — строки; ядро ждёт числовые номера строк. */
const rowOverridesToCore = (rows: RowOverridesDto | undefined) =>
  rows
    ? (Object.fromEntries(
        Object.entries(rows).map(([row, kind]) => [Number(row), kind as ImportRowKind]),
      ) as Record<number, ImportRowKind>)
    : undefined;

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot).toLowerCase();
};

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  async upload(
    file: Express.Multer.File | undefined,
    rawPayload: string | undefined,
  ): Promise<ImportDetails> {
    if (!file) throw new BadRequestException('Нет файла');
    const fileName = decodeUploadName(file.originalname).slice(0, 300);
    if (!IMPORT_EXTENSIONS.includes(extensionOf(fileName) as (typeof IMPORT_EXTENSIONS)[number])) {
      throw new BadRequestException('Принимаем только файлы Excel (.xlsx, .xls)');
    }
    const payload = this.parsePayload(rawPayload);

    // SheetJS снисходительно читает почти любой текст как «книгу» — отсекаем не-Excel по сигнатуре
    const isXlsx = extensionOf(fileName) === '.xlsx';
    const signature = file.buffer.subarray(0, 4).toString('hex').toLowerCase();
    if (isXlsx && !signature.startsWith('504b')) {
      throw new BadRequestException(
        'Не удалось прочитать файл. Пересохраните его в Excel (.xlsx) и загрузите снова',
      );
    }
    if (!isXlsx && !signature.startsWith('d0cf') && !signature.startsWith('504b')) {
      throw new BadRequestException(
        'Не удалось прочитать файл. Пересохраните его в Excel (.xlsx) и загрузите снова',
      );
    }

    let workbook: ReturnType<typeof readWorkbook>;
    try {
      workbook = readWorkbook(new Uint8Array(file.buffer));
    } catch {
      throw new BadRequestException(
        'Не удалось прочитать файл. Пересохраните его в Excel (.xlsx) и загрузите снова',
      );
    }

    const grid = workbook.sheets.find((s) => s.sheet === payload.sheetName) ?? pickSheet(workbook);
    if (!grid) throw new BadRequestException('В файле нет листов');
    if (payload.sheetName && grid.sheet !== payload.sheetName) {
      // Лист могли переименовать между разметкой и сохранением — не разбираем молча другой
      throw new BadRequestException(`Лист «${payload.sheetName}» не найден в файле`);
    }

    if (payload.header && payload.header.dataStart >= grid.rows.length) {
      throw new BadRequestException('Начало данных за пределами листа — проверьте границы шапки');
    }
    const outside = Object.values(payload.mapping ?? {}).some((c) => c >= grid.width);
    if (outside) throw new BadRequestException('Колонка разметки за пределами листа');

    // Автоопределение — отдельно от правок: отпечаток формата не должен зависеть от разметки
    const auto = analyzeSheet(grid);
    const analysis = analyzeSheet(grid, {
      header: payload.header,
      mapping: payload.mapping,
      rows: rowOverridesToCore(payload.rowOverrides),
    });
    if (!analysis) {
      throw new BadRequestException(
        'Не нашли шапку таблицы. Укажите строку заголовка на экране разметки и повторите загрузку',
      );
    }
    // Экран разметки не даёт сохранить такое, но API проверяет сам: пустой импорт — это ошибка
    if (analysis.checks.missingRoles.length) {
      const labels = analysis.checks.missingRoles.map((role) => COLUMN_ROLE_LABELS[role]);
      throw new BadRequestException(`Не размечены колонки: ${labels.join(', ')}`);
    }
    if (!analysis.positions.length) {
      throw new BadRequestException('В файле не найдено ни одной позиции — проверьте разметку');
    }
    const fingerprint = auto?.fingerprint ?? analysis.fingerprint;
    const confidence = this.confidenceOf(auto, payload.mapping, analysis.confidence);

    if (payload.profileId) {
      const profile = await this.prisma.importProfile.findUnique({
        where: { id: payload.profileId },
        select: { id: true },
      });
      if (!profile) throw new BadRequestException('Профиль разметки не найден');
    }
    if (payload.objectId) {
      const object = await this.prisma.constructionObject.findUnique({
        where: { id: payload.objectId },
        select: { id: true },
      });
      if (!object) throw new BadRequestException('Объект не найден');
    }

    const fileKey = await this.files.save('imports', file.buffer);
    try {
      const row = await this.prisma.import.create({
        data: {
          fileName,
          fileKey,
          fileSize: file.size,
          kind: analysis.meta.kind,
          sheetName: grid.sheet,
          sheetNames: workbook.sheets.map((s) => s.sheet),
          header: analysis.header,
          mapping: analysis.mapping,
          confidence,
          rowOverrides: payload.rowOverrides ?? {},
          fingerprint,
          meta: analysis.meta,
          checks: analysis.checks,
          positionsCount: analysis.positions.length,
          works: analysis.checks.works,
          corrections: analysis.checks.corrections,
          materials: analysis.checks.materials,
          negative: analysis.checks.negative,
          sections: analysis.checks.sections,
          costSum: analysis.checks.costSum,
          totalLabel: analysis.checks.totalMatch?.label ?? null,
          totalValue: analysis.checks.totalMatch?.value ?? null,
          profileId: payload.profileId ?? null,
          objectId: payload.objectId ?? null,
          positions: {
            create: analysis.positions.map((p) => positionRow(p as ImportedPositionDto)),
          },
        },
        include: {
          profile: { select: { id: true, name: true } },
          object: { select: { id: true, name: true } },
          positions: { orderBy: { row: 'asc' } },
        },
      });
      return detailsOf(row);
    } catch (error) {
      // Файл без записи в БД — мусор на диске
      await this.files.remove(fileKey).catch(() => undefined);
      throw error;
    }
  }

  async list(): Promise<ImportListItem[]> {
    const rows = await this.prisma.import.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        profile: { select: { id: true, name: true } },
        object: { select: { id: true, name: true } },
      },
    });
    return rows.map(listItemOf);
  }

  /** Страница импортов: поиск по имени файла и объекту; фильтры по типу и объекту. */
  async page(query: ImportListQuery): Promise<Page<ImportListItem>> {
    const where: Prisma.ImportWhereInput = {
      kind: query.kind,
      objectId: query.objectId === 'none' ? null : query.objectId,
      AND: words(query.q).map((w) => ({
        OR: [{ fileName: contains(w) }, { object: { name: contains(w) } }],
      })),
    };
    const sort = query.sort ?? 'createdAt';
    const dir = query.dir ?? (sort === 'fileName' ? 'asc' : 'desc');
    const order: Prisma.ImportOrderByWithRelationInput =
      sort === 'costSum' ? { costSum: nullsLast(dir) } : { [sort]: dir };
    return paged(
      query,
      this.prisma.import.count({ where }),
      this.prisma.import.findMany({
        where,
        orderBy: orderBy(order, dir) as Prisma.ImportOrderByWithRelationInput[],
        include: {
          profile: { select: { id: true, name: true } },
          object: { select: { id: true, name: true } },
        },
        ...pageArgs(query),
      }),
      listItemOf,
    );
  }

  async get(id: string): Promise<ImportDetails> {
    const row = await this.prisma.import.findUnique({
      where: { id },
      include: {
        profile: { select: { id: true, name: true } },
        object: { select: { id: true, name: true } },
        positions: { orderBy: { row: 'asc' } },
      },
    });
    if (!row) throw new NotFoundException('Импорт не найден');
    return detailsOf(row);
  }

  /** Привязка импорта к объекту: дата договора станет стартом расстановки дат. */
  async setObject(id: string, body: ImportObject): Promise<ImportDetails> {
    const row = await this.prisma.import.findUnique({ where: { id }, select: { id: true } });
    if (!row) throw new NotFoundException('Импорт не найден');
    if (body.objectId) {
      const object = await this.prisma.constructionObject.findUnique({
        where: { id: body.objectId },
        select: { id: true },
      });
      if (!object) throw new BadRequestException('Объект не найден');
    }
    await this.prisma.$transaction([
      this.prisma.import.update({ where: { id }, data: { objectId: body.objectId } }),
      this.prisma.act.updateMany({ where: { importId: id }, data: { objectId: body.objectId } }),
    ]);
    return this.get(id);
  }

  async openFile(id: string) {
    const row = await this.prisma.import.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Импорт не найден');
    return { fileName: row.fileName, body: await this.files.read(row.fileKey) };
  }

  async remove(id: string): Promise<void> {
    const row = await this.prisma.import.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Импорт не найден');
    await this.prisma.import.delete({ where: { id } });
    await this.files.remove(row.fileKey).catch(() => undefined);
  }

  private parsePayload(raw: string | undefined): ImportPayload {
    if (!raw) throw new BadRequestException('Нет разметки файла');
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new BadRequestException('Разметка файла повреждена');
    }
    const parsed = importPayloadSchema.safeParse(json);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join('; ') || 'Разметка файла неверна',
      );
    }
    return parsed.data;
  }

  /** Уверенность: роли, которые пользователь не менял, — из автоопределения, остальные — 1. */
  private confidenceOf(
    auto: ReturnType<typeof analyzeSheet>,
    mapping: ColumnMappingDto | undefined,
    fallback: ImportDetails['confidence'],
  ): ImportDetails['confidence'] {
    if (!mapping || !auto) return fallback;
    return Object.fromEntries(
      IMPORT_COLUMN_ROLES.map((role) => [
        role,
        mapping[role] === auto.mapping[role] ? (auto.confidence[role] ?? 0) : 1,
      ]),
    ) as ImportDetails['confidence'];
  }
}
