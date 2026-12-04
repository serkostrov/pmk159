import { PAGE_SIZES } from '@contracts';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { ChevronLeft, ChevronRight } from '@/shared/ui/icons';
import { SimpleSelect } from '@/shared/ui/simple-select';

export type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize?: (size: number) => void;
};

const sizeOptions = PAGE_SIZES.map((size) => ({ value: String(size), label: `${size} строк` }));

/** Номера страниц: первая, последняя и соседи текущей; пропуски — «…». */
function pageNumbers(page: number, pages: number): (number | 'gap')[] {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  // Без одиночных «…»: 1 … 3 → 1 2 3
  if (set.has(3) && !set.has(2) && set.has(1)) set.add(2);
  if (set.has(pages - 2) && !set.has(pages - 1)) set.add(pages - 1);
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

/**
 * Пагинация под таблицей: «1–25 из 134», размер страницы и номера страниц.
 * Показывается всегда, даже если страница одна: видно, сколько всего записей.
 */
export function Pager({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  className,
}: Pagination & {
  className?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pages);
  const from = total ? (current - 1) * pageSize + 1 : 0;
  const to = Math.min(current * pageSize, total);

  return (
    <nav
      aria-label="Страницы списка"
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-3 text-sm text-muted-foreground',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span className="tabular-nums" aria-live="polite">
          {total ? (
            <>
              <span className="font-semibold text-foreground">
                {from}–{to}
              </span>{' '}
              из <span className="font-semibold text-foreground">{total}</span>
            </>
          ) : (
            'Записей нет'
          )}
        </span>
        {onPageSize && (
          <SimpleSelect
            aria-label="Строк на странице"
            value={String(pageSize)}
            onChange={(v) => v && onPageSize(Number(v))}
            options={
              PAGE_SIZES.some((size) => size === pageSize)
                ? sizeOptions
                : [{ value: String(pageSize), label: `${pageSize} строк` }, ...sizeOptions]
            }
            className="h-8 w-[7.5rem]"
          />
        )}
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Предыдущая страница"
          disabled={current <= 1}
          onClick={() => onPage(current - 1)}
        >
          <ChevronLeft />
        </Button>
        {pageNumbers(current, pages).map((p, i) =>
          p === 'gap' ? (
            <span key={`gap-${i}`} className="w-6 text-center">
              …
            </span>
          ) : (
            <Button
              key={p}
              variant={p === current ? 'default' : 'ghost'}
              size="icon-sm"
              aria-label={`Страница ${p}`}
              aria-current={p === current ? 'page' : undefined}
              className={cn('min-w-8 w-auto px-2 tabular-nums', p !== current && 'text-foreground')}
              onClick={() => onPage(p)}
            >
              {p}
            </Button>
          ),
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Следующая страница"
          disabled={current >= pages}
          onClick={() => onPage(current + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}
