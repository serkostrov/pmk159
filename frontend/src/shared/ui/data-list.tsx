import type { SortDir } from '@contracts';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { cn } from '@/shared/lib/utils';
import { Card } from '@/shared/ui/card';
import { ArrowDown, ArrowUp, ArrowUpDown } from '@/shared/ui/icons';
import { Pager, type Pagination } from '@/shared/ui/pager';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

export type DataColumn<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  /**
   * Место в карточке на телефоне:
   * - `title` — крупная первая строка;
   * - `aside` — справа от заголовка (статус, бейдж);
   * - `meta` (по умолчанию) — строка «подпись: значение»;
   * - `body` — отдельной строкой без подписи (описание, прогресс);
   * - `hidden` — не показывать на телефоне.
   */
  mobile?: 'title' | 'aside' | 'meta' | 'body' | 'hidden';
  /** Поле сортировки на сервере: шапка колонки становится кнопкой */
  sortKey?: string;
  /** Значение для сортировки в браузере (список целиком на клиенте) */
  sortValue?: (row: T) => string | number | null | undefined;
  /** Подпись колонки в выборе сортировки на телефоне, если header — не текст */
  sortLabel?: string;
  /** В ячейке свои кнопки или флажки: нажатие на неё не открывает строку */
  interactive?: boolean;
};

export type DataSort = {
  key?: string;
  dir: SortDir;
  onChange: (key: string, dir: SortDir) => void;
};

type Props<T> = {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  /**
   * Строка — ссылка: открывается кликом, колесиком или Ctrl/Cmd-кликом в новой вкладке,
   * в контекстном меню есть «Открыть в новой вкладке». null — у этой строки ссылки нет.
   */
  rowHref?: (row: T) => string | null;
  /** Подпись ссылки строки для экранного диктора */
  rowLabel?: (row: T) => string;
  empty?: ReactNode;
  /** С какой ширины показывать таблицу (по умолчанию md, 768px) */
  breakpoint?: 'md' | 'lg';
  className?: string;
  /** Сортировка на сервере; без неё колонки с sortValue сортируются в браузере */
  sort?: DataSort;
  /** Страницы на сервере: rows — одна страница. Без неё список листается в браузере */
  pagination?: Pagination;
  /** Размер страницы в браузере, по умолчанию 25 */
  pageSize?: number;
  /** Идёт загрузка новой страницы: прежние строки бледнеют */
  loading?: boolean;
  /**
   * Строка исключена (например, снята галочка при импорте): бледная на всю ширину.
   * Флажки и кнопки («интерактивные» ячейки) остаются яркими, чтобы строку можно было вернуть.
   */
  rowMuted?: (row: T) => boolean;
};

const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });

function compare(a: string | number | null | undefined, b: string | number | null | undefined) {
  // Пустые — всегда в конце, при любом направлении
  if (a === null || a === undefined || a === '') return b === null || b === undefined ? 0 : 1;
  if (b === null || b === undefined || b === '') return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(String(a), String(b));
}

/** Текст подписи колонки для выбора сортировки на телефоне. */
const labelOf = <T,>(c: DataColumn<T>) =>
  c.sortLabel ?? (typeof c.header === 'string' ? c.header : c.key);

/**
 * Список данных: таблица на широком экране, карточки на телефоне.
 * Сортировка — нажатием на шапку (на телефоне — выбором над карточками), под списком —
 * пагинация, видна всегда. Горизонтальной прокрутки таблиц на мобильных не бывает.
 */
export function DataList<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  rowHref,
  rowLabel,
  empty,
  breakpoint = 'md',
  className,
  sort,
  pagination,
  pageSize = 25,
  loading,
  rowMuted,
}: Props<T>) {
  // Режим браузера: своя сортировка и свои страницы
  const [localSort, setLocalSort] = useState<{ key?: string; dir: SortDir }>({ dir: 'asc' });
  const [localPage, setLocalPage] = useState(1);
  const [localSize, setLocalSize] = useState(pageSize);

  const sortable = columns.filter((c) => (sort ? c.sortKey : c.sortValue));
  const activeSort: DataSort = sort ?? {
    ...localSort,
    onChange: (key, dir) => {
      setLocalSort({ key, dir });
      setLocalPage(1);
    },
  };
  // Нажатие на шапку: то же поле — сменить направление, другое — по возрастанию
  const toggle = (key: string) =>
    activeSort.onChange(key, activeSort.key === key && activeSort.dir === 'asc' ? 'desc' : 'asc');

  const sorted = useMemo(() => {
    if (sort || !localSort.key) return rows;
    const column = columns.find((c) => c.key === localSort.key);
    if (!column?.sortValue) return rows;
    const value = column.sortValue;
    const sign = localSort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      const empty = (v: unknown) => v === null || v === undefined || v === '';
      // Пустые остаются в конце и при обратной сортировке
      if (empty(va) || empty(vb)) return compare(va, vb);
      return sign * compare(va, vb);
    });
  }, [rows, columns, sort, localSort]);

  const pager: Pagination = pagination ?? {
    page: localPage,
    pageSize: localSize,
    total: rows.length,
    onPage: setLocalPage,
    onPageSize: (size) => {
      setLocalSize(size);
      setLocalPage(1);
    },
  };
  const pages = Math.max(1, Math.ceil(pager.total / pager.pageSize));
  const page = Math.min(pager.page, pages);
  const visible = pagination
    ? rows
    : sorted.slice((page - 1) * pager.pageSize, page * pager.pageSize);

  // Страница опустела (удалили последние записи) — переходим на последнюю существующую
  const overflow = !!pagination && !rows.length && pagination.total > 0 && pagination.page > 1;
  const onPage = pagination?.onPage;
  useEffect(() => {
    if (overflow && onPage) onPage(pages);
  }, [overflow, onPage, pages]);
  if (overflow) return null;

  if (!rows.length && empty) return <>{empty}</>;

  const by = (place: DataColumn<T>['mobile']) =>
    columns.filter((c) => (c.mobile ?? 'meta') === place);
  const title = by('title');
  const aside = by('aside');
  const body = by('body');
  const meta = by('meta');
  // Ссылка растянута на всю строку поверх ячеек; ячейки с кнопками — над ней
  const hrefOf = (row: T) => rowHref?.(row) ?? null;
  const rowLink = (row: T) => {
    const href = hrefOf(row);
    return href ? (
      <Link
        to={href}
        aria-label={rowLabel?.(row) ?? 'Открыть'}
        className="absolute inset-0 rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset"
      />
    ) : null;
  };
  // Ссылка — в первой обычной ячейке: у «интерактивной» своё позиционирование
  const linkColumn = columns.find((c) => !c.interactive);
  const sortKeyOf = (c: DataColumn<T>) => (sort ? c.sortKey : c.sortValue ? c.key : undefined);

  const mobileSortOptions = sortable.flatMap((c) => {
    const key = sortKeyOf(c) as string;
    return [
      { value: `${key}:asc`, label: `${labelOf(c)} ↑` },
      { value: `${key}:desc`, label: `${labelOf(c)} ↓` },
    ];
  });

  return (
    <div className={cn('min-w-0', className)}>
      <Card
        className={cn(
          'hidden py-0 transition-opacity',
          breakpoint === 'md' ? 'md:block' : 'lg:block',
          loading && 'opacity-60',
        )}
        aria-busy={loading || undefined}
      >
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => {
                const key = sortKeyOf(c);
                const current = key && activeSort.key === key ? activeSort.dir : undefined;
                return (
                  <TableHead
                    key={c.key}
                    className={c.className}
                    aria-sort={
                      current ? (current === 'asc' ? 'ascending' : 'descending') : undefined
                    }
                  >
                    {key ? (
                      <button
                        type="button"
                        onClick={() => toggle(key)}
                        className={cn(
                          'group/sort -mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold transition-colors hover:bg-accent hover:text-foreground',
                          current && 'text-foreground',
                        )}
                      >
                        {c.header}
                        {current === 'asc' ? (
                          <ArrowUp className="size-3.5" />
                        ) : current === 'desc' ? (
                          <ArrowDown className="size-3.5" />
                        ) : (
                          <ArrowUpDown className="size-3.5 opacity-0 transition-opacity group-hover/sort:opacity-60" />
                        )}
                      </button>
                    ) : (
                      c.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((row) => {
              const muted = rowMuted?.(row) ?? false;
              return (
                <TableRow
                  key={rowKey(row)}
                  data-muted={muted || undefined}
                  className={cn(
                    hrefOf(row) && 'relative',
                    (onRowClick || hrefOf(row)) && 'cursor-pointer',
                    muted && 'bg-muted/60 hover:bg-muted/70',
                  )}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((c) => (
                    <TableCell
                      key={c.key}
                      className={cn(
                        'whitespace-normal transition-opacity',
                        hrefOf(row) && c.interactive && 'relative z-10',
                        muted && !c.interactive && 'opacity-45',
                        c.className,
                      )}
                    >
                      {c === linkColumn && rowLink(row)}
                      {c.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {/* Телефон: сортировка выбором, шапки таблицы нет */}
      {mobileSortOptions.length > 0 && (
        <div className={cn('mb-3', breakpoint === 'md' ? 'md:hidden' : 'lg:hidden')}>
          <SimpleSelect
            aria-label="Сортировка"
            value={activeSort.key ? `${activeSort.key}:${activeSort.dir}` : null}
            onChange={(v) => {
              if (!v) return;
              const [key, dir] = v.split(':') as [string, SortDir];
              activeSort.onChange(key, dir);
            }}
            options={mobileSortOptions}
            placeholder="Сортировка"
            className="w-full"
          />
        </div>
      )}

      <div
        className={cn(
          'grid grid-cols-1 gap-3 transition-opacity sm:grid-cols-2',
          breakpoint === 'md' ? 'md:hidden' : 'lg:hidden',
          loading && 'opacity-60',
        )}
      >
        {visible.map((row) => {
          const content = (
            <Card
              key={rowKey(row)}
              data-muted={rowMuted?.(row) || undefined}
              className={cn(
                'h-full gap-1.5 p-4 text-sm',
                rowMuted?.(row) && 'bg-muted/60 [&>*]:opacity-60 [&>*:first-child]:opacity-100',
              )}
            >
              {(title.length > 0 || aside.length > 0) && (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 font-medium">
                    {title.map((c) => (
                      <div key={c.key}>{c.cell(row)}</div>
                    ))}
                  </div>
                  {aside.length > 0 && (
                    <div className="flex shrink-0 items-center gap-1">
                      {aside.map((c) => (
                        <span key={c.key} className={cn(c.interactive && 'relative z-10')}>
                          {c.cell(row)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {body.map((c) => (
                <div key={c.key} className="min-w-0">
                  {c.cell(row)}
                </div>
              ))}
              {meta.length > 0 && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                  {meta.map((c) => (
                    <div key={c.key} className="contents">
                      <dt className="text-muted-foreground">{c.header}</dt>
                      <dd className="min-w-0 break-words">{c.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Card>
          );
          if (hrefOf(row)) {
            return (
              <div
                key={rowKey(row)}
                className="relative h-full min-w-0 rounded-2xl active:opacity-80"
              >
                {content}
                {rowLink(row)}
              </div>
            );
          }
          return onRowClick ? (
            // Не <button>: в карточке бывают свои кнопки и флажки, а кнопка в кнопке — ошибка HTML
            <div
              key={rowKey(row)}
              role="button"
              tabIndex={0}
              className="h-full min-w-0 cursor-pointer text-left active:opacity-80"
              onClick={() => onRowClick(row)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onRowClick(row);
                }
              }}
            >
              {content}
            </div>
          ) : (
            <div key={rowKey(row)} className="min-w-0">
              {content}
            </div>
          );
        })}
      </div>
      <Pager {...pager} page={page} />
    </div>
  );
}
