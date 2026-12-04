import { type ComponentProps, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { Eye, EyeOff } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';

/** Поле пароля с кнопкой «показать / скрыть» справа. */
export function PasswordInput({ className, ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input type={visible ? 'text' : 'password'} className={cn('pr-11', className)} {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
        aria-pressed={visible}
        title={visible ? 'Скрыть пароль' : 'Показать пароль'}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:text-foreground"
      >
        <Icon className="size-5" />
      </button>
    </div>
  );
}
