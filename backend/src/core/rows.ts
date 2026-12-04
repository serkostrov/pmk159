/**
 * Типы строк и позиции сметы. Каждая строка файла получает тип — ничего не теряется молча:
 * нераспознанные строки видны на экране разметки, тип любой строки можно сменить вручную.
 */
import type { ColumnMapping } from './columns.js';
import { cellNumber, cellText, firstLine, type Grid } from './grid.js';
import type { HeaderInfo } from './header.js';
import {
  ANY_CODE,
  CORRECTION,
  MATERIAL_CODE,
  NOTE,
  SECTION,
  TOTAL,
  UNIT,
  WORK_CODE,
} from './text.js';

export const ROW_KINDS = [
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
export type RowKind = (typeof ROW_KINDS)[number];

export const ROW_KIND_LABELS: Record<RowKind, string> = {
  meta: 'Шапка документа',
  header: 'Заголовок таблицы',
  empty: 'Пустая',
  section: 'Раздел',
  subsection: 'Подраздел',
  work: 'Работа',
  correction: 'Поправка к работе',
  material: 'Материал',
  note: 'Примечание',
  total: 'Итоги',
  other: 'Не распознано',
};

export const POSITION_KINDS = ['work', 'correction', 'material'] as const;
export type PositionKind = (typeof POSITION_KINDS)[number];
export const isPositionKind = (kind: RowKind): kind is PositionKind =>
  (POSITION_KINDS as readonly string[]).includes(kind);

/** Позиция сметы / КС-2 после разбора. */
export type Position = {
  /** id позиции в базе — по нему акт привязывается к позиции, а не к номеру строки файла */
  id?: string;
  /** Строка файла, с 0 */
  row: number;
  kind: PositionKind;
  seq: string | null;
  /** № позиции по смете */
  pos: string | null;
  name: string;
  /** Шифр — первая строка ячейки */
  code: string;
  /** Остальные строки ячейки шифра («Приказ Минстроя…») */
  codeNote: string | null;
  unit: string;
  qty: number | null;
  price: number | null;
  cost: number | null;
  section: string | null;
  subsection: string | null;
  /** Примечания из строк под позицией */
  notes: string[];
  /** Отрицательное количество у материала — замена, в акт не идёт */
  excluded: 'negative' | null;
};

/** Ручные типы строк: номер строки (с 0) → тип. */
export type RowOverrides = Record<number, RowKind>;

const textAt = (row: (string | number | null)[], c: number | undefined) =>
  c === undefined ? '' : cellText(row[c] ?? null).trim();

/** Автоматический тип строки данных. */
export function classifyRow(
  grid: Grid,
  r: number,
  mapping: ColumnMapping,
  prevKind: RowKind | null,
): RowKind {
  const row = grid.rows[r] ?? [];
  if (!row.some((v) => v !== null)) return 'empty';

  const code = mapping.code === undefined ? '' : firstLine(row[mapping.code] ?? null);
  const name = textAt(row, mapping.name);
  if (WORK_CODE.test(code)) return CORRECTION.test(name) ? 'correction' : 'work';
  if (MATERIAL_CODE.test(code)) return 'material';

  const unit = textAt(row, mapping.unit);
  const qty = mapping.qty === undefined ? null : cellNumber(row[mapping.qty] ?? null);
  // Шифр незнакомый (или его нет), но есть наименование, единица и количество — это позиция
  if (name && UNIT.test(unit) && qty !== null) return 'material';

  // Строка без шифра: раздел, подраздел, примечание или итоги
  const lastUsed = Math.max(...Object.values(mapping).map((c) => c ?? 0));
  const texts = [
    ...new Set(row.filter((v): v is string => typeof v === 'string' && cellNumber(v) === null)),
  ];
  const hasNumbers = row.slice(0, lastUsed + 1).some((v) => cellNumber(v) !== null);
  const first = texts[0] ?? '';

  if (SECTION.test(first)) return 'section';
  if (TOTAL.test(first)) return 'total';
  if (hasNumbers) return texts.length ? 'total' : 'other';
  // Комментарий сметчика с шифром («ГЭСНм10-01-039-06 искл.») — не подраздел
  if (NOTE.test(first) || ANY_CODE.test(first) || first.length > 80) return 'note';
  // Текст только в колонке наименования сразу под позицией — продолжение её описания
  const onlyInName =
    mapping.name !== undefined && row.every((v, c) => v === null || c === mapping.name);
  if (onlyInName && prevKind && (isPositionKind(prevKind) || prevKind === 'note')) return 'note';
  return texts.length === 1 ? 'subsection' : 'other';
}

/** Типы всех строк листа с учётом ручных правок. */
export function classifyRows(
  grid: Grid,
  header: HeaderInfo,
  mapping: ColumnMapping,
  overrides: RowOverrides = {},
): RowKind[] {
  const kinds: RowKind[] = [];
  let prev: RowKind | null = null;
  for (let r = 0; r < grid.rows.length; r++) {
    let kind: RowKind;
    if (r < header.start) kind = grid.rows[r]?.some((v) => v !== null) ? 'meta' : 'empty';
    else if (r < header.dataStart) kind = 'header';
    else kind = classifyRow(grid, r, mapping, prev);
    kind = overrides[r] ?? kind;
    kinds.push(kind);
    if (kind !== 'empty') prev = kind;
  }
  return kinds;
}

/** Позиции по типам строк: раздел и подраздел — ближайшие выше, примечания — к позиции выше. */
export function extractPositions(grid: Grid, mapping: ColumnMapping, kinds: RowKind[]): Position[] {
  const positions: Position[] = [];
  let section: string | null = null;
  let subsection: string | null = null;
  const firstText = (r: number) =>
    (grid.rows[r] ?? []).map((v) => cellText(v).trim()).find((t) => t && cellNumber(t) === null) ??
    '';

  kinds.forEach((kind, r) => {
    const row = grid.rows[r] ?? [];
    if (kind === 'section') {
      section = firstText(r);
      subsection = null;
      return;
    }
    if (kind === 'subsection') {
      subsection = firstText(r);
      return;
    }
    if (kind === 'note') {
      const last = positions.at(-1);
      const text = firstText(r);
      if (last && text) last.notes.push(text);
      return;
    }
    if (!isPositionKind(kind)) return;
    const codeLines = textAt(row, mapping.code).split('\n');
    const num = (c: number | undefined) => (c === undefined ? null : cellNumber(row[c] ?? null));
    const qty = num(mapping.qty);
    positions.push({
      row: r,
      kind,
      seq: textAt(row, mapping.seq) || null,
      pos: textAt(row, mapping.pos) || null,
      name: textAt(row, mapping.name).replace(/\s+/g, ' '),
      code: codeLines[0]?.trim() ?? '',
      codeNote: codeLines.slice(1).join(' ').trim() || null,
      unit: textAt(row, mapping.unit),
      qty,
      price: num(mapping.price),
      cost: num(mapping.cost),
      section,
      subsection,
      notes: [],
      excluded: kind === 'material' && qty !== null && qty < 0 ? 'negative' : null,
    });
  });
  return positions;
}
