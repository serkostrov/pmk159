/**
 * Контракты актов АОСР (docs/PLAN.md, этап 2): схема API, типы для экрана актов.
 */
import { z } from 'zod';
import { idSchema, optionalText } from './common.js';

export const ACT_STATUSES = ['ready', 'no_quality_doc', 'needs_scheme'] as const;
export type ActStatusDto = (typeof ACT_STATUSES)[number];

export const ACT_STATUS_LABELS: Record<ActStatusDto, string> = {
  ready: 'Готов',
  no_quality_doc: 'Нет документа качества',
  needs_scheme: 'Нужна схема',
};

export type ActMaterialDto = {
  positionId: string;
  name: string;
  code: string;
  unit: string;
  qty: number | null;
  /** Документ качества, применённый к материалу */
  qualityDocumentId?: string;
  /** Готовый текст материала для п.3 (с реквизитами документа) */
  qualityText?: string;
};

export type ActSourceDto = {
  positionId: string;
  code: string;
  qty: number | null;
  cost: number | null;
  kind: 'work' | 'correction' | 'material';
};

export type ActDto = {
  id: string;
  importId: string;
  workPositionId: string;
  number: string;
  section: string | null;
  subsection: string | null;
  works: string;
  materials: ActMaterialDto[];
  scheme: string | null;
  standards: string;
  subsequent: string | null;
  status: ActStatusDto;
  notes: string[];
  /** Номер зафиксирован: перенумерация после удаления/объединения его не трогает */
  numberLocked: boolean;
  /** Даты акта в ISO `YYYY-MM-DD`; null — не расставлены */
  startDate: string | null;
  endDate: string | null;
  /** Объект из справочника: шапка и представители берутся оттуда, а не копируются */
  objectId: string | null;
  objectName: string | null;
  /** Приказы/доверенности, не действующие на дату акта; акт подсвечивается в реестре */
  representativeWarnings: string[];
  order: number;
  /** Когда акт выгружен в Word; null — ещё не выгружался */
  exportedAt: string | null;
  /** Когда акт отправлен на печать; null — не печатался или отметку сняли */
  printedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/**
 * Отметки «напечатан» и «скачан» у нескольких актов сразу: true ставит, false снимает,
 * отсутствующее поле не трогает. Снятая «скачан» снова разрешает правки акта.
 */
export const actsMarksSchema = z
  .object({
    actIds: z.array(idSchema).min(1).max(1000),
    printed: z.boolean().optional(),
    exported: z.boolean().optional(),
  })
  .refine((v) => v.printed !== undefined || v.exported !== undefined, {
    message: 'Не указано, какую отметку менять',
  });
export type ActsMarks = z.infer<typeof actsMarksSchema>;
export type ActsMarksResult = { updated: number };

/** Правка акта с экрана: любое поле — необязательно, меняется только присланное. */
export const actUpdateSchema = z.object({
  number: z.string().trim().min(1, 'Номер акта обязателен').max(20).optional(),
  numberLocked: z.boolean().optional(),
  startDate: z.iso.date().nullable().optional(),
  endDate: z.iso.date().nullable().optional(),
  works: z.string().trim().min(1, 'Наименование работ обязательно').max(2000).optional(),
  materials: z
    .array(
      z.object({
        positionId: z.string().trim().min(1).max(100),
        name: z.string().trim().min(1).max(2000),
        code: z.string().trim().max(200).default(''),
        unit: z.string().trim().max(50).default(''),
        qty: z.number().finite().nullable().default(null),
        // Без них сохранение стёрло бы применённый документ качества и правку его текста
        qualityDocumentId: z.string().trim().max(100).optional(),
        qualityText: z.string().trim().max(4000).optional(),
      }),
    )
    .max(500)
    .optional(),
  /** Подпись материала в акте — только текстом, позицию не теряем */
  materialTexts: z.record(z.string().max(100), z.string().max(2000)).optional(),
  scheme: optionalText(2000).optional(),
  standards: z.string().trim().max(3000).optional(),
  subsequent: optionalText(1000).optional(),
  status: z.enum(ACT_STATUSES).optional(),
  section: optionalText(500).optional(),
  subsection: optionalText(500).optional(),
});
export type ActUpdate = z.infer<typeof actUpdateSchema>;

/** Ручное добавление акта в реестр. */
export const actCreateSchema = z.object({
  works: z.string().trim().min(1, 'Введите наименование работ').max(2000).default('Новый акт'),
  section: optionalText(500),
  subsection: optionalText(500),
  number: z.string().trim().max(20).optional(),
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
});
export type ActCreate = z.infer<typeof actCreateSchema>;

/** Объединение актов: минимум два из одного импорта. */
export const actsMergeSchema = z.object({
  actIds: z.array(idSchema).min(2, 'Выберите хотя бы два акта').max(200),
});
export type ActsMerge = z.infer<typeof actsMergeSchema>;

/** Перенумерация: зафиксированные номера остаются, остальные получают номера по порядку. */
export const actsRenumberSchema = z.object({
  start: z.number().int().min(1).max(100000).default(1),
});
export type ActsRenumber = z.infer<typeof actsRenumberSchema>;

export const DATE_MODES = ['mon-fri', 'mon-sat', 'all'] as const;
export type DateMode = (typeof DATE_MODES)[number];
export const DATE_MODE_LABELS: Record<DateMode, string> = {
  'mon-fri': 'Пн–Пт',
  'mon-sat': 'Пн–Сб',
  all: 'Все дни',
};

/** Расстановка дат: старт — из договора (этап 4) или начала периода КС-2. */
export const actsDatesSchema = z.object({
  mode: z.enum(DATE_MODES).default('mon-fri'),
  perDay: z.number().int().min(1).max(20).default(1),
  startDate: z.iso.date().optional(),
});
export type ActsDates = z.infer<typeof actsDatesSchema>;

export type ActsDatesResult = {
  assigned: number;
  unassigned: number;
  /** Фактический старт: дата договора, ручная дата или начало периода */
  start: string;
  periodFrom: string | null;
  periodTo: string | null;
  dates: string[];
};

/** Ручная перепривязка материала к другому акту или «без акта» (null). */
export const materialLinkSchema = z.object({
  positionId: z.string().trim().min(1).max(100),
  actId: idSchema.nullable(),
});
export type MaterialLink = z.infer<typeof materialLinkSchema>;

/** Сводка по актам импорта для экрана и проверок. */
export type ActsOverview = {
  importId: string;
  total: number;
  ready: number;
  noQualityDoc: number;
  needsScheme: number;
  unlinkedMaterials: { positionId: string; code: string; name: string; reason: string }[];
};
