import { ACT_STATUS_LABELS, type ActStatusDto } from '@contracts';
import { Badge } from '@/shared/ui/badge';

const VARIANT: Record<ActStatusDto, 'default' | 'secondary' | 'outline'> = {
  ready: 'default',
  no_quality_doc: 'secondary',
  needs_scheme: 'outline',
};

export function ActStatusBadge({ status }: { status: ActStatusDto }) {
  return <Badge variant={VARIANT[status]}>{ACT_STATUS_LABELS[status]}</Badge>;
}
