import type {
  OrganizationDto,
  OrganizationInput,
  OrganizationsImport,
  OrganizationsImportResult,
} from '@contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { type PagedParams, usePagedQuery } from '@/shared/api/paged';

export const organizationsKey = ['organizations'] as const;

export function useOrganizations() {
  return useQuery({
    queryKey: organizationsKey,
    queryFn: () => http<OrganizationDto[]>('/organizations'),
  });
}

export function useCreateOrganization() {
  return useMutation({
    mutationFn: (body: OrganizationInput) =>
      http<OrganizationDto>('/organizations', { method: 'POST', body }),
  });
}

export function useUpdateOrganization() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: OrganizationInput }) =>
      http<OrganizationDto>(`/organizations/${id}`, { method: 'PATCH', body }),
  });
}

export function useDeleteOrganization() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/organizations/${id}`, { method: 'DELETE' }),
  });
}

export function useImportOrganizations() {
  return useMutation({
    mutationFn: (body: OrganizationsImport) =>
      http<OrganizationsImportResult>('/organizations/import', { method: 'POST', body }),
  });
}

/** Страница списка с поиском, сортировкой и фильтрами (параметры — из useListParams). */
export function useOrganizationsPage(query: PagedParams) {
  return usePagedQuery<OrganizationDto>(organizationsKey, '/organizations/page', query);
}
