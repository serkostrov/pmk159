import type { ImportKind } from '@contracts';
import { Badge } from '@/shared/ui/badge';
import { IMPORT_KIND_LABELS } from '../model/labels';

export function ImportKindBadge({ kind }: { kind: ImportKind }) {
  return (
    <Badge variant={kind === 'ks2' ? 'default' : kind === 'estimate' ? 'secondary' : 'outline'}>
      {IMPORT_KIND_LABELS[kind]}
    </Badge>
  );
}
