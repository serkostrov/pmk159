import type { AuditLogDto } from '@contracts';

/**
 * Куда ведёт строка журнала: акт, импорт, объект или раздел справочника.
 * После удаления сущности ссылки нет — открывать нечего.
 */
export function auditHref(row: AuditLogDto): string | null {
  if (row.action.endsWith('.delete')) return null;
  switch (row.entity) {
    case 'act':
      if (row.importId && row.entityId) return `/imports/${row.importId}/acts/${row.entityId}`;
      return row.importId ? `/imports/${row.importId}` : null;
    case 'import':
      return row.entityId ? `/imports/${row.entityId}` : null;
    case 'object':
      return row.entityId ? `/objects/${row.entityId}` : null;
    case 'organization':
      return '/organizations';
    case 'representative':
      return '/representatives';
    case 'quality':
      return '/quality';
    case 'importProfile':
      return '/profiles';
    case 'workLink':
    case 'placeRule':
    case 'spRule':
      return '/rules';
    case 'reference':
      return '/reference';
    case 'user':
      return '/users';
    default:
      return null;
  }
}
