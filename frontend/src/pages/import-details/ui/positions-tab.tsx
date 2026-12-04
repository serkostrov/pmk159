import type { ImportedPositionDto } from '@contracts';
import { useMemo, useState } from 'react';
import { formatMoney, formatNumber } from '@/shared/lib/format';
import { filterByQuery } from '@/shared/lib/search';
import { Badge } from '@/shared/ui/badge';
import { DataList } from '@/shared/ui/data-list';
import { FilterSelect, ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';

const KIND_LABEL: Record<ImportedPositionDto['kind'], string> = {
  work: 'Работа',
  correction: 'Поправка',
  material: 'Материал',
};

const KIND_OPTIONS = [
  { value: 'work', label: 'Работы' },
  { value: 'material', label: 'Материалы' },
  { value: 'correction', label: 'Поправки' },
  { value: 'excluded', label: 'Замены (минус)' },
];

/** Позиции импорта: поиск по названию, коду и разделу, фильтр по типу, сортировка. */
export function PositionsTab({ positions }: { positions: ImportedPositionDto[] }) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');

  const rows = useMemo(() => {
    const byKind = kind
      ? positions.filter((p) => (kind === 'excluded' ? p.excluded : !p.excluded && p.kind === kind))
      : positions;
    return filterByQuery(byKind, q, (p) => [p.name, p.code, p.section, p.subsection, p.unit]);
  }, [positions, q, kind]);
  const active = (q ? 1 : 0) + (kind ? 1 : 0);
  const reset = () => {
    setQ('');
    setKind('');
  };

  return (
    <div className="space-y-3">
      <h2 className="sr-only">Позиции</h2>
      <ListToolbar
        search={{ value: q, onChange: setQ, placeholder: 'Наименование, код, раздел' }}
        filters={
          <FilterSelect
            label="Тип"
            value={kind}
            onChange={(v) => setKind(v ?? '')}
            options={KIND_OPTIONS}
          />
        }
        active={active}
        onReset={reset}
      />
      <DataList
        rows={rows}
        rowKey={(row) => String(row.row)}
        pageSize={100}
        empty={
          active ? (
            <NothingFound onReset={reset} />
          ) : (
            <p className="text-sm text-muted-foreground">Позиции не распознаны.</p>
          )
        }
        columns={[
          {
            key: 'name',
            header: 'Наименование',
            mobile: 'title',
            sortValue: (row) => row.name,
            cell: (row) => (
              <div className="min-w-0">
                <div className="whitespace-normal">{row.name || '—'}</div>
                {row.code && (
                  <div className="font-mono text-xs text-muted-foreground">{row.code}</div>
                )}
              </div>
            ),
          },
          {
            key: 'kind',
            header: 'Тип',
            mobile: 'aside',
            sortValue: (row) => (row.excluded ? 'Замена' : KIND_LABEL[row.kind]),
            cell: (row) => (
              <Badge
                variant={
                  row.excluded
                    ? 'destructive'
                    : row.kind === 'material'
                      ? 'violet'
                      : row.kind === 'correction'
                        ? 'warning'
                        : 'info'
                }
              >
                {row.excluded ? 'Замена' : KIND_LABEL[row.kind]}
              </Badge>
            ),
          },
          {
            key: 'section',
            header: 'Раздел',
            mobile: 'body',
            sortValue: (row) => [row.section, row.subsection].filter(Boolean).join(' · '),
            cell: (row) => (
              <span className="text-xs text-muted-foreground">
                {[row.section, row.subsection].filter(Boolean).join(' · ') || '—'}
              </span>
            ),
          },
          {
            key: 'unit',
            header: 'Ед.',
            sortValue: (row) => row.unit,
            cell: (row) => row.unit || '—',
          },
          {
            key: 'qty',
            header: 'Кол-во',
            sortValue: (row) => row.qty,
            cell: (row) => <span className="tabular-nums">{formatNumber(row.qty)}</span>,
          },
          {
            key: 'price',
            header: 'Цена',
            sortValue: (row) => row.price,
            cell: (row) => <span className="tabular-nums">{formatMoney(row.price)}</span>,
          },
          {
            key: 'cost',
            header: 'Стоимость',
            sortValue: (row) => row.cost,
            cell: (row) => (
              <span className="tabular-nums font-medium">{formatMoney(row.cost)}</span>
            ),
          },
          {
            key: 'row',
            header: 'Стр.',
            mobile: 'hidden',
            sortValue: (row) => row.row,
            cell: (row) => (
              <span className="font-mono text-xs text-muted-foreground">{row.row + 1}</span>
            ),
          },
        ]}
      />
    </div>
  );
}
