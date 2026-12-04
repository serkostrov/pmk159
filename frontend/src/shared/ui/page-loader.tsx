import { Loader2 } from '@/shared/ui/icons';

/** Загрузка страницы или сессии. */
export function PageLoader() {
  return (
    <div className="flex min-h-40 flex-1 items-center justify-center text-muted-foreground">
      <Loader2 className="size-6 animate-spin" />
      <span className="sr-only">Загрузка…</span>
    </div>
  );
}
