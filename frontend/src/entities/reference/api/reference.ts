import type {
  ReferenceCompareDto,
  ReferenceImport,
  ReferenceImportResult,
  ReferenceQuarterDto,
  ReferenceSuggestionsDto,
  ReferenceWorkDto,
} from '@contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { type PagedParams, usePagedQuery } from '@/shared/api/paged';

export const referenceKey = ['reference-works'] as const;

export function useReferenceQuarters() {
  return useQuery({
    queryKey: [...referenceKey, 'quarters'],
    queryFn: () => http<ReferenceQuarterDto[]>('/reference-works/quarters'),
  });
}

export function useReferenceWorks(quarter: string | null) {
  return useQuery({
    queryKey: [...referenceKey, 'list', quarter],
    queryFn: () =>
      http<ReferenceWorkDto[]>(`/reference-works?quarter=${encodeURIComponent(quarter ?? '')}`),
    enabled: Boolean(quarter),
  });
}

export function useImportReference() {
  return useMutation({
    mutationFn: (body: ReferenceImport) =>
      http<ReferenceImportResult>('/reference-works/import', { method: 'POST', body }),
  });
}

/** Одна работа квартала. */
export function useDeleteReferenceWork() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/reference-works/${id}`, { method: 'DELETE' }),
  });
}

/** Квартал целиком. */
export function useDeleteReferenceQuarter() {
  return useMutation({
    mutationFn: (quarter: string) =>
      http<{ deleted: number }>('/reference-works/quarter', {
        method: 'DELETE',
        query: { quarter },
      }),
  });
}

export function useReferenceCompare(from: string | null, to: string | null) {
  return useQuery({
    queryKey: [...referenceKey, 'compare', from, to],
    queryFn: () =>
      http<ReferenceCompareDto>(
        `/reference-works/compare?from=${encodeURIComponent(from ?? '')}&to=${encodeURIComponent(to ?? '')}`,
      ),
    enabled: Boolean(from && to && from !== to),
  });
}

export function useReferenceSuggestions(importId: string, quarter?: string | null) {
  return useQuery({
    queryKey: [...referenceKey, 'suggestions', importId, quarter],
    queryFn: () =>
      http<ReferenceSuggestionsDto>(
        `/imports/${importId}/reference-suggestions${
          quarter ? `?quarter=${encodeURIComponent(quarter)}` : ''
        }`,
      ),
    enabled: Boolean(importId),
  });
}

/** Страница списка с поиском, сортировкой и фильтрами (параметры — из useListParams). */
export function useReferenceWorksPage(query: PagedParams) {
  return usePagedQuery<ReferenceWorkDto>(referenceKey, '/reference-works/page', query, {
    enabled: Boolean(query.quarter),
  });
}

/** Единицы измерения квартала — для фильтра. */
export function useReferenceUnits(quarter: string | null) {
  return useQuery({
    queryKey: [...referenceKey, 'units', quarter],
    queryFn: () => http<string[]>('/reference-works/units', { query: { quarter } }),
    enabled: !!quarter,
  });
}
