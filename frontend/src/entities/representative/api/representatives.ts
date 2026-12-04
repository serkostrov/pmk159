import type {
  RepresentativeDocumentDto,
  RepresentativeDocumentInput,
  RepresentativeDto,
  RepresentativeInput,
} from '@contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { type PagedParams, usePagedQuery } from '@/shared/api/paged';

export const representativesKey = ['representatives'] as const;

export function useRepresentatives() {
  return useQuery({
    queryKey: representativesKey,
    queryFn: () => http<RepresentativeDto[]>('/representatives'),
  });
}

export function useRepresentative(id: string) {
  return useQuery({
    queryKey: [...representativesKey, id],
    queryFn: () => http<RepresentativeDto>(`/representatives/${id}`),
    enabled: Boolean(id),
  });
}

export function useCreateRepresentative() {
  return useMutation({
    mutationFn: (body: RepresentativeInput) =>
      http<RepresentativeDto>('/representatives', { method: 'POST', body }),
  });
}

export function useUpdateRepresentative() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: RepresentativeInput }) =>
      http<RepresentativeDto>(`/representatives/${id}`, { method: 'PATCH', body }),
  });
}

export function useDeleteRepresentative() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/representatives/${id}`, { method: 'DELETE' }),
  });
}

export function useAddRepresentativeDocument() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: RepresentativeDocumentInput }) =>
      http<RepresentativeDocumentDto>(`/representatives/${id}/documents`, {
        method: 'POST',
        body,
      }),
  });
}

export function useUpdateRepresentativeDocument() {
  return useMutation({
    mutationFn: ({
      id,
      documentId,
      body,
    }: {
      id: string;
      documentId: string;
      body: RepresentativeDocumentInput;
    }) =>
      http<RepresentativeDocumentDto>(`/representatives/${id}/documents/${documentId}`, {
        method: 'PATCH',
        body,
      }),
  });
}

export function useDeleteRepresentativeDocument() {
  return useMutation({
    mutationFn: ({ id, documentId }: { id: string; documentId: string }) =>
      http<void>(`/representatives/${id}/documents/${documentId}`, { method: 'DELETE' }),
  });
}

/** Страница списка с поиском, сортировкой и фильтрами (параметры — из useListParams). */
export function useRepresentativesPage(query: PagedParams) {
  return usePagedQuery<RepresentativeDto>(representativesKey, '/representatives/page', query);
}
