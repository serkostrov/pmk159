import type { AuditLogDto, Page } from '@contracts';
import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { type PagedParams, usePagedQuery } from '@/shared/api/paged';

export const auditKey = ['audit'] as const;

/** Страница журнала действий. */
export function useAuditPage(query: PagedParams) {
  return usePagedQuery<AuditLogDto>(auditKey, '/audit/page', query);
}

/** История одного акта или объекта — тот же журнал с фильтром по сущности. */
export function useEntityAudit(entity: string, entityId: string) {
  return useQuery({
    queryKey: [auditKey, 'entity', entity, entityId],
    queryFn: () =>
      http<Page<AuditLogDto>>(`/audit/page`, {
        query: { entity, entityId, pageSize: 50, sort: 'createdAt', dir: 'desc' },
      }).then((page) => page.items),
  });
}
