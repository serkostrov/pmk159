import type {
  ActCreate,
  ActDto,
  ActsDates,
  ActsDatesResult,
  ActsExport,
  ActsMarks,
  ActsMarksResult,
  ActsMerge,
  ActsOverview,
  ActUpdate,
  MaterialLink,
} from '@contracts';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { apiUrl, download, fetchFile, http } from '@/shared/api/http';

export const actsKey = (importId: string) => ['imports', importId, 'acts'] as const;
export const actsOverviewKey = (importId: string) =>
  ['imports', importId, 'acts-overview'] as const;

export function useActs(importId: string) {
  return useQuery({
    queryKey: actsKey(importId),
    queryFn: () => http<ActDto[]>(`/imports/${importId}/acts`),
    enabled: Boolean(importId),
  });
}

export function useActsOverview(importId: string) {
  return useQuery({
    queryKey: actsOverviewKey(importId),
    queryFn: () => http<ActsOverview>(`/imports/${importId}/acts/overview`),
    enabled: Boolean(importId),
  });
}

export function useUpdateAct() {
  // После успешной мутации общий invalidate в QueryProvider обновит список и сводку
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ActUpdate }) =>
      http<ActDto>(`/acts/${id}`, { method: 'PATCH', body: patch }),
  });
}

export function useCreateAct(importId: string) {
  return useMutation({
    mutationFn: (body: ActCreate) =>
      http<ActDto>(`/imports/${importId}/acts`, { method: 'POST', body }),
  });
}

export function useMergeActs(importId: string) {
  return useMutation({
    mutationFn: (body: ActsMerge) =>
      http<ActDto[]>(`/imports/${importId}/acts/merge`, { method: 'POST', body }),
  });
}

export function useRenumberActs(importId: string) {
  return useMutation({
    mutationFn: (start: number) =>
      http<ActDto[]>(`/imports/${importId}/acts/renumber`, { method: 'POST', body: { start } }),
  });
}

export function useAssignDates(importId: string) {
  return useMutation({
    mutationFn: (body: ActsDates) =>
      http<ActsDatesResult>(`/imports/${importId}/acts/dates`, { method: 'POST', body }),
  });
}

export function useLinkMaterial(importId: string) {
  return useMutation({
    mutationFn: (body: MaterialLink) =>
      http<ActDto[]>(`/imports/${importId}/acts/materials`, { method: 'PATCH', body }),
  });
}

export function useRecreateActs(importId: string) {
  return useMutation({
    mutationFn: () => http<ActDto[]>(`/imports/${importId}/acts/recreate`, { method: 'POST' }),
  });
}

export function useDeleteAct() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/acts/${id}`, { method: 'DELETE' }),
  });
}

/** Один акт: сервер помечает его выгруженным. */
export function useExportAct(importId: string) {
  return useMutation({
    mutationFn: (actId: string) => download(apiUrl(`/imports/${importId}/acts/${actId}/docx`)),
  });
}

/** Пакет: акты или все, если список пуст; zip с отдельными файлами и общим docx. */
export function useExportPackage(importId: string) {
  return useMutation({
    mutationFn: (body: ActsExport) =>
      download(apiUrl(`/imports/${importId}/acts/export`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
  });
}

/**
 * Предпросмотр акта с несохранёнными правками формы: docx без отметки «выгружен».
 * Пока собирается новый вариант, на экране остаётся прежний.
 */
export function useActPreview(importId: string, actId: string, draft: ActUpdate | null) {
  return useQuery({
    queryKey: [...actsKey(importId), actId, 'preview', draft],
    queryFn: ({ signal }) =>
      fetchFile(apiUrl(`/imports/${importId}/acts/${actId}/preview`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft ?? {}),
        signal,
      }),
    enabled: Boolean(importId && actId && draft),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/** Отметки «напечатан» и «скачан»: поставить или снять у нескольких актов. */
export function useActMarks(importId: string) {
  return useMutation({
    mutationFn: (body: ActsMarks) =>
      http<ActsMarksResult>(`/imports/${importId}/acts/marks`, { method: 'PATCH', body }),
  });
}

/** Сохранённый акт в docx без отметки «выгружен» — для печати пачкой. */
export function fetchActPreview(importId: string, actId: string) {
  return fetchFile(apiUrl(`/imports/${importId}/acts/${actId}/preview`));
}
