import type { JournalDto, JournalGrouping, RegistryDto } from '@contracts';
import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export const journalKey = (importId: string, grouping: JournalGrouping) =>
  ['imports', importId, 'journal', grouping] as const;
export const registryKey = (importId: string) => ['imports', importId, 'registry'] as const;

export function useJournal(importId: string, grouping: JournalGrouping) {
  return useQuery({
    queryKey: journalKey(importId, grouping),
    queryFn: () => http<JournalDto>(`/imports/${importId}/journal?group=${grouping}`),
    enabled: Boolean(importId),
  });
}

export function useRegistry(importId: string) {
  return useQuery({
    queryKey: registryKey(importId),
    queryFn: () => http<RegistryDto>(`/imports/${importId}/registry`),
    enabled: Boolean(importId),
  });
}
