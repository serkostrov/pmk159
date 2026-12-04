/**
 * Журнал работ (docs/PLAN.md, этап 7): строка на день или на акт.
 * Чистая логика без Nest и Prisma — одна и та же на сервере и в браузере.
 */
import type { JournalGrouping } from '../contracts/journal.js';
import { addDays, isHoliday, isWeekend } from './dates.js';

export type JournalSourceAct = {
  id: string;
  number: string;
  works: string;
  startDate: string | null;
  endDate: string | null;
  order: number;
};

export type JournalGroup = {
  /** Первый день строки; null — у акта нет дат */
  date: string | null;
  /** Последний день: в режиме «по актам» — окончание работ, по дням совпадает с date */
  dateTo: string | null;
  works: string;
  actNumbers: string[];
  actCount: number;
};

/**
 * Дата акта — окончание работ, иначе начало. Так в «Копии автозаполнения»:
 * «Дата АОСР» совпадает с окончанием (07.04–14.04 → акт от 14.04), так же и в реестре.
 * Одна функция для шапки Word, реестра и журнала.
 */
export function actDate(act: { startDate: string | null; endDate: string | null }): string | null {
  return act.endDate ?? act.startDate;
}

/** Срок работ акта: [начало, окончание], при перепутанных датах — по возрастанию. */
export function actSpan(act: {
  startDate: string | null;
  endDate: string | null;
}): [string, string] | null {
  const from = act.startDate ?? act.endDate;
  const to = act.endDate ?? act.startDate;
  if (!from || !to) return null;
  return from <= to ? [from, to] : [to, from];
}

/** Длинный акт не должен раздуть журнал: больше года по дням не разворачиваем. */
const MAX_SPAN_DAYS = 366;

/**
 * Дни, в которые акт стоит в журнале: начало, окончание и рабочие дни между ними.
 * У заказчика акт 07.04–14.04 идёт строками 07–11 и 14.04, выходные 12–13 пропущены.
 * TODO(заказчик): в файле есть и выходные внутри срока (19–20.04) — уточнить у ПТО.
 */
export function journalDays(act: JournalSourceAct): string[] {
  const span = actSpan(act);
  if (!span) return [];
  const [from, to] = span;
  const days: string[] = [];
  for (let day = from, i = 0; day <= to && i < MAX_SPAN_DAYS; day = addDays(day, 1), i++) {
    if (day === from || day === to || (!isWeekend(day) && !isHoliday(day))) days.push(day);
  }
  if (days.at(-1) !== to) days.push(to);
  return days;
}

/** «устройство стяжки» → «Устройство стяжки»: в журнале и реестре работы с заглавной. */
export const upperFirst = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

const sortActs = (acts: JournalSourceAct[]) =>
  [...acts].sort((a, b) => {
    const da = actSpan(a)?.[0] ?? '9999-12-31';
    const db = actSpan(b)?.[0] ?? '9999-12-31';
    if (da !== db) return da.localeCompare(db);
    if (a.order !== b.order) return a.order - b.order;
    return a.number.localeCompare(b.number, 'ru', { numeric: true });
  });

/** Склеиваем работы через запятую, не оставляя двойных запятых. */
const worksText = (acts: JournalSourceAct[]) =>
  acts
    .map((act) => upperFirst(act.works.trim().replace(/[,;]\s*$/, '')))
    .filter(Boolean)
    .join(', ');

export function buildJournalGroups(
  acts: JournalSourceAct[],
  grouping: JournalGrouping,
): JournalGroup[] {
  const sorted = sortActs(acts);
  if (grouping === 'act') {
    return sorted.map((act) => {
      const span = actSpan(act);
      return {
        date: span?.[0] ?? null,
        dateTo: span?.[1] ?? null,
        works: worksText([act]),
        actNumbers: [act.number],
        actCount: 1,
      };
    });
  }

  // Многодневный акт попадает в каждый свой день; акты без дат — одной строкой в конце
  const byDate = new Map<string, JournalSourceAct[]>();
  for (const act of sorted) {
    const days = journalDays(act);
    for (const key of days.length ? days : ['']) {
      const list = byDate.get(key);
      if (list) list.push(act);
      else byDate.set(key, [act]);
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => {
      if (a === b) return 0;
      if (!a) return 1;
      if (!b) return -1;
      return a.localeCompare(b);
    })
    .map(([date, list]) => ({
      date: date || null,
      dateTo: date || null,
      works: worksText(list),
      actNumbers: list.map((act) => act.number),
      actCount: list.length,
    }));
}
