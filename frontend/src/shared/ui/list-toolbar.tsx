import { type ReactNode, useEffect, useRef, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Loader2, Search, X } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { type SelectOption, SimpleSelect } from '@/shared/ui/simple-select';

/** Поиск: запрос уходит через 300 мс после последней буквы, Esc очищает поле. */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Поиск',
  loading,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  loading?: boolean;
  className?: string;
}) {
  const [text, setText] = useState(value);
  // Что поле отправило само: такое значение, вернувшись из адреса, не перетирает ввод
  const sent = useRef(value);
  const latest = useRef(onChange);
  latest.current = onChange;
  const send = (next: string) => {
    sent.current = next;
    latest.current(next);
  };

  // Значение сменилось снаружи («Сбросить», «Назад» в браузере)
  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = text;
      latest.current(text);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={text}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && text) {
            e.preventDefault();
            setText('');
            send('');
          }
          if (e.key === 'Enter') send(text);
        }}
        className="pr-9 pl-10 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {loading ? (
        <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : (
        text && (
          <button
            type="button"
            aria-label="Очистить поиск"
            className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={() => {
              setText('');
              send('');
            }}
          >
            <X className="size-4" />
          </button>
        )
      )}
    </div>
  );
}

/** Фильтр-список: пустое значение — «все». */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string | null) => void;
  options: SelectOption[];
  /** Подпись пустого значения, по умолчанию «<label>: все» */
  allLabel?: string;
  className?: string;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <SimpleSelect
      aria-label={label}
      value={value || null}
      onChange={onChange}
      options={options}
      noneLabel={allLabel ?? `${label}: все`}
      placeholder={allLabel ?? `${label}: все`}
      className={cn(
        'w-full sm:w-auto sm:min-w-44',
        current && 'border-foreground/25 bg-accent font-medium',
        className,
      )}
    />
  );
}

/**
 * Панель над списком: поиск, фильтры и «Сбросить», если что-то включено.
 * На телефоне поиск во всю ширину, фильтры — под ним.
 */
export function ListToolbar({
  search,
  filters,
  active = 0,
  onReset,
  children,
  className,
}: {
  search?: {
    value: string;
    onChange: (q: string) => void;
    placeholder?: string;
    loading?: boolean;
  };
  filters?: ReactNode;
  /** Сколько фильтров и поиск включены */
  active?: number;
  onReset?: () => void;
  /** Справа: например, переключатель вида */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center', className)}>
      {search && <SearchInput {...search} className="sm:w-80 lg:w-96" />}
      {filters}
      {active > 0 && onReset && (
        <Button variant="ghost" onClick={onReset} className="self-start text-muted-foreground">
          <X />
          Сбросить
        </Button>
      )}
      {children && <div className="flex items-center gap-2 sm:ml-auto">{children}</div>}
    </div>
  );
}

/** Пусто под фильтр: в отличие от «пока нет записей» — с кнопкой сброса. */
export function NothingFound({ onReset }: { onReset: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Search className="size-7" />
        </span>
        <div>
          <div className="font-semibold">Ничего не найдено</div>
          <div className="text-sm text-muted-foreground">Измените запрос или сбросьте фильтры.</div>
        </div>
        <Button variant="outline" onClick={onReset}>
          <X />
          Сбросить
        </Button>
      </CardContent>
    </Card>
  );
}
