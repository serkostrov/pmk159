import { type ReactNode, type Ref, useId, useRef, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';

type Props<T> = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  /** Подсказки для текущего текста. Пусто — список не показываем, поле работает как обычное */
  items: T[];
  itemKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  onSelect: (item: T) => void;
  placeholder?: string;
  /** Многострочное поле (адрес) */
  multiline?: boolean;
  className?: string;
  'aria-invalid'?: boolean;
  inputMode?: 'numeric' | 'text';
  /** Однострочное поле: фокус из кода (кнопка поиска) заодно открывает список */
  inputRef?: Ref<HTMLInputElement>;
};

/**
 * Поле с выпадающими подсказками: стрелки ↑↓ выбирают, Enter подставляет, Esc закрывает.
 * Без подсказок — обычное поле ввода: недоступный сервис подсказок ничего не ломает.
 */
export function Autocomplete<T>({
  id,
  value,
  onChange,
  items,
  itemKey,
  renderItem,
  onSelect,
  placeholder,
  multiline,
  className,
  inputMode,
  inputRef,
  ...rest
}: Props<T>) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = open && items.length > 0;

  const pick = (item: T) => {
    onSelect(item);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!shown) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => (i + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      pick(items[active]);
    } else if (event.key === 'Escape') {
      // Закрываем только список, а не окно с формой
      event.stopPropagation();
      setOpen(false);
    }
  };

  const common = {
    id,
    value,
    placeholder,
    autoComplete: 'off',
    role: 'combobox' as const,
    'aria-expanded': shown,
    'aria-controls': listId,
    'aria-autocomplete': 'list' as const,
    'aria-activedescendant': shown && active >= 0 ? `${listId}-${active}` : undefined,
    'aria-invalid': rest['aria-invalid'],
    onKeyDown,
    onFocus: () => setOpen(true),
    // Даём кнопке списка сработать до закрытия
    onBlur: () => {
      blurTimer.current = setTimeout(() => setOpen(false), 150);
    },
  };

  return (
    <div className={cn('relative', className)}>
      {multiline ? (
        <Textarea
          {...common}
          className="min-h-16"
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
        />
      ) : (
        <Input
          {...common}
          ref={inputRef}
          inputMode={inputMode}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
        />
      )}
      {shown && (
        <div
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {items.map((item, index) => (
            <div
              key={itemKey(item)}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(item)}
              onKeyDown={() => {}}
              onMouseEnter={() => setActive(index)}
              className={cn(
                'cursor-pointer rounded-md px-2.5 py-1.5 text-sm',
                index === active && 'bg-accent text-accent-foreground',
              )}
            >
              {renderItem(item)}
            </div>
          ))}
          <div className="px-2.5 pt-1 pb-0.5 text-[11px] text-muted-foreground">
            Подсказки DaData
          </div>
        </div>
      )}
    </div>
  );
}
