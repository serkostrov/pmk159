import {
  COLUMN_ROLE_LABELS,
  COLUMN_ROLES,
  type ColumnMapping,
  type ColumnRole,
  cellNumber,
  cellText,
  columnLetter,
  columnTitles,
  type Grid,
  type HeaderInfo,
  LOW_CONFIDENCE,
  type RowKind,
  type RowOverrides,
} from '@core';
import { useMemo, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { Copy, FileSpreadsheet } from '@/shared/ui/icons';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { RoleSelect } from './role-select';

const KIND_OPTIONS = [
  'section',
  'subsection',
  'work',
  'correction',
  'material',
  'note',
  'total',
  'other',
  'empty',
] as const;

const KIND_LABELS: Record<(typeof KIND_OPTIONS)[number], string> = {
  section: 'Раздел',
  subsection: 'Подраздел',
  work: 'Работа',
  correction: 'Поправка',
  material: 'Материал',
  note: 'Примечание',
  total: 'Итоги',
  other: 'Не распознано',
  empty: 'Пустая',
};

const ROW_STYLE: Record<RowKind, string> = {
  meta: 'bg-muted/30 text-muted-foreground',
  header: 'bg-muted/60 font-medium',
  empty: '',
  section: 'bg-primary/5 font-medium',
  subsection: 'bg-muted/30',
  work: '',
  material: 'bg-emerald-50/50 dark:bg-emerald-950/10',
  correction: 'bg-amber-50/60 dark:bg-amber-950/10',
  note: 'text-muted-foreground italic',
  total: 'bg-muted/50 font-medium',
  other: 'bg-destructive/5',
};

const CELL_STYLE: Partial<Record<ColumnRole, string>> = {
  seq: 'w-16 text-right',
  pos: 'w-20 text-right',
  name: 'min-w-64 whitespace-normal',
  code: 'min-w-44 whitespace-normal',
  unit: 'w-24',
  qty: 'w-24 text-right',
  price: 'w-28 text-right',
  cost: 'w-32 text-right',
};

const PAGE = 150;

type Props = {
  grid: Grid;
  header: HeaderInfo | null;
  kinds: RowKind[] | null;
  mapping: ColumnMapping;
  confidence: Partial<Record<ColumnRole, number>>;
  rowOverrides: RowOverrides;
  onRoleChange: (role: ColumnRole | null, column: number) => void;
  onHeaderChange: (header: HeaderInfo) => void;
  onRowKindChange: (row: number, kind: RowKind) => void;
  onApplyKindToSimilar: (row: number) => void;
};

/** Сетка листа как в Excel: шапка, роли колонок, тип каждой строки. */
export function MarkupGrid({
  grid,
  header,
  kinds,
  mapping,
  confidence,
  rowOverrides,
  onRoleChange,
  onHeaderChange,
  onRowKindChange,
  onApplyKindToSimilar,
}: Props) {
  const [limit, setLimit] = useState(PAGE);
  const titles = useMemo(() => (header ? columnTitles(grid, header) : []), [grid, header]);
  // Номер строки Excel — её адрес и ключ: строки не переставляются
  const rowKeys = useMemo(() => grid.rows.map((_, r) => `row-${r}`), [grid]);
  const shown = Math.min(limit, grid.rows.length);

  const roleOf = (c: number) => COLUMN_ROLES.find((role) => mapping[role] === c) ?? null;

  const setHeaderRow = (r: number) => onHeaderChange({ start: r, end: r, dataStart: r + 1 });
  const extendHeader = (r: number) => {
    if (!header) return setHeaderRow(r);
    onHeaderChange({ start: Math.min(header.start, r), end: r, dataStart: r + 1 });
  };
  const setDataStart = (r: number) => {
    if (!header || r <= header.end) return;
    onHeaderChange({ ...header, dataStart: r });
  };

  return (
    <div className="min-w-0 space-y-2">
      <div className="max-h-[62vh] overflow-auto rounded-lg border bg-card">
        <Table className="min-w-[980px]">
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow className="align-top hover:bg-transparent">
              <TableHead className="w-14 text-xs">Стр.</TableHead>
              {Array.from({ length: grid.width }, (_, c) => {
                const role = roleOf(c);
                const value = role ? (confidence[role] ?? null) : null;
                return (
                  <TableHead key={`col-${columnLetter(c)}`} className="min-w-36 py-2">
                    <div className="space-y-1.5">
                      <div className="text-[11px] leading-tight font-normal text-muted-foreground">
                        <span className="mr-1 font-medium text-foreground">{columnLetter(c)}</span>
                        <span className="line-clamp-2" title={titles[c]}>
                          {titles[c] || 'без заголовка'}
                        </span>
                      </div>
                      <RoleSelect
                        value={role}
                        confidence={value}
                        aria-label={`Колонка ${columnLetter(c)}`}
                        onChange={(next) => onRoleChange(next, c)}
                      />
                    </div>
                  </TableHead>
                );
              })}
              <TableHead className="sticky right-0 z-1 w-44 bg-card/95 py-2 align-bottom text-xs backdrop-blur">
                Тип строки
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {grid.rows.slice(0, shown).map((row, r) => {
              const kind = kinds?.[r] ?? (r < (header?.dataStart ?? 0) ? 'meta' : 'other');
              const inHeader = !!header && r >= header.start && r <= header.end;
              const dataRow = !!header && r >= header.dataStart;
              const overridden = rowOverrides[r] !== undefined;
              const badge =
                kind === 'meta' || kind === 'header' || kind === 'empty' || dataRow ? null : kind;
              const firstText =
                row.map((v) => cellText(v).trim()).find((t) => t && cellNumber(t) === null) ?? '';
              return (
                <TableRow
                  key={rowKeys[r]}
                  className={cn(ROW_STYLE[kind], inHeader && 'outline outline-primary/40')}
                >
                  <TableCell className="p-1 align-top">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="xs"
                          className="w-full justify-start font-mono text-[11px] text-muted-foreground"
                          title="Задать строку заголовка или начало данных"
                        >
                          {r + 1}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-72">
                        <DropdownMenuLabel>Границы таблицы</DropdownMenuLabel>
                        <DropdownMenuItem onSelect={() => setHeaderRow(r)}>
                          Строка — заголовок таблицы
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => extendHeader(r)}>
                          Продлить заголовок до этой строки
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          disabled={!header || r <= header.end}
                          onSelect={() => setDataStart(r)}
                        >
                          Данные начинаются с этой строки
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>

                  {Array.from({ length: grid.width }, (_, c) => {
                    const value = row[c] ?? null;
                    const role = roleOf(c);
                    return (
                      <TableCell
                        key={`col-${columnLetter(c)}`}
                        className={cn(
                          'max-w-80 p-1.5 text-xs whitespace-pre-line',
                          CELL_STYLE[role ?? 'name'],
                        )}
                        title={cellText(value)}
                      >
                        <span className="line-clamp-2">{cellText(value)}</span>
                      </TableCell>
                    );
                  })}

                  <TableCell className="sticky right-0 z-1 w-44 bg-card/95 p-1 align-top backdrop-blur">
                    {dataRow ? (
                      <div className="flex items-center gap-1">
                        <SimpleSelect
                          value={kind}
                          onChange={(v) => onRowKindChange(r, (v as RowKind) ?? kind)}
                          options={KIND_OPTIONS.map((k) => ({ value: k, label: KIND_LABELS[k] }))}
                          className="h-6 w-32 text-[11px]"
                          aria-label={`Тип строки ${r + 1}`}
                        />
                        {overridden && (
                          <span
                            className="size-1.5 shrink-0 rounded-full bg-primary"
                            title="Тип изменён вручную"
                          />
                        )}
                        {firstText && (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            title="Применить тип ко всем похожим строкам"
                            onClick={() => onApplyKindToSimilar(r)}
                          >
                            <Copy />
                          </Button>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        {badge ? KIND_LABELS[badge as keyof typeof KIND_LABELS] : 'Шапка'}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span>
          Показано {shown} из {grid.rows.length} строк
        </span>
        {shown < grid.rows.length && (
          <Button variant="outline" size="xs" onClick={() => setLimit((l) => l + PAGE)}>
            Показать ещё {Math.min(PAGE, grid.rows.length - shown)}
          </Button>
        )}
        {grid.rows.length === 0 && (
          <span className="inline-flex items-center gap-1">
            <FileSpreadsheet className="size-3.5" /> Лист пуст
          </span>
        )}
      </div>
    </div>
  );
}

/** Роли, для которых автоопределение сомневается. */
export const unsureRoles = (confidence: Partial<Record<ColumnRole, number>>) =>
  COLUMN_ROLES.filter((role) => {
    const value = confidence[role];
    return value !== undefined && value < LOW_CONFIDENCE;
  }).map((role) => COLUMN_ROLE_LABELS[role]);
