/**
 * Автоопределение ролей колонок (docs/PLAN.md, раздел 3). Три источника баллов:
 * 1. заголовок — словарь синонимов;
 * 2. содержимое — доля шифров, единиц измерения, длинных текстов, чисел;
 * 3. связь колонок — в строке «количество × цена ≈ стоимость» (с коэффициентами сметы
 *    отношение бывает 0,6–1,4, поэтому допуск широкий).
 * Это подсказка: пользователь видит уверенность и правит разметку на экране.
 */
import { cellNumber, cellText, firstLine, type Grid } from './grid.js';
import type { HeaderInfo } from './header.js';
import { COLUMN_ROLES, type ColumnRole, HEADER_SYNONYMS } from './roles.js';
import { ANY_CODE, norm, UNIT } from './text.js';

/** Роль → индекс колонки (с 0). Нет ключа — колонка для роли не найдена. */
export type ColumnMapping = Partial<Record<ColumnRole, number>>;

/** Уверенность автоопределения по каждой найденной роли, 0…1. */
export type MappingConfidence = Partial<Record<ColumnRole, number>>;

/** Ниже этого порога колонка подсвечивается на экране разметки. */
export const LOW_CONFIDENCE = 0.6;

/** Сколько строк данных смотреть для статистики. */
const SAMPLE_ROWS = 400;

type ColumnStats = {
  filled: number;
  code: number;
  unit: number;
  num: number;
  int: number;
  longText: number;
  /** Доля пар соседних целых, где следующее = предыдущее + 1 */
  sequential: number;
};

/** Строки-образцы: где есть шифр в любой колонке. Если шифров нет совсем — все строки данных. */
function sampleRows(grid: Grid, header: HeaderInfo): number[] {
  const all: number[] = [];
  const withCode: number[] = [];
  const last = Math.min(grid.rows.length, header.dataStart + SAMPLE_ROWS);
  for (let r = header.dataStart; r < last; r++) {
    const row = grid.rows[r] ?? [];
    if (!row.some((v) => v !== null)) continue;
    all.push(r);
    if (row.some((v) => ANY_CODE.test(firstLine(v)))) withCode.push(r);
  }
  return withCode.length >= 3 ? withCode : all;
}

function columnStats(grid: Grid, rows: number[], c: number): ColumnStats {
  const s: ColumnStats = {
    filled: 0,
    code: 0,
    unit: 0,
    num: 0,
    int: 0,
    longText: 0,
    sequential: 0,
  };
  const ints: number[] = [];
  for (const r of rows) {
    const v = grid.rows[r]?.[c] ?? null;
    if (v === null) continue;
    s.filled++;
    const line = firstLine(v);
    const n = cellNumber(v);
    if (ANY_CODE.test(line)) s.code++;
    else if (UNIT.test(line)) s.unit++;
    else if (n !== null) {
      s.num++;
      if (Number.isInteger(n) && n > 0) {
        s.int++;
        ints.push(n);
      }
    } else if (cellText(v).length >= 20) s.longText++;
  }
  if (ints.length > 2) {
    let steps = 0;
    for (let i = 1; i < ints.length; i++) if (ints[i] === ints[i - 1] + 1) steps++;
    s.sequential = steps / (ints.length - 1);
  }
  return s;
}

/** Балл заголовка: 1 — синоним найден, 0 — нет. */
function headerScore(title: string, role: ColumnRole): number {
  const t = norm(title);
  if (!t) return 0;
  const { words, not } = HEADER_SYNONYMS[role];
  if (not?.some((w) => t.includes(w))) return 0;
  return words.some((w) => t.includes(w)) ? 1 : 0;
}

function contentScore(s: ColumnStats, role: ColumnRole, rowsCount: number): number {
  if (!s.filled) return 0;
  const rate = (n: number) => n / s.filled;
  // Колонка роли заполнена почти во всех строках-образцах
  const coverage = Math.min(1, s.filled / Math.max(1, rowsCount));
  switch (role) {
    case 'code':
      return rate(s.code) * coverage;
    case 'name':
      return rate(s.longText) * coverage;
    case 'unit':
      return rate(s.unit) * coverage;
    case 'seq':
      return rate(s.int) * s.sequential * coverage;
    case 'pos':
      return rate(s.int) * (1 - s.sequential) * coverage * 0.6;
    default:
      // qty / price / cost по содержимому неразличимы — их разводит связь колонок
      return rate(s.num) * coverage * 0.5;
  }
}

/**
 * Тройка числовых колонок, где «a × b ≈ c» в большинстве строк: c — стоимость.
 * Количество — та из a и b, что отрицательна вместе со стоимостью (замена материала);
 * если отрицательных нет — левая (так устроены КС-2 и ЛСР).
 */
function findQtyPriceCost(
  grid: Grid,
  rows: number[],
  numeric: number[],
): { qty: number; price: number; cost: number; share: number } | null {
  let best: { qty: number; price: number; cost: number; share: number } | null = null;
  for (const c of numeric) {
    for (const a of numeric) {
      for (const b of numeric) {
        if (a >= b || a === c || b === c) continue;
        let ok = 0;
        let total = 0;
        let negA = 0;
        let negB = 0;
        for (const r of rows) {
          const row = grid.rows[r] ?? [];
          const va = cellNumber(row[a] ?? null);
          const vb = cellNumber(row[b] ?? null);
          const vc = cellNumber(row[c] ?? null);
          if (va === null || vb === null || vc === null || vc === 0) continue;
          total++;
          const ratio = (va * vb) / vc;
          if (ratio >= 0.5 && ratio <= 2) ok++;
          if (vc < 0 && va < 0) negA++;
          if (vc < 0 && vb < 0) negB++;
        }
        if (total < 3) continue;
        const share = ok / total;
        if (share < 0.6 || (best && share <= best.share)) continue;
        const qtyIsB = negB > negA;
        best = { qty: qtyIsB ? b : a, price: qtyIsB ? a : b, cost: c, share };
      }
    }
  }
  return best;
}

export type ColumnDetection = {
  mapping: ColumnMapping;
  confidence: MappingConfidence;
  /** Баллы каждой роли по каждой колонке — для подсказок на экране разметки */
  scores: Record<ColumnRole, number[]>;
};

export function detectColumns(grid: Grid, header: HeaderInfo, titles: string[]): ColumnDetection {
  const rows = sampleRows(grid, header);
  const stats = Array.from({ length: grid.width }, (_, c) => columnStats(grid, rows, c));
  const scores = Object.fromEntries(
    COLUMN_ROLES.map((role) => [
      role,
      stats.map((s, c) => {
        const h = headerScore(titles[c] ?? '', role);
        const content = contentScore(s, role, rows.length);
        // Заголовок совпал — сильный сигнал, содержимое уточняет; без заголовка — только содержимое
        return h ? 0.55 + 0.45 * content : content * 0.85;
      }),
    ]),
  ) as Record<ColumnRole, number[]>;

  const numeric = stats
    .map((s, c) => ({ s, c }))
    .filter(({ s }) => s.filled >= 3 && s.num / s.filled >= 0.6)
    .map(({ c }) => c);
  const triple = findQtyPriceCost(grid, rows, numeric);
  if (triple) {
    scores.qty[triple.qty] += 0.45 * triple.share;
    scores.price[triple.price] += 0.45 * triple.share;
    scores.cost[triple.cost] += 0.45 * triple.share;
  }

  // Жадное назначение: лучшая пара «роль — колонка», каждая колонка — одной роли
  const candidates = COLUMN_ROLES.flatMap((role) =>
    scores[role].map((score, c) => ({ role, c, score })),
  )
    .filter((x) => x.score >= 0.3)
    .sort((a, b) => b.score - a.score);
  const mapping: ColumnMapping = {};
  const confidence: MappingConfidence = {};
  const used = new Set<number>();
  for (const { role, c, score } of candidates) {
    if (mapping[role] !== undefined || used.has(c)) continue;
    mapping[role] = c;
    used.add(c);
    // Соперник с почти таким же баллом — повод сомневаться
    const rival = Math.max(0, ...scores[role].filter((_, i) => i !== c && !used.has(i)));
    confidence[role] = Math.min(1, score) * (score - rival < 0.1 ? 0.7 : 1);
  }
  return { mapping, confidence, scores };
}
