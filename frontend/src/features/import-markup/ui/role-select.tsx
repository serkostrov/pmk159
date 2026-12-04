import { COLUMN_ROLE_LABELS, COLUMN_ROLES, type ColumnRole, LOW_CONFIDENCE } from '@core';
import { cn } from '@/shared/lib/utils';
import { SimpleSelect } from '@/shared/ui/simple-select';

const OPTIONS = COLUMN_ROLES.map((role) => ({ value: role, label: COLUMN_ROLE_LABELS[role] }));

type Props = {
  value: ColumnRole | null;
  confidence: number | null;
  onChange: (role: ColumnRole | null) => void;
  'aria-label'?: string;
};

/** Роль колонки на экране разметки; низкая уверенность автоопределения — янтарная рамка. */
export function RoleSelect({ value, confidence, onChange, 'aria-label': ariaLabel }: Props) {
  const unsure = confidence !== null && confidence < LOW_CONFIDENCE;
  return (
    <SimpleSelect
      value={value}
      onChange={(v) => onChange((v as ColumnRole | null) ?? null)}
      options={OPTIONS}
      noneLabel="Не использовать"
      placeholder="Не использовать"
      className={cn('h-7 w-full text-xs', unsure && 'border-amber-500/70')}
      aria-label={ariaLabel}
    />
  );
}
