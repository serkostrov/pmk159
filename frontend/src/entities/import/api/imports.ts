import type { ImportDetails, ImportListItem, ImportPayload } from '@contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { type PagedParams, usePagedQuery } from '@/shared/api/paged';

export const importsKey = ['imports'] as const;

export function useImports() {
  return useQuery({
    queryKey: importsKey,
    queryFn: () => http<ImportListItem[]>('/imports'),
  });
}

export function useImport(id: string) {
  return useQuery({
    queryKey: [...importsKey, id],
    queryFn: () => http<ImportDetails>(`/imports/${id}`),
    enabled: Boolean(id),
  });
}

export type SaveImportVars = { file: File; payload: ImportPayload };

/** Файл и разметка одним запросом: сервер повторно разбирает файл с правками пользователя. */
export function useSaveImport() {
  return useMutation({
    mutationFn: async ({ file, payload }: SaveImportVars) => {
      const form = new FormData();
      form.set('file', file);
      form.set('payload', JSON.stringify(payload));
      return http<ImportDetails>('/imports', { method: 'POST', body: form });
    },
  });
}

/** Привязка импорта к объекту: из карточки берутся шапка и дата договора. */
export function useSetImportObject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, objectId }: { id: string; objectId: string | null }) =>
      http<ImportDetails>(`/imports/${id}/object`, { method: 'PATCH', body: { objectId } }),
    // От объекта зависят импорт, акты, предпросмотр, журнал и реестр — обновляем всё
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useDeleteImport() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/imports/${id}`, { method: 'DELETE' }),
  });
}

/** Страница списка с поиском, сортировкой и фильтрами (параметры — из useListParams). */
export function useImportsPage(query: PagedParams) {
  return usePagedQuery<ImportListItem>(importsKey, '/imports/page', query);
}
