import { cn } from '@/shared/lib/utils';

/** Знак «ИД-Мастер»: лист документа с загнутым углом и галочкой. Тот же рисунок, что в public/logo.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('size-8', className)} aria-hidden="true">
      <rect width="512" height="512" rx="96" fill="var(--primary)" />
      <path
        d="M150 96h150l82 82v238a20 20 0 0 1-20 20H150a20 20 0 0 1-20-20V116a20 20 0 0 1 20-20z"
        fill="#fff"
      />
      <path d="M300 96v62a20 20 0 0 0 20 20h62z" fill="#c7d2fe" />
      <path
        d="M190 310l45 45 90-100"
        fill="none"
        stroke="var(--primary)"
        strokeWidth="36"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Знак + название: для бокового меню и страницы входа. */
export function Logo({ subtitle = true, className }: { subtitle?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark className="size-9 shrink-0" />
      <div className="leading-tight">
        <div className="font-semibold">ИД-Мастер</div>
        {subtitle && (
          <div className="text-xs text-muted-foreground">Исполнительная документация</div>
        )}
      </div>
    </div>
  );
}
