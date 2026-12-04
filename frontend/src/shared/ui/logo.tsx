import { useId } from 'react';
import { cn } from '@/shared/lib/utils';

/**
 * Знак «ИД-Мастер» в стиле иллюстрации входа: изумрудный градиент, позади ещё один лист
 * («несколько документов»), объёмный готовый акт с подсвеченной строкой и «парящая» галочка.
 * Цвета фиксированные — знак одинаковый в обеих темах. Тот же рисунок — в public/logo.svg.
 */
export function LogoMark({ className }: { className?: string }) {
  // id градиентов уникальны: на странице бывает несколько логотипов
  const id = `logo${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg viewBox="0 0 512 512" className={cn('size-8', className)} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#00c482" />
          <stop offset="1" stopColor="#006155" />
        </linearGradient>
        <linearGradient id={`${id}paper`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#eef3f1" />
        </linearGradient>
        <linearGradient id={`${id}gloss`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}shadow`} x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="18" stdDeviation="16" floodColor="#00332c" floodOpacity="0.35" />
        </filter>
        <filter id={`${id}soft`} x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#00332c" floodOpacity="0.35" />
        </filter>
      </defs>
      <rect width="512" height="512" rx="112" fill={`url(#${id}bg)`} />
      <path
        d="M112 0h288a112 112 0 0 1 112 112v60C380 230 160 160 0 250V112A112 112 0 0 1 112 0z"
        fill={`url(#${id}gloss)`}
      />
      <g transform="rotate(-9 256 256)">
        <rect x="132" y="104" width="218" height="286" rx="30" fill="#ffffff" opacity="0.45" />
      </g>
      <g filter={`url(#${id}shadow)`}>
        <path
          d="M190 102h126l78 78v220a32 32 0 0 1-32 32H190a32 32 0 0 1-32-32V134a32 32 0 0 1 32-32z"
          transform="translate(0 14)"
          fill="#a9cfc4"
        />
        <path
          d="M190 102h126l78 78v220a32 32 0 0 1-32 32H190a32 32 0 0 1-32-32V134a32 32 0 0 1 32-32z"
          fill={`url(#${id}paper)`}
        />
        <path d="M316 102v50a28 28 0 0 0 28 28h50z" fill="#c8fad6" />
        <rect x="196" y="214" width="120" height="20" rx="10" fill="#ffe08a" />
        <rect x="196" y="256" width="156" height="20" rx="10" fill="#dce5e9" />
        <rect x="196" y="298" width="104" height="20" rx="10" fill="#dce5e9" />
      </g>
      <g filter={`url(#${id}soft)`}>
        <circle cx="372" cy="380" r="74" fill="#ffffff" />
        <path
          d="m334 381 26 26 50-56"
          fill="none"
          stroke="#00a76f"
          strokeWidth="30"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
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
