/**
 * Сетка листа Excel: значения ячеек и объединения. Чтение — SheetJS (.xls и .xlsx).
 * Работает и в браузере, и на сервере: здесь нельзя использовать Node API.
 */
import * as XLSX from 'xlsx';

export type Cell = string | number | null;

/** Объединённая область, индексы с 0, границы включительно. */
export type Merge = { r1: number; c1: number; r2: number; c2: number };

export type Grid = {
  sheet: string;
  /** rows[r][c] — значение ячейки; строки и колонки с 0, как в Excel без сдвига (A1 = [0][0]) */
  rows: Cell[][];
  merges: Merge[];
  /** Ширина сетки — число колонок самой длинной строки */
  width: number;
};

export type Workbook = { sheets: Grid[] };

/** Читает книгу Excel (.xlsx, .xls) из байтов. */
export function readWorkbook(data: ArrayBuffer | Uint8Array): Workbook {
  const wb = XLSX.read(data, { type: 'array', cellDates: false, cellFormula: false });
  return { sheets: wb.SheetNames.map((name) => sheetToGrid(name, wb.Sheets[name])) };
}

function sheetToGrid(name: string, ws: XLSX.WorkSheet | undefined): Grid {
  if (!ws?.['!ref']) return { sheet: name, rows: [], merges: [], width: 0 };
  const range = XLSX.utils.decode_range(ws['!ref']);
  const rows: Cell[][] = [];
  let width = 0;
  for (let r = 0; r <= range.e.r; r++) {
    const row: Cell[] = [];
    for (let c = 0; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
      row.push(toCell(cell));
    }
    // Хвостовые пустые ячейки не нужны
    while (row.length && row[row.length - 1] === null) row.pop();
    width = Math.max(width, row.length);
    rows.push(row);
  }
  const merges = (ws['!merges'] ?? []).map((m) => ({ r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c }));
  return { sheet: name, rows, merges, width };
}

function toCell(cell: XLSX.CellObject | undefined): Cell {
  if (!cell || cell.v === undefined || cell.v === null) return null;
  if (typeof cell.v === 'number') {
    // Дата в Excel — число с форматом даты: берём текст, как его видно в ячейке
    if (cell.z && XLSX.SSF.is_date(cell.z) && cell.w) return cell.w;
    return cell.v;
  }
  if (typeof cell.v === 'boolean') return cell.v ? 'ИСТИНА' : 'ЛОЖЬ';
  if (cell.v instanceof Date) return cell.w ?? cell.v.toISOString().slice(0, 10);
  const text = String(cell.v).replace(/\r\n?/g, '\n').trim();
  return text === '' ? null : text;
}

/** Сетка из массива строк — для тестов и данных, пришедших не из Excel. */
export function gridOf(rows: Cell[][], merges: Merge[] = [], sheet = 'Лист1'): Grid {
  return { sheet, rows, merges, width: Math.max(0, ...rows.map((r) => r.length)) };
}

export const cellAt = (grid: Grid, r: number, c: number): Cell => grid.rows[r]?.[c] ?? null;

/** Значение с учётом объединений: внутри объединённой области — значение её левой верхней ячейки. */
export function mergedCellAt(grid: Grid, r: number, c: number): Cell {
  const own = cellAt(grid, r, c);
  if (own !== null) return own;
  const m = grid.merges.find((m) => r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2);
  return m ? cellAt(grid, m.r1, m.c1) : null;
}

/** Текст ячейки: число — как есть, строка — без лишних пробелов. */
export function cellText(value: Cell): string {
  if (value === null) return '';
  return typeof value === 'number' ? String(value) : value;
}

/** Первая строка многострочной ячейки («ГЭСН09-08-001-01\nПриказ…» → «ГЭСН09-08-001-01»). */
export const firstLine = (value: Cell) => cellText(value).split('\n')[0]?.trim() ?? '';

/**
 * Число из ячейки: 0.16, «0,16», «1 234,5», «-3,774». null — не число.
 * Даты и коды («ГЭСН09-08») числом не считаются.
 */
export function cellNumber(value: Cell): number | null {
  if (value === null) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const s = value.replace(/[\s ]/g, '').replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Колонка Excel по индексу: 0 → A, 26 → AA. */
export function columnLetter(index: number): string {
  let s = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
