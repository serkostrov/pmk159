/**
 * Разбор листа сметы / КС-2 целиком: шапка → роли колонок → типы строк → позиции → проверки.
 * Автоопределение даёт предзаполнение; всё, что пользователь поправил на экране разметки
 * (шапка, колонки, типы строк), передаётся в `overrides` и имеет приоритет.
 */
import {
  type ColumnMapping,
  detectColumns,
  LOW_CONFIDENCE,
  type MappingConfidence,
} from './columns.js';
import { cellNumber, cellText, firstLine, type Grid, type Workbook } from './grid.js';
import { columnTitles, detectHeader, type HeaderInfo } from './header.js';
import { type ColumnRole, REQUIRED_ROLES } from './roles.js';
import {
  classifyRows,
  extractPositions,
  type Position,
  type RowKind,
  type RowOverrides,
} from './rows.js';
import { ANY_CODE, norm } from './text.js';

export type DocumentKind = 'ks2' | 'estimate' | 'unknown';

export type DocumentMeta = {
  kind: DocumentKind;
  /** «АКТ за Апрель 2025г.» или «ЛОКАЛЬНЫЙ СМЕТНЫЙ РАСЧЕТ…» */
  title: string | null;
  object: string | null;
  number: string | null;
  /** Даты как в файле: `ДД.ММ.ГГГГ` */
  date: string | null;
  periodFrom: string | null;
  periodTo: string | null;
};

export type ImportChecks = {
  works: number;
  corrections: number;
  materials: number;
  /** Материалы с отрицательным количеством (замена) — в акты не идут */
  negative: number;
  sections: number;
  /** Сумма стоимостей всех позиций */
  costSum: number | null;
  /** Итоговая строка файла, с которой сошлась сумма (± 1 ₽); null — не сошлась ни с одной */
  totalMatch: { row: number; label: string; value: number } | null;
  /** Строки, которые не удалось отнести ни к одному типу */
  unknownRows: number[];
  /** Позиции без единицы измерения или количества */
  incompleteRows: number[];
  /** Обязательные роли, для которых не выбрана колонка */
  missingRoles: ColumnRole[];
  /** Роли с низкой уверенностью автоопределения — подсветить на экране */
  lowConfidence: string[];
};

export type SheetAnalysis = {
  sheet: string;
  header: HeaderInfo;
  titles: string[];
  mapping: ColumnMapping;
  /** Уверенность автоопределения; у колонок, выбранных вручную, — 1 */
  confidence: MappingConfidence;
  kinds: RowKind[];
  positions: Position[];
  checks: ImportChecks;
  meta: DocumentMeta;
  /** Отпечаток формата: одинаковый у файлов одной программы — по нему находится профиль */
  fingerprint: string;
};

/** Правки пользователя с экрана разметки. */
export type AnalysisOverrides = {
  header?: HeaderInfo;
  mapping?: ColumnMapping;
  rows?: RowOverrides;
};

export function analyzeSheet(grid: Grid, overrides: AnalysisOverrides = {}): SheetAnalysis | null {
  const header = overrides.header ?? detectHeader(grid);
  if (!header) return null;
  const titles = columnTitles(grid, header);
  const detected = detectColumns(grid, header, titles);
  const mapping = overrides.mapping ?? detected.mapping;
  const confidence: MappingConfidence = overrides.mapping
    ? Object.fromEntries(Object.keys(mapping).map((role) => [role, 1]))
    : detected.confidence;

  const kinds = classifyRows(grid, header, mapping, overrides.rows);
  const positions = extractPositions(grid, mapping, kinds);
  return {
    sheet: grid.sheet,
    header,
    titles,
    mapping,
    confidence,
    kinds,
    positions,
    checks: runChecks(grid, mapping, confidence, kinds, positions),
    meta: readMeta(grid, header),
    fingerprint: fingerprint(titles),
  };
}

/** Лист с позициями: тот, где больше всего шифров (у КС-2 он один, у сметы бывают сводные листы). */
export function pickSheet(workbook: Workbook): Grid | null {
  let best: Grid | null = null;
  let bestCount = 0;
  for (const grid of workbook.sheets) {
    let count = 0;
    for (const row of grid.rows) if (row.some((v) => ANY_CODE.test(firstLine(v)))) count++;
    if (count > bestCount) {
      best = grid;
      bestCount = count;
    }
  }
  return best ?? workbook.sheets[0] ?? null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function runChecks(
  grid: Grid,
  mapping: ColumnMapping,
  confidence: MappingConfidence,
  kinds: RowKind[],
  positions: Position[],
): ImportChecks {
  const count = (kind: Position['kind']) => positions.filter((p) => p.kind === kind).length;
  const costs = positions.map((p) => p.cost).filter((c): c is number => c !== null);
  const costSum = costs.length ? round2(costs.reduce((a, b) => a + b, 0)) : null;

  let totalMatch: ImportChecks['totalMatch'] = null;
  if (costSum !== null) {
    kinds.forEach((kind, r) => {
      if (totalMatch || kind !== 'total') return;
      const row = grid.rows[r] ?? [];
      const value = row
        .map((v) => cellNumber(v))
        .find((n) => n !== null && Math.abs(n - costSum) <= 1);
      if (value !== undefined && value !== null) {
        const label = row.map((v) => cellText(v).trim()).find((t) => t && cellNumber(t) === null);
        totalMatch = { row: r, label: label ?? 'Итого', value };
      }
    });
  }

  return {
    works: count('work'),
    corrections: count('correction'),
    materials: count('material'),
    negative: positions.filter((p) => p.excluded === 'negative').length,
    sections: kinds.filter((k) => k === 'section').length,
    costSum,
    totalMatch,
    unknownRows: kinds.flatMap((k, r) => (k === 'other' ? [r] : [])),
    incompleteRows: positions.filter((p) => !p.unit || p.qty === null).map((p) => p.row),
    missingRoles: REQUIRED_ROLES.filter((role) => mapping[role] === undefined),
    lowConfidence: Object.entries(confidence)
      .filter(([, v]) => (v ?? 0) < LOW_CONFIDENCE)
      .map(([role]) => role),
  };
}

const DATE = /^\d{1,2}\.\d{1,2}\.\d{4}$/;

/** Вид документа, объект, номер, дата и отчётный период — из строк над таблицей. */
function readMeta(grid: Grid, header: HeaderInfo): DocumentMeta {
  const meta: DocumentMeta = {
    kind: 'unknown',
    title: null,
    object: null,
    number: null,
    date: null,
    periodFrom: null,
    periodTo: null,
  };
  for (let r = 0; r < header.start; r++) {
    const texts = (grid.rows[r] ?? []).map((v) => cellText(v).trim()).filter(Boolean);
    const joined = norm(texts.join(' '));
    if (joined.includes('0322005') || joined.includes('о приемке выполненных работ'))
      meta.kind = 'ks2';
    else if (meta.kind === 'unknown' && /локальн\S* смет/.test(joined)) meta.kind = 'estimate';

    const first = norm(texts[0] ?? '');
    if (!meta.object && (first === 'объект' || first === 'стройка')) {
      meta.object = texts.slice(1).sort((a, b) => b.length - a.length)[0] ?? null;
    }
    // \b в JS не работает с кириллицей — границу слова задаём явно
    const titleCell = texts.find((t) => /^акт(\s|$)/i.test(t) || /^локальн/i.test(t));
    if (titleCell && !meta.title) {
      meta.title = titleCell;
      const dates = texts.filter((t) => DATE.test(t));
      meta.number = texts.find((t) => /^\d{1,5}[а-я]?$/i.test(t)) ?? null;
      [meta.date = null, meta.periodFrom = null, meta.periodTo = null] = dates;
    }
  }
  return meta;
}

/** Короткий хеш нормализованных заголовков колонок (djb2). */
export function fingerprint(titles: string[]): string {
  const text = titles.map((t) => norm(t)).join('|');
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return `${titles.length}-${h.toString(16)}`;
}
