import type { AddressSuggestion, PartySuggestion, SuggestStatus } from '@contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export const suggestKey = ['suggest'] as const;

/** Включены ли подсказки (на сервере есть токен DaData). Ошибка — считаем выключенными. */
export function useSuggestStatus() {
  const query = useQuery({
    queryKey: [...suggestKey, 'status'],
    queryFn: () => http<SuggestStatus>('/suggest/status'),
    staleTime: 10 * 60_000,
    retry: false,
  });
  return query.data?.enabled === true;
}

export const SUGGEST_MIN_LENGTH = 3;

/** Подсказки молча пустые при любой ошибке: форма работает и без них. */
function useSuggestList<T>(kind: string, path: string, q: string, enabled: boolean) {
  const text = q.trim();
  const query = useQuery({
    queryKey: [...suggestKey, kind, text],
    queryFn: () => http<T[]>(path, { query: { q: text } }),
    enabled: enabled && text.length >= SUGGEST_MIN_LENGTH,
    staleTime: 10 * 60_000,
    retry: false,
  });
  return query.data ?? [];
}

export function usePartySuggestions(q: string, enabled: boolean) {
  return useSuggestList<PartySuggestion>('party', '/suggest/party', q, enabled);
}

export function useAddressSuggestions(q: string, enabled: boolean) {
  return useSuggestList<AddressSuggestion>('address', '/suggest/address', q, enabled);
}

/** Организация по ИНН или ОГРН. null — не нашли или сервис недоступен. */
export async function findPartyById(innOrOgrn: string): Promise<PartySuggestion | null> {
  try {
    const found = await http<PartySuggestion[]>('/suggest/party/by-id', {
      query: { q: innOrOgrn },
    });
    return found[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Поиск организаций по названию по кнопке. Ключ тот же, что у подсказок при вводе:
 * найденное сразу видно в выпадающем списке поля. Ошибка — пустой список.
 */
export function useFindParties() {
  const client = useQueryClient();
  return async (q: string): Promise<PartySuggestion[]> => {
    const text = q.trim();
    try {
      return await client.fetchQuery({
        queryKey: [...suggestKey, 'party', text],
        queryFn: () => http<PartySuggestion[]>('/suggest/party', { query: { q: text } }),
        staleTime: 10 * 60_000,
      });
    } catch {
      return [];
    }
  };
}
