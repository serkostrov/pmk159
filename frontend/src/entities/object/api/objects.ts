import type {
  ObjectDetails,
  ObjectInput,
  ObjectListItem,
  ObjectRepresentativesUpdate,
  ObjectsImport,
  ObjectsImportResult,
} from '@contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { type PagedParams, usePagedQuery } from '@/shared/api/paged';

export const objectsKey = ['objects'] as const;

export function useObjects() {
  return useQuery({
    queryKey: objectsKey,
    queryFn: () => http<ObjectListItem[]>('/objects'),
  });
}

export function useObject(id: string) {
  return useQuery({
    queryKey: [...objectsKey, id],
    queryFn: () => http<ObjectDetails>(`/objects/${id}`),
    enabled: Boolean(id),
  });
}

export function useCreateObject() {
  return useMutation({
    mutationFn: (body: ObjectInput) => http<ObjectDetails>('/objects', { method: 'POST', body }),
  });
}

export function useUpdateObject() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ObjectInput }) =>
      http<ObjectDetails>(`/objects/${id}`, { method: 'PATCH', body }),
  });
}

export function useDeleteObject() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/objects/${id}`, { method: 'DELETE' }),
  });
}

export function useSetObjectRepresentatives() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ObjectRepresentativesUpdate }) =>
      http<ObjectDetails>(`/objects/${id}/representatives`, { method: 'PUT', body }),
  });
}

/** Страница списка с поиском, сортировкой и фильтрами (параметры — из useListParams). */
export function useObjectsPage(query: PagedParams) {
  return usePagedQuery<ObjectListItem>(objectsKey, '/objects/page', query);
}

export function useImportObjects() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ObjectsImport) =>
      http<ObjectsImportResult>('/objects/import', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: objectsKey }),
  });
}
