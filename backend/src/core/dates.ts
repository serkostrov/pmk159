/**
 * Рабочие дни и расстановка дат актов (docs/PLAN.md, этап 3).
 * Праздники — встроенная таблица (РФ + Татарстан), без внешних сервисов: данные в РФ.
 * Даты только в ISO `YYYY-MM-DD`, без времени и часовых поясов.
 *
 * TODO(заказчик): уточнить производственный календарь на 2027 год и переносы выходных;
 * религиозные даты Татарстана (Ураза-байрам, Курбан-байрам) зависят от лунного календаря.
 */
export type DateMode = 'mon-fri' | 'mon-sat' | 'all';

export const DATE_MODE_LABELS: Record<DateMode, string> = {
  'mon-fri': 'Пн–Пт',
  'mon-sat': 'Пн–Сб',
  all: 'Все дни',
};

/**
 * Праздничные и перенесённые выходные дни. Таблица курируется вручную; она не заменяет
 * производственный календарь на стыке лет (TODO выше).
 */
const HOLIDAYS: string[] = [
  // 2025, РФ
  '2025-01-01',
  '2025-01-02',
  '2025-01-03',
  '2025-01-06',
  '2025-01-07',
  '2025-01-08',
  '2025-02-24',
  '2025-03-10',
  '2025-05-01',
  '2025-05-02',
  '2025-05-08',
  '2025-05-09',
  '2025-06-12',
  '2025-06-13',
  '2025-11-03',
  '2025-11-04',
  '2025-12-31', // перенос с 5 января
  // 2025, Татарстан
  '2025-03-30',
  '2025-06-06',
  '2025-08-30',
  '2025-09-01',
  '2025-11-06',
  // 2026, РФ (переносы уточняются по производственному календарю)
  '2026-01-01',
  '2026-01-02',
  '2026-01-05',
  '2026-01-06',
  '2026-01-07',
  '2026-01-08',
  '2026-01-09', // перенос с 3 января
  '2026-02-23',
  '2026-03-09',
  '2026-05-01',
  '2026-05-11',
  '2026-06-12',
  '2026-11-04',
  '2026-12-31', // перенос с 4 января
  // 2026, Татарстан
  '2026-03-20',
  '2026-05-27',
  '2026-08-31',
  '2026-11-06',
  // 2027, РФ (предварительно)
  '2027-01-01',
  '2027-01-04',
  '2027-01-05',
  '2027-01-06',
  '2027-01-07',
  '2027-01-08',
  '2027-02-23',
  '2027-03-08',
  '2027-05-03',
  '2027-05-10',
  '2027-06-14',
  '2027-11-04',
  // 2027, Татарстан
  '2027-03-10',
  '2027-05-17',
  '2027-08-30',
  '2027-11-06',
];

const HOLIDAY_SET = new Set(HOLIDAYS);

/** ISO-дата или дата из Excel `ДД.ММ.ГГГГ` → `YYYY-MM-DD`. */
export function parseDateRu(value: string | null | undefined): string | null {
  if (!value) return null;
  const ru = value.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (ru) return `${ru[3]}-${ru[2].padStart(2, '0')}-${ru[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** `YYYY-MM-DD` → `ДД.ММ.ГГГГ`. */
export function formatDateRu(value: string | null | undefined): string {
  if (!value) return '—';
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

const asDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const asIso = (date: Date) => date.toISOString().slice(0, 10);

export function isHoliday(iso: string): boolean {
  return HOLIDAY_SET.has(iso);
}

export function isWeekend(iso: string): boolean {
  const day = asDate(iso).getUTCDay();
  return day === 0 || day === 6;
}

/** Рабочий день по режиму. Праздники исключаются во всех режимах: их выбирают вручную. */
export function isWorkingDay(iso: string, mode: DateMode): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || isHoliday(iso)) return false;
  if (mode === 'all') return true;
  const day = asDate(iso).getUTCDay();
  if (day === 0) return false;
  return mode === 'mon-sat' ? true : day !== 6;
}

export function addDays(iso: string, days: number): string {
  const date = asDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return asIso(date);
}

/** Рабочие дни периода включительно. Даты за пределами периода не появляются. */
export function workingDates(from: string, to: string, mode: DateMode): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return [];
  if (from > to) return [];
  const out: string[] = [];
  for (let iso = from; iso <= to; iso = addDays(iso, 1)) {
    if (isWorkingDay(iso, mode)) out.push(iso);
  }
  return out;
}

export type AssignDatesResult = {
  /** Дата для каждого акта по порядку; актам без даты здесь `null` */
  dates: (string | null)[];
  assigned: number;
  unassigned: number;
  /** Уникальные даты, которые использованы */
  used: string[];
};

/**
 * Расставить даты по порядку: `perDay` актов на рабочий день.
 * Если рабочих дней не хватает — оставшиеся акты без даты, но за период не выходим.
 */
export function assignDates(
  count: number,
  from: string,
  to: string,
  mode: DateMode,
  perDay: number,
): AssignDatesResult {
  const days = workingDates(from, to, mode);
  let index = 0;
  const dates: (string | null)[] = [];
  for (let i = 0; i < count; i++) {
    const day = days[Math.floor(i / Math.max(1, perDay))];
    dates.push(day ?? null);
    if (day) index++;
  }
  return {
    dates,
    assigned: index,
    unassigned: count - index,
    used: [...new Set(dates.filter((d): d is string => d !== null))],
  };
}

/** Минимальная и максимальная дата из набора; null-ы пропускаются. */
export function minDate(dates: (string | null | undefined)[]): string | null {
  const list = dates.filter((d): d is string => Boolean(d));
  return list.length ? list.sort()[0] : null;
}

export function maxDate(dates: (string | null | undefined)[]): string | null {
  const list = dates.filter((d): d is string => Boolean(d));
  return list.length ? (list.sort().at(-1) ?? null) : null;
}

/**
 * Дата из ячейки Excel → `YYYY-MM-DD`. Понимает `ДД.ММ.ГГГГ`, `ДД.ММ.ГГ`, ISO,
 * американский вид SheetJS `M/D/YY` и число-дату Excel. Не дата — null.
 */
export function parseCellDate(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    // Число-дата Excel: дни от 30.12.1899 (с учётом ошибки Excel про 1900 год)
    if (value < 1 || value > 100_000) return null;
    const ms = Date.UTC(1899, 11, 30) + Math.round(value) * 86_400_000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  const text = value.trim().replace(/\s*г\.?$/i, '');
  const year = (y: string) => (y.length === 2 ? `20${y}` : y);
  const ru = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/);
  if (ru) return valid(`${year(ru[3])}-${ru[2].padStart(2, '0')}-${ru[1].padStart(2, '0')}`);
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (us) return valid(`${year(us[3])}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`);
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return iso ? valid(iso[1]) : null;
}

function valid(iso: string): string | null {
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}
