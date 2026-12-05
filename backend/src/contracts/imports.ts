/**
 * Контракты импорта сметы / КС-2 и профилей разметки (docs/PLAN.md, разделы 3–4).
 * Схемы принимают то, что приходит с экрана разметки: шапку, роли колонок и типы строк.
 */
import { z } from 'zod';
import { idSchema, requiredText } from './common.js';

export const IMPORT_COLUMN_ROLES = [
  'seq',
  'pos',
  'name',
  'code',
  'unit',
  'qty',
  'price',
  'cost',
] as const;
export type ImportColumnRole = (typeof IMPORT_COLUMN_ROLES)[number];

export const IMPORT_ROW_KINDS = [
  'meta',
  'header',
  'empty',
  'section',
  'subsection',
  'work',
  'correction',
  'material',
  'note',
  'total',
  'other',
] as const;
export type ImportRowKind = (typeof IMPORT_ROW_KINDS)[number];

export type ImportPositionKind = 'work' | 'correction' | 'material';

const index = z.number().int().min(0).max(16_384);

export const columnMappingSchema = z.object({
  seq: index.optional(),
  pos: index.optional(),
  name: index.optional(),
  code: index.optional(),
  unit: index.optional(),
  qty: index.optional(),
  price: index.optional(),
  cost: index.optional(),
});
export type ColumnMappingDto = z.infer<typeof columnMappingSchema>;

/** Типы строк приходят из JSON объекта: ключи — номера строк строками. */
export const rowOverridesSchema = z.record(
  z.string().regex(/^\d+$/, 'Ключ — номер строки'),
  z.enum(IMPORT_ROW_KINDS),
);
export type RowOverridesDto = z.infer<typeof rowOverridesSchema>;

export const headerInfoSchema = z
  .object({
    start: index,
    end: index,
    dataStart: index,
  })
  .refine((h) => h.end >= h.start, {
    message: 'Конец шапки не может быть выше её начала',
    path: ['end'],
  })
  .refine((h) => h.dataStart > h.end, {
    message: 'Данные начинаются после шапки',
    path: ['dataStart'],
  });
export type HeaderInfoDto = z.infer<typeof headerInfoSchema>;

/** Что присылает экран разметки вместе с файлом. */
export const importPayloadSchema = z.object({
  sheetName: z.string().trim().min(1, 'Выберите лист').max(200),
  header: headerInfoSchema.optional(),
  mapping: columnMappingSchema.optional(),
  rowOverrides: rowOverridesSchema.optional(),
  /** Профиль, из которого взята разметка, — для истории импорта */
  profileId: idSchema.optional(),
  /** Объект, к которому сразу привязать КС-2: из карточки берутся шапка актов и дата договора */
  objectId: idSchema.optional(),
});
export type ImportPayload = z.infer<typeof importPayloadSchema>;

/** Поле multipart-запроса: JSON с `ImportPayload`. */
export const importUploadBodySchema = z.object({
  payload: z.string().max(200_000).optional(),
});

export type ImportKind = 'ks2' | 'estimate' | 'unknown';

export type ImportMetaDto = {
  kind: ImportKind;
  title: string | null;
  object: string | null;
  number: string | null;
  date: string | null;
  periodFrom: string | null;
  periodTo: string | null;
};

export type ImportChecksDto = {
  works: number;
  corrections: number;
  materials: number;
  negative: number;
  sections: number;
  costSum: number | null;
  totalMatch: { row: number; label: string; value: number } | null;
  unknownRows: number[];
  incompleteRows: number[];
  missingRoles: ImportColumnRole[];
  lowConfidence: ImportColumnRole[];
};

export type ImportedPositionDto = {
  /** id позиции в базе — по нему акт привязывается к позиции */
  id?: string;
  row: number;
  kind: ImportPositionKind;
  seq: string | null;
  pos: string | null;
  name: string;
  code: string;
  codeNote: string | null;
  unit: string;
  qty: number | null;
  price: number | null;
  cost: number | null;
  section: string | null;
  subsection: string | null;
  notes: string[];
  excluded: 'negative' | null;
};

export type ImportProfileRef = { id: string; name: string };
export type ImportObjectRef = { id: string; name: string };

export type ImportListItem = {
  id: string;
  fileName: string;
  fileSize: number;
  kind: ImportKind;
  sheetName: string;
  createdAt: string;
  positionsCount: number;
  works: number;
  corrections: number;
  materials: number;
  negative: number;
  sections: number;
  costSum: number | null;
  totalMatch: { label: string; value: number } | null;
  profile: ImportProfileRef | null;
  /** Объект, к которому привязан импорт; null — ещё не выбран */
  objectId: string | null;
  objectName: string | null;
};

export type ImportDetails = ImportListItem & {
  sheetNames: string[];
  header: HeaderInfoDto;
  mapping: ColumnMappingDto;
  confidence: Partial<Record<ImportColumnRole, number>>;
  rowOverrides: RowOverridesDto;
  fingerprint: string;
  checks: ImportChecksDto;
  meta: ImportMetaDto;
  positions: ImportedPositionDto[];
};

/** Привязка импорта к карточке объекта. */
export const importObjectSchema = z.object({
  objectId: idSchema.nullable(),
});
export type ImportObject = z.infer<typeof importObjectSchema>;

/** Правило строк профиля: начало текста строки (как `rowKey` в core) → тип. */
export const rowRuleSchema = z.object({
  text: z.string().min(1).max(200),
  kind: z.enum(IMPORT_ROW_KINDS),
});
export type RowRuleDto = z.infer<typeof rowRuleSchema>;

export const importProfileSaveSchema = z.object({
  name: requiredText(120),
  sheetName: z.string().trim().min(1).max(200),
  fingerprint: z.string().trim().min(1).max(200),
  header: headerInfoSchema,
  /** Начало шапки по автоопределению в файле, по которому сохраняют профиль */
  headerAnchor: index,
  mapping: columnMappingSchema,
  rowRules: z.array(rowRuleSchema).max(2_000).default([]),
});
export type ImportProfileSave = z.infer<typeof importProfileSaveSchema>;
export type ImportProfileSaveInput = z.input<typeof importProfileSaveSchema>;

export const importProfileRenameSchema = z.object({
  name: requiredText(120),
});

export type ImportProfileDto = {
  id: string;
  name: string;
  sheetName: string;
  fingerprint: string;
  header: HeaderInfoDto;
  headerAnchor: number;
  mapping: ColumnMappingDto;
  rowRules: RowRuleDto[];
  createdAt: string;
  updatedAt: string;
};

/** Расширение файлов, которые принимаем (содержимое проверяется чтением). */
export const IMPORT_EXTENSIONS = ['.xlsx', '.xls'] as const;
