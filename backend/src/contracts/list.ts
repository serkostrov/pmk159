/**
 * Постраничные списки: поиск, сортировка, фильтры и номер страницы.
 * Большие справочники (организации, представители, Трансмет, документы качества) листаются
 * на сервере: в браузер приходит только одна страница. Параметры — в строке запроса.
 */
import { z } from 'zod';
import { idSchema } from './common.js';
import { ORGANIZATION_KINDS } from './directory.js';
import { QUALITY_DOCUMENT_KINDS } from './quality.js';

export const SORT_DIRS = ['asc', 'desc'] as const;
export type SortDir = (typeof SORT_DIRS)[number];

/** Размеры страницы, которые предлагает переключатель под таблицей. */
export const PAGE_SIZES = [25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;

/** Страница списка: записи и сколько всего под фильтр. */
export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };

/** Пустой фильтр из строки запроса (`?kind=`) — то же, что его отсутствие. */
const blank = (v: unknown) => (v === '' || v === null ? undefined : v);

const base = {
  q: z.preprocess(blank, z.string().trim().max(200).optional()),
  dir: z.preprocess(blank, z.enum(SORT_DIRS).optional()),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(DEFAULT_PAGE_SIZE),
};

/** Список с сортировкой по одному из перечисленных полей. */
export const listQuery = <const S extends readonly [string, ...string[]]>(sort: S) =>
  z.object({ ...base, sort: z.preprocess(blank, z.enum(sort).optional()) });

const optionalEnum = <const E extends readonly [string, ...string[]]>(values: E) =>
  z.preprocess(blank, z.enum(values).optional());

export const ORGANIZATION_SORTS = ['name', 'kind', 'inn', 'updatedAt'] as const;
export const organizationListQuerySchema = listQuery(ORGANIZATION_SORTS).extend({
  kind: optionalEnum(ORGANIZATION_KINDS),
});
export type OrganizationListQuery = z.output<typeof organizationListQuerySchema>;

/** Документы представителя: действующий, истекает в ближайшие 30 дней, истёк, нет документов. */
export const REPRESENTATIVE_DOC_STATES = ['active', 'expiring', 'expired', 'none'] as const;
export type RepresentativeDocState = (typeof REPRESENTATIVE_DOC_STATES)[number];
export const REPRESENTATIVE_SORTS = ['fullName', 'position', 'organization', 'updatedAt'] as const;
export const representativeListQuerySchema = listQuery(REPRESENTATIVE_SORTS).extend({
  organizationId: z.preprocess(blank, idSchema.optional()),
  docs: optionalEnum(REPRESENTATIVE_DOC_STATES),
});
export type RepresentativeListQuery = z.output<typeof representativeListQuerySchema>;

export const OBJECT_SORTS = ['name', 'contractDate', 'institutionType', 'updatedAt'] as const;
export const objectListQuerySchema = listQuery(OBJECT_SORTS).extend({
  institutionType: optionalEnum(['ГКУ', 'ГБУ', 'none'] as const),
  /** Есть ли у объекта акты */
  acts: optionalEnum(['with', 'without'] as const),
});
export type ObjectListQuery = z.output<typeof objectListQuerySchema>;

export const IMPORT_SORTS = ['createdAt', 'fileName', 'positionsCount', 'costSum'] as const;
export const importListQuerySchema = listQuery(IMPORT_SORTS).extend({
  kind: optionalEnum(['ks2', 'estimate', 'unknown'] as const),
  /** id объекта или `none` — импорты без объекта */
  objectId: z.preprocess(blank, z.union([idSchema, z.literal('none')]).optional()),
});
export type ImportListQuery = z.output<typeof importListQuerySchema>;

/** Срок действия документа качества: действует, истекает в ближайшие 30 дней, истёк, бессрочный. */
export const QUALITY_VALIDITY = ['valid', 'expiring', 'expired', 'unlimited'] as const;
export type QualityValidity = (typeof QUALITY_VALIDITY)[number];
export const QUALITY_SORTS = ['name', 'kind', 'number', 'validUntil', 'updatedAt'] as const;
export const qualityListQuerySchema = listQuery(QUALITY_SORTS).extend({
  kind: optionalEnum(QUALITY_DOCUMENT_KINDS),
  validity: optionalEnum(QUALITY_VALIDITY),
  pdf: optionalEnum(['with', 'without'] as const),
});
export type QualityListQuery = z.output<typeof qualityListQuerySchema>;

export const REFERENCE_SORTS = ['code', 'name', 'unit'] as const;
export const referenceListQuerySchema = listQuery(REFERENCE_SORTS).extend({
  quarter: z.preprocess(blank, z.string().trim().max(40).optional()),
  unit: z.preprocess(blank, z.string().trim().max(40).optional()),
});
export type ReferenceListQuery = z.output<typeof referenceListQuerySchema>;
