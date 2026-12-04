import type { Page } from '@contracts';
import { keepPreviousData, type QueryKey, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export type PagedParams = Record<string, string | number | undefined>;

/**
 * Страница списка с сервера. Пока грузится следующая страница или новый поиск,
 * на экране остаётся прежняя — таблица не мигает пустотой.
 * Ключ начинается с имени сущности: мутации сбрасывают его вместе с остальными.
 */
export function usePagedQuery<T>(
  key: QueryKey,
  path: string,
  query: PagedParams,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: [...key, 'page', query],
    queryFn: () => http<Page<T>>(path, { query }),
    placeholderData: keepPreviousData,
    ...options,
  });
}
