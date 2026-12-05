import type { ImportProfileDto } from '@contracts';
import type {
  ColumnMapping,
  ColumnRole,
  Grid,
  HeaderInfo,
  RowKind,
  RowOverrides,
  SheetAnalysis,
} from '@core';
import type { ReactNode } from 'react';
import { Badge } from '@/shared/ui/badge';
import { FileSpreadsheet } from '@/shared/ui/icons';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { MarkupGrid } from './markup-grid';
import { MarkupSummary } from './markup-summary';

type Props = {
  fileName: string;
  sheetNames: string[];
  sheetName: string;
  onSheetChange: (name: string) => void;
  grid: Grid;
  header: HeaderInfo | null;
  analysis: SheetAnalysis | null;
  mapping: ColumnMapping;
  confidence: Partial<Record<ColumnRole, number>>;
  rowOverrides: RowOverrides;
  profile: ImportProfileDto | null;
  canSave: boolean;
  saving: boolean;
  savingProfile: boolean;
  onSave: () => void;
  onSaveProfile: () => void;
  onReplaceFile: () => void;
  onRoleChange: (role: ColumnRole | null, column: number) => void;
  onHeaderChange: (header: HeaderInfo) => void;
  onRowKindChange: (row: number, kind: RowKind) => void;
  onApplyKindToSimilar: (row: number) => void;
  /** Выбор объекта — показывается в итоге разметки над кнопками сохранения */
  objectSlot?: ReactNode;
};

/** Экран разметки: сетка листа слева, живой итог справа. */
export function ImportMarkup({
  fileName,
  sheetNames,
  sheetName,
  onSheetChange,
  grid,
  header,
  analysis,
  mapping,
  confidence,
  rowOverrides,
  profile,
  canSave,
  saving,
  savingProfile,
  onSave,
  onSaveProfile,
  onReplaceFile,
  onRoleChange,
  onHeaderChange,
  onRowKindChange,
  onApplyKindToSimilar,
  objectSlot,
}: Props) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileSpreadsheet className="size-5 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium" title={fileName}>
            {fileName}
          </span>
        </div>
        {sheetNames.length > 1 && (
          <div className="flex items-center gap-1.5 text-sm">
            <span className="text-muted-foreground">Лист:</span>
            <SimpleSelect
              value={sheetName}
              onChange={(v) => v && onSheetChange(v)}
              options={sheetNames.map((s) => ({ value: s, label: s }))}
              className="h-7 w-52"
              aria-label="Лист файла"
            />
          </div>
        )}
        {profile && <Badge variant="secondary">Разметка из профиля</Badge>}
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-2">
          <MarkupGrid
            grid={grid}
            header={header}
            kinds={analysis?.kinds ?? null}
            mapping={mapping}
            confidence={confidence}
            rowOverrides={rowOverrides}
            onRoleChange={onRoleChange}
            onHeaderChange={onHeaderChange}
            onRowKindChange={onRowKindChange}
            onApplyKindToSimilar={onApplyKindToSimilar}
          />
          <Legend />
        </div>
        <MarkupSummary
          analysis={analysis}
          profile={profile}
          canSave={canSave}
          saving={saving}
          onSave={onSave}
          onSaveProfile={onSaveProfile}
          savingProfile={savingProfile}
          onReplaceFile={onReplaceFile}
          objectSlot={objectSlot}
        />
      </div>
    </div>
  );
}

const LEGEND = [
  ['bg-row-section', 'Раздел'],
  ['bg-muted', 'Подраздел'],
  ['bg-card border', 'Работа'],
  ['bg-row-material', 'Материал'],
  ['bg-row-correction', 'Поправка'],
  ['bg-destructive/20', 'Не распознано'],
] as const;

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {LEGEND.map(([className, label]) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span className={`size-3 rounded-sm ${className}`} />
          {label}
        </span>
      ))}
      <span className="ml-auto">Номер строки слева — границы шапки и данных</span>
    </div>
  );
}
