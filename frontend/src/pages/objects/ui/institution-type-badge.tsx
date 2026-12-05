import type { InstitutionType } from '@contracts';
import { Badge } from '@/shared/ui/badge';

/** Свой цвет на каждый тип, чтобы ГКУ и ГБУ различались в списке с одного взгляда. */
const variants = { ГКУ: 'info', ГБУ: 'violet' } as const satisfies Record<InstitutionType, string>;

export function InstitutionTypeBadge({ type }: { type: InstitutionType }) {
  return <Badge variant={variants[type]}>{type}</Badge>;
}
