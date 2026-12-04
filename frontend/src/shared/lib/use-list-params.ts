import { DEFAULT_PAGE_SIZE, type SortDir } from '@contracts';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

type Defaults = { sort?: string; dir?: SortDir; pageSize?: number };

export type ListParams<F extends string = string> = {
  q: string;
  sort: string | undefined;
  dir: SortDir;
  page: number;
  pageSize: number;
  filters: Record<F, string>;
  /** Сколько фильтров и поиск включены — для кнопки «Сбросить» */
  active: number;
  setQ: (q: string) => void;
  setSort: (key: string, dir: SortDir) => void;
  /** Готовые свойства для DataList: sort и pagination */
  sortProps: { key?: string; dir: SortDir; onChange: (key: string, dir: SortDir) => void };
  pageProps: (total: number) => {
    page: number;
    pageSize: number;
    total: number;
    onPage: (page: number) => void;
    onPageSize: (size: number) => void;
  };
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  setFilter: (key: F, value: string | null) => void;
  reset: () => void;
  /** Параметры для запроса к API (пустые не уходят) */
  query: Record<string, string | number | undefined>;
};

/**
 * Состояние списка — в строке адреса: поиск, сортировка, фильтры и страница переживают
 * «Назад» и обновление страницы, ссылкой на отфильтрованный список можно поделиться.
 * `prefix` — когда на странице несколько списков (вкладки импорта).
 * Смена поиска, фильтра или сортировки возвращает на первую страницу.
 */
export function useListParams<F extends string = never>(
  filterKeys: readonly F[] = [],
  defaults: Defaults = {},
  prefix = '',
): ListParams<F> {
  const [params, setParams] = useSearchParams();
  const k = useCallback((name: string) => `${prefix}${name}`, [prefix]);

  const update = useCallback(
    (patch: Record<string, string | null>, keepPage = false) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [name, value] of Object.entries(patch)) {
            if (value === null || value === '') next.delete(k(name));
            else next.set(k(name), value);
          }
          if (!keepPage) next.delete(k('page'));
          return next;
        },
        { replace: true },
      ),
    [setParams, k],
  );

  const q = params.get(k('q')) ?? '';
  const sort = params.get(k('sort')) ?? defaults.sort;
  const dir = (params.get(k('dir')) as SortDir | null) ?? defaults.dir ?? 'asc';
  const page = Math.max(1, Number(params.get(k('page'))) || 1);
  const pageSize = Number(params.get(k('size'))) || defaults.pageSize || DEFAULT_PAGE_SIZE;
  const filterValues = filterKeys.map((f) => params.get(k(f)) ?? '');
  const filterSignature = filterValues.join('\u0000');

  // biome-ignore lint/correctness/useExhaustiveDependencies: значения фильтров уже в filterSignature
  const filters = useMemo(
    () => Object.fromEntries(filterKeys.map((f, i) => [f, filterValues[i]])) as Record<F, string>,
    [filterSignature],
  );
  const active = (q ? 1 : 0) + filterValues.filter(Boolean).length;
  const setSort = (key: string, value: SortDir) => update({ sort: key, dir: value });
  const setPage = (value: number) => update({ page: value > 1 ? String(value) : null }, true);
  const setPageSize = (size: number) =>
    update({ size: size === DEFAULT_PAGE_SIZE ? null : String(size) });

  return {
    q,
    sort,
    dir,
    page,
    pageSize,
    filters,
    active,
    setQ: (value) => update({ q: value.trim() ? value : null }),
    setSort,
    setPage,
    setPageSize,
    sortProps: { key: sort, dir, onChange: setSort },
    pageProps: (total) => ({ page, pageSize, total, onPage: setPage, onPageSize: setPageSize }),
    setFilter: (key, value) => update({ [key]: value }),
    reset: () => update(Object.fromEntries([['q', null], ...filterKeys.map((f) => [f, null])])),
    query: {
      q: q.trim() || undefined,
      sort,
      dir: sort ? dir : undefined,
      page,
      pageSize,
      ...Object.fromEntries(filterKeys.map((f, i) => [f, filterValues[i] || undefined])),
    },
  };
}
