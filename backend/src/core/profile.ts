/**
 * Профиль разметки переносится на другой файл того же формата (docs/PLAN.md, раздел 3, п. 5).
 * Номера строк у каждого файла свои: в КС-2 за май позиций больше, чем за апрель. Поэтому
 * профиль хранит не номера, а правила «строка с таким текстом — такого типа», а шапку —
 * относительно заголовка, который нашло автоопределение.
 */
import { type Cell, cellNumber, cellText, type Grid } from './grid.js';
import type { HeaderInfo } from './header.js';
import type { RowKind, RowOverrides } from './rows.js';
import { norm } from './text.js';

/** Правило строк профиля: начало первого текста строки → тип. */
export type RowRule = { text: string; kind: RowKind };

const KEY_LENGTH = 40;

/**
 * Ключ строки для правил и «применить ко всем похожим»: первый нечисловой текст строки
 * без регистра и лишних пробелов, первые 40 символов. Пустая строка — ключа нет.
 */
export function rowKey(row: Cell[]): string {
  const text = row.map((v) => cellText(v).trim()).find((t) => t && cellNumber(t) === null) ?? '';
  return norm(text).slice(0, KEY_LENGTH);
}

/** Ручные правки строк этого файла → правила для профиля (одинаковый текст — одно правило). */
export function rulesFromOverrides(grid: Grid, overrides: RowOverrides): RowRule[] {
  const byText = new Map<string, RowKind>();
  for (const [row, kind] of Object.entries(overrides)) {
    const text = rowKey(grid.rows[Number(row)] ?? []);
    if (text) byText.set(text, kind);
  }
  return [...byText].map(([text, kind]) => ({ text, kind }));
}

/** Правила профиля → правки строк данных конкретного файла. */
export function overridesFromRules(grid: Grid, header: HeaderInfo, rules: RowRule[]): RowOverrides {
  if (!rules.length) return {};
  const byText = new Map(rules.map((rule) => [rule.text, rule.kind]));
  const overrides: RowOverrides = {};
  for (let r = header.dataStart; r < grid.rows.length; r++) {
    const kind = byText.get(rowKey(grid.rows[r] ?? []));
    if (kind) overrides[r] = kind;
  }
  return overrides;
}

/**
 * Шапка профиля для нового файла: сдвигаем на столько строк, на сколько заголовок нового файла
 * ниже или выше, чем был у файла, по которому сохраняли профиль (`anchor` — его начало).
 */
export function shiftHeader(header: HeaderInfo, anchor: number, detectedStart: number): HeaderInfo {
  const delta = detectedStart - anchor;
  return {
    start: header.start + delta,
    end: header.end + delta,
    dataStart: header.dataStart + delta,
  };
}
