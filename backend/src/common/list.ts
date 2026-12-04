/**
 * Помощники постраничных списков: skip/take, поиск без учёта регистра, сборка страницы.
 * Сортировка всегда с запасным ключом id — иначе строки с одинаковым значением
 * «прыгают» между страницами.
 */
import type { Page, SortDir } from '../contracts/index.js';

type Paging = { page: number; pageSize: number };

export const pageArgs = ({ page, pageSize }: Paging) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

/** Подстрока без учёта регистра (ILIKE в Postgres). */
export const contains = (q: string) => ({ contains: q, mode: 'insensitive' as const });

/** Слова запроса: «иванов прораб» ищет строки, где есть оба слова (в любых полях). */
export const words = (q: string | undefined) =>
  (q ?? '')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 8);

/** Порядок по полю и затем по id. Для полей с null пустые значения — в конце. */
export function orderBy<T extends Record<string, unknown>>(
  primary: T | T[],
  dir: SortDir = 'asc',
): Array<T | { id: SortDir }> {
  return [...(Array.isArray(primary) ? primary : [primary]), { id: dir }];
}

export const nullsLast = (dir: SortDir) => ({ sort: dir, nulls: 'last' as const });

export async function paged<R, T>(
  query: Paging,
  count: Promise<number>,
  rows: Promise<R[]>,
  map: (row: R) => T,
): Promise<Page<T>> {
  const [total, items] = await Promise.all([count, rows]);
  return { items: items.map(map), total, page: query.page, pageSize: query.pageSize };
}

/** Сегодня и через 30 дней — границы «истекает скоро» для документов. */
export function expiryBounds(now = new Date()) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const soon = new Date(today);
  soon.setUTCDate(soon.getUTCDate() + 30);
  return { today, soon };
}
