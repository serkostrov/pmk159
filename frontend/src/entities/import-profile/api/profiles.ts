import type { ImportProfileDto, ImportProfileSaveInput } from '@contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export const profilesKey = ['import-profiles'] as const;

export function useProfiles() {
  return useQuery({
    queryKey: profilesKey,
    queryFn: () => http<ImportProfileDto[]>('/import-profiles'),
  });
}

export function useSaveProfile() {
  return useMutation({
    mutationFn: (body: ImportProfileSaveInput) =>
      http<ImportProfileDto>('/import-profiles', { method: 'POST', body }),
  });
}

export function useRenameProfile() {
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      http<ImportProfileDto>(`/import-profiles/${id}`, { method: 'PATCH', body: { name } }),
  });
}

export function useDeleteProfile() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/import-profiles/${id}`, { method: 'DELETE' }),
  });
}

/** Профиль для этого формата: отпечаток шапки + лист. */
export function findProfile(
  profiles: ImportProfileDto[],
  fingerprint: string,
  sheetName: string,
): ImportProfileDto | undefined {
  return profiles.find((p) => p.fingerprint === fingerprint && p.sheetName === sheetName);
}
