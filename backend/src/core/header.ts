/**
 * Поиск шапки таблицы: где заголовки колонок и с какой строки начинаются данные.
 * Шапка бывает в 2–3 строки с объединёнными ячейками («Выполнено работ» над
 * «количество / цена / стоимость»), под ней часто строка с номерами колонок «1 2 3 4…».
 */
import { cellNumber, cellText, type Grid, mergedCellAt } from './grid.js';
import { HEADER_WORDS } from './roles.js';
import { norm } from './text.js';

export type HeaderInfo = {
  /** Первая и последняя строка шапки (с 0, включительно) */
  start: number;
  end: number;
  /** Первая строка данных (с 0) */
  dataStart: number;
};

/** Сколько первых строк смотреть: шапка КС-2 — около 30-й строки, ЛСР — до 40-й. */
const SCAN_ROWS = 80;

/** Число слов из словаря заголовков в строке. */
function headerHits(grid: Grid, r: number): number {
  let hits = 0;
  for (const value of grid.rows[r] ?? []) {
    const text = norm(cellText(value));
    if (!text || text.length > 80) continue;
    if (HEADER_WORDS.some((w) => text.includes(w))) hits++;
  }
  return hits;
}

/** Строка нумерации колонок: «1 2 3 4 5 6 7 8» — подряд идущие небольшие целые. */
function isNumberingRow(grid: Grid, r: number): boolean {
  const nums = (grid.rows[r] ?? [])
    .map((v) => cellNumber(v))
    .filter((n): n is number => n !== null);
  if (nums.length < 4) return false;
  return nums.every((n, i) => Number.isInteger(n) && n === nums[0] + i) && nums[0] <= 2;
}

export function detectHeader(grid: Grid): HeaderInfo | null {
  const limit = Math.min(grid.rows.length, SCAN_ROWS);
  let best = -1;
  let bestHits = 1; // нужно хотя бы 2 заголовка в строке
  for (let r = 0; r < limit; r++) {
    const hits = headerHits(grid, r);
    if (hits > bestHits) {
      best = r;
      bestHits = hits;
    }
  }
  if (best < 0) return null;

  // Расширяем шапку на соседние строки с заголовками (многоэтажная шапка)
  let start = best;
  while (start > 0 && headerHits(grid, start - 1) >= 2) start--;
  let end = best;
  while (
    end + 1 < grid.rows.length &&
    headerHits(grid, end + 1) >= 1 &&
    !isNumberingRow(grid, end + 1)
  )
    end++;
  // Объединения, начатые в шапке, тянут её вниз
  for (const m of grid.merges) {
    if (m.r1 >= start && m.r1 <= end && m.r2 > end && m.r2 - m.r1 < 4) end = m.r2;
  }

  let dataStart = end + 1;
  if (isNumberingRow(grid, dataStart)) dataStart++;
  return { start, end, dataStart };
}

/** Заголовок каждой колонки: тексты строк шапки сверху вниз через пробел, с учётом объединений. */
export function columnTitles(grid: Grid, header: HeaderInfo): string[] {
  const titles: string[] = [];
  for (let c = 0; c < grid.width; c++) {
    const parts: string[] = [];
    for (let r = header.start; r <= header.end; r++) {
      const text = cellText(mergedCellAt(grid, r, c))
        .replace(/\s+/g, ' ')
        .trim();
      if (text && !parts.includes(text)) parts.push(text);
    }
    titles.push(parts.join(' / '));
  }
  return titles;
}
