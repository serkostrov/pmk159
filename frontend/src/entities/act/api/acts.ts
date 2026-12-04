import type {
  ActCreate,
  ActDto,
  ActsDates,
  ActsDatesResult,
  ActsMerge,
  ActsOverview,
  ActUpdate,
  MaterialLink,
} from '@contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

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
