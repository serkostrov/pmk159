import type { ImportProfileDto } from '@contracts';
import { COLUMN_ROLE_LABELS, type ColumnRole, type SheetAnalysis } from '@core';
import type { ReactNode } from 'react';
import { formatMoney, formatNumber, plural } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { CircleCheck, FileWarning, TriangleAlertIcon } from '@/shared/ui/icons';

type Props = {
  analysis: SheetAnalysis | null;
  profile: ImportProfileDto | null;
  canSave: boolean;
  saving: boolean;
  onSave: () => void;
  onSaveProfile: () => void;
  savingProfile: boolean;
  onReplaceFile: () => void;
  /** Блок над кнопками сохранения — выбор объекта для КС-2 */
  objectSlot?: ReactNode;
};

const roleNames = (roles: string[]) =>
  roles.map((r) => COLUMN_ROLE_LABELS[r as ColumnRole] ?? r).join(', ');

/** Живой итог разметки: что распознано, что не сошлось, можно ли сохранять. */
export function MarkupSummary({
  analysis,
  profile,
  canSave,
  saving,
  onSave,
  onSaveProfile,
  savingProfile,
  onReplaceFile,
  objectSlot,
}: Props) {
  if (!analysis) {
    return (
      <Card className="border-warning/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TriangleAlertIcon className="size-4 text-warning" />
            Шапка не найдена
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Укажите строку с заголовками: нажмите номер строки слева и выберите «Строка — заголовок
            таблицы». Без шапки позиции не собрать.
          </p>
          <Button variant="outline" className="w-full" onClick={onReplaceFile}>
            Выбрать другой файл
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { checks } = analysis;
  const missing = checks.missingRoles;
  const unsure = Object.entries(analysis.confidence)
    .filter(([, v]) => (v ?? 0) < 0.6)
    .map(([r]) => r as ColumnRole);
  const matched = checks.totalMatch !== null;
  const unknown = checks.unknownRows.length;
  const incomplete = checks.incompleteRows.length;

  return (
    <Card className="sticky top-0">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          Итог разметки
          {profile && <Badge variant="secondary">Профиль: {profile.name}</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Позиций" value={String(analysis.positions.length)} />
          <Stat label="Разделов" value={String(checks.sections)} />
          <Stat label="Работ" value={String(checks.works)} />
          <Stat label="Материалов" value={String(checks.materials)} />
          <Stat label="Поправок" value={String(checks.corrections)} />
          <Stat
            label="Замен"
            value={String(checks.negative)}
            hint="Отрицательные, в акты не идут"
          />
        </div>

        <div
          className={cn(
            'rounded-lg border p-3',
            matched
              ? 'border-success/40 bg-success-soft/50'
              : 'border-destructive/40 bg-destructive/5',
          )}
        >
          <div className="flex items-start gap-2">
            {matched ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" />
            ) : (
              <FileWarning className="mt-0.5 size-4 shrink-0 text-destructive" />
            )}
            <div className="min-w-0">
              <div className="font-medium">Сумма позиций: {formatMoney(checks.costSum)}</div>
              {checks.totalMatch ? (
                <div className="text-xs text-muted-foreground">
                  Сходится с «{checks.totalMatch.label}» ({formatMoney(checks.totalMatch.value)})
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  Не сходится ни с одной итоговой строкой файла. Проверьте, что все позиции попали в
                  разбор.
                </div>
              )}
            </div>
          </div>
        </div>

        {missing.length > 0 && <Note title="Не указаны колонки">{roleNames(missing)}</Note>}

        {unsure.length > 0 && <Note title="Проверьте колонки">{roleNames(unsure)}</Note>}

        <div className="space-y-1 text-xs text-muted-foreground">
          <div>
            Не распознано:{' '}
            {unknown === 0 ? (
              <span className="text-success">0 строк</span>
            ) : (
              <span className="text-destructive">
                {unknown} {plural(unknown, 'строка', 'строки', 'строк')} —{' '}
                {checks.unknownRows
                  .slice(0, 12)
                  .map((r) => r + 1)
                  .join(', ')}
                {unknown > 12 ? '…' : ''}
              </span>
            )}
          </div>
          {incomplete > 0 && (
            <div>
              Без единицы или количества:{' '}
              <span className="text-destructive">
                {incomplete} {plural(incomplete, 'строка', 'строки', 'строк')}
              </span>
            </div>
          )}
          {!objectSlot && analysis.meta.object && <div>Объект: {analysis.meta.object}</div>}
          {analysis.meta.title && <div>Документ: {analysis.meta.title}</div>}
        </div>

        {objectSlot}

        <div className="flex flex-col gap-2 border-t pt-3">
          <Button onClick={onSave} disabled={!canSave || saving}>
            {saving ? 'Сохраняем…' : 'Сохранить импорт'}
          </Button>
          <Button variant="outline" onClick={onSaveProfile} disabled={savingProfile}>
            {savingProfile ? 'Сохраняем профиль…' : 'Сохранить как профиль'}
          </Button>
          <Button variant="ghost" onClick={onReplaceFile}>
            Загрузить другой файл
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg bg-muted/50 px-2.5 py-1.5" title={hint}>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="font-medium">{formatNumber(Number(value))}</div>
    </div>
  );
}

function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded-xl bg-warning-soft p-3 text-xs">
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-warning" />
      <div>
        <div className="font-medium">{title}</div>
        <div className="text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

/** Счётчики для шапки экрана. */
export const positionsLabel = (n: number) => `${n} ${plural(n, 'позиция', 'позиции', 'позиций')}`;
