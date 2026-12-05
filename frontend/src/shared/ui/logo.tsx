import { useId } from 'react';
import { cn } from '@/shared/lib/utils';

/**
 * Знак АИД — прежний «листок» ИД-Мастера в синей палитре: готовый акт с галочкой,
 * а над ним голубое пламя (лист «горит», как голова Аида). Цвета фиксированные —
 * знак одинаковый в обеих темах. Тот же рисунок — в public/logo.svg (favicon).
 */
export function LogoMark({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  // id градиентов уникальны: на странице бывает несколько логотипов
  const id = `logo${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const sheet =
    'M190 102h126l78 78v220a32 32 0 0 1-32 32H190a32 32 0 0 1-32-32V134a32 32 0 0 1 32-32z';
  return (
    <svg
      viewBox="0 0 512 512"
      className={cn('block size-8 shrink-0', className)}
      style={style}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a6be0" />
          <stop offset="1" stopColor="#0b1a4a" />
        </linearGradient>
        <linearGradient id={`${id}paper`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#edf3fb" />
        </linearGradient>
        <linearGradient id={`${id}gloss`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}fire`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#1d5fd6" />
          <stop offset="0.45" stopColor="#3fc8ff" />
          <stop offset="1" stopColor="#a8e6ff" />
        </linearGradient>
        <linearGradient id={`${id}core`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#a8e6ff" />
          <stop offset="1" stopColor="#ffffff" />
        </linearGradient>
        <filter id={`${id}glow`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="14" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={`${id}shadow`} x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="18" stdDeviation="16" floodColor="#06103a" floodOpacity="0.45" />
        </filter>
        <filter id={`${id}soft`} x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#06103a" floodOpacity="0.4" />
        </filter>
      </defs>
      <rect width="512" height="512" rx="112" fill={`url(#${id}bg)`} />
      <path
        d="M112 0h288a112 112 0 0 1 112 112v60C380 230 160 160 0 250V112A112 112 0 0 1 112 0z"
        fill={`url(#${id}gloss)`}
      />
      {/* пламя: языки над листом, низ уходит за лист */}
      <g filter={`url(#${id}glow)`} transform="translate(-40 6) scale(1 1.12)">
        <path
          fill={`url(#${id}fire)`}
          d="M166 250C142 206 150 168 172 128C178 160 192 176 208 172C196 126 216 86 250 44C254 92 270 118 292 126C292 102 304 84 324 66C330 104 346 124 370 128C364 112 368 96 380 84C406 136 404 200 380 250Z"
        />
        <path
          fill={`url(#${id}core)`}
          d="M206 250C196 222 202 196 218 172C224 192 236 200 248 196C242 166 254 142 276 120C280 152 296 168 316 172C316 160 322 150 332 144C348 180 346 222 330 250Z"
        />
      </g>
      <g transform="translate(16 92) scale(0.8)">
        <g filter={`url(#${id}shadow)`}>
          <path d={sheet} transform="translate(0 14)" fill="#8fb0e3" />
          <path d={sheet} fill={`url(#${id}paper)`} />
          <path d="M316 102v50a28 28 0 0 0 28 28h50z" fill="#bfe9ff" />
          <rect x="196" y="214" width="120" height="20" rx="10" fill="#ffe08a" />
          <rect x="196" y="256" width="156" height="20" rx="10" fill="#dbe4f2" />
          <rect x="196" y="298" width="104" height="20" rx="10" fill="#dbe4f2" />
        </g>
        <g filter={`url(#${id}soft)`}>
          <circle cx="380" cy="356" r="74" fill="#ffffff" />
          <path
            d="m342 357 26 26 50-56"
            fill="none"
            stroke="#1d5fd6"
            strokeWidth="30"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>
    </svg>
  );
}

const WORDS = [
  ['А', 'втоматизатор'],
  ['И', 'сполнительной'],
  ['Д', 'окументации'],
] as const;

/**
 * Знак + название столбиком: первые буквы крупнее и в цвете акцента — сверху вниз читается АИД.
 * Подпись ровно в высоту знака: строка — блок с line-height в высоту заглавной Inter (0,725 em),
 * так верх «А» совпадает с верхом знака; снизу оставлен запас под выносной элемент «Д» (0,156 em).
 * size — сторона знака в px.
 */
export function Logo({ size = 54, className }: { size?: number; className?: string }) {
  const big = size / 2.7;
  const line = big * 0.725;
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <LogoMark className="shrink-0" style={{ width: size, height: size }} />
      <div
        className="flex flex-col justify-between font-extrabold whitespace-nowrap text-primary"
        style={{ height: size, paddingBottom: big * 0.156, fontSize: big }}
      >
        {WORDS.map(([first, rest]) => (
          <span key={first} className="block" style={{ height: line, lineHeight: `${line}px` }}>
            {first}
            <span
              className="font-semibold text-foreground"
              style={{ fontSize: big / 1.45, lineHeight: 0 }}
            >
              {rest}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
