import { AUDIT_ACTIONS, type AuditAction } from '@contracts';
import { Badge } from '@/shared/ui/badge';

/** Цвет бейджа действия в журнале — по разделу (entity), чтобы глаз быстро цеплялся. */
const ACTION_VARIANTS: Record<
  string,
  'default' | 'info' | 'success' | 'warning' | 'destructive' | 'secondary' | 'violet' | 'outline'
> = {
  auth: 'secondary',
  user: 'violet',
  act: 'info',
  import: 'default',
  quality: 'success',
  reference: 'warning',
};

/** Бейдж действия: подпись из каталога, цвет — по разделу. */
export function AuditActionBadge({ action }: { action: AuditAction }) {
  const meta = AUDIT_ACTIONS[action];
  const entity = meta?.entity ?? action.split('.')[0] ?? '';
  return <Badge variant={ACTION_VARIANTS[entity] ?? 'outline'}>{meta?.label ?? action}</Badge>;
}
