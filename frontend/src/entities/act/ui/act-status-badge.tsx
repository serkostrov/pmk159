import { ACT_STATUS_LABELS, type ActStatusDto } from '@contracts';
import { Badge } from '@/shared/ui/badge';

/** Готов — зелёный; не хватает документа качества или схемы — янтарный. */
const VARIANT: Record<ActStatusDto, 'success' | 'warning'> = {
  ready: 'success',
  no_quality_doc: 'warning',
  needs_scheme: 'warning',
};

export function ActStatusBadge({ status }: { status: ActStatusDto }) {
  return <Badge variant={VARIANT[status]}>{ACT_STATUS_LABELS[status]}</Badge>;
}
