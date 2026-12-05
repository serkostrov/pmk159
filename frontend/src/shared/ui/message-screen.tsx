import type { ReactNode } from 'react';
import { LogoMark } from '@/shared/ui/logo';

/** Экран-сообщение: 404, ошибка, «вышла новая версия». */
export function MessageScreen({
  code,
  title,
  text,
  actions,
}: {
  code?: string;
  title: string;
  text: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <LogoMark className="size-[54px] opacity-90" />
      {code && (
        <div className="text-5xl font-semibold text-muted-foreground tabular-nums">{code}</div>
      )}
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="max-w-md text-sm text-muted-foreground">{text}</div>
      {actions && <div className="flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}
