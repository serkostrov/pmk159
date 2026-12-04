/**
 * Иллюстрация страницы входа: несколько исходных документов (КС-2, смета, сертификат)
 * → один готовый акт с галочкой. Объём — толщиной листов, градиентами и мягкими тенями.
 * Цвета — токены темы, поэтому рисунок сам подстраивается под светлую и тёмную тему.
 */
import type { ReactNode } from 'react';

/** Лист с «толщиной»: снизу кромка темнее, сверху светлый градиент. */
function Sheet({ w, h, children }: { w: number; h: number; children?: ReactNode }) {
  return (
    <g filter="url(#li-shadow)">
      <rect x="0" y="5" width={w} height={h} rx="12" fill="var(--input)" />
      <rect width={w} height={h} rx="12" fill="url(#li-paper)" />
      <rect width={w} height={h} rx="12" fill="none" stroke="var(--border)" />
      {children}
    </g>
  );
}

/** Строки текста на листе. */
function Lines({
  x,
  y,
  widths,
  gap = 12,
}: {
  x: number;
  y: number;
  widths: number[];
  gap?: number;
}) {
  return (
    <>
      {widths
        .map((w, i) => ({ w, top: y + i * gap }))
        .map(({ w, top }) => (
          <rect key={top} x={x} y={top} width={w} height="5" rx="2.5" fill="var(--border)" />
        ))}
    </>
  );
}

/** Ярлык типа файла в углу листа. */
function Tag({ x, y, label, color }: { x: number; y: number; label: string; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="30" height="16" rx="5" fill={color} />
      <text x="15" y="11.5" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#fff">
        {label}
      </text>
    </g>
  );
}

export function LoginIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 460 340" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="li-paper" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="var(--card)" />
          <stop offset="1" stopColor="var(--muted)" />
        </linearGradient>
        <radialGradient id="li-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--primary)" stopOpacity="0.22" />
          <stop offset="0.6" stopColor="var(--primary)" stopOpacity="0.08" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="li-accent" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--ring)" />
          <stop offset="1" stopColor="var(--primary)" />
        </linearGradient>
        <filter id="li-shadow" x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#637381" floodOpacity="0.22" />
        </filter>
        <filter id="li-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#637381" floodOpacity="0.3" />
        </filter>
      </defs>

      {/* Свечение и тени на «полу» */}
      <circle cx="230" cy="170" r="170" fill="url(#li-glow)" />
      <ellipse cx="128" cy="292" rx="96" ry="10" fill="var(--foreground)" opacity="0.06" />
      <ellipse cx="365" cy="300" rx="80" ry="10" fill="var(--foreground)" opacity="0.08" />

      {/* Исходные документы веером: сертификат, смета, КС-2 */}
      <g transform="translate(14 122) rotate(-12 60 80)">
        <Sheet w={118} h={150}>
          <Tag x={10} y={10} label="PDF" color="#ff5630" />
          <circle cx="30" cy="48" r="14" fill="var(--warning-soft)" />
          <path
            d="m24 48 4.5 4.5 8-9"
            stroke="var(--warning)"
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Lines x={16} y={74} widths={[86, 70, 80, 54]} />
        </Sheet>
      </g>
      <g transform="translate(58 94) rotate(-4 60 80)">
        <Sheet w={118} h={150}>
          <Tag x={10} y={10} label="XLS" color="#118d57" />
          <rect
            x="48"
            y="15"
            width="54"
            height="7"
            rx="3.5"
            fill="var(--foreground)"
            opacity="0.7"
          />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <g key={i} transform={`translate(16 ${40 + i * 16})`}>
              <rect
                width="16"
                height="8"
                rx="2"
                fill={i === 0 ? 'var(--row-section)' : 'var(--border)'}
              />
              <rect x="22" width="48" height="8" rx="2" fill="var(--border)" />
              <rect
                x="76"
                width="10"
                height="8"
                rx="2"
                fill={i === 3 ? 'var(--row-material)' : 'var(--border)'}
              />
            </g>
          ))}
        </Sheet>
      </g>
      <g transform="translate(102 70) rotate(5 60 80)">
        <Sheet w={118} h={150}>
          <Tag x={10} y={10} label="КС-2" color="#006c9c" />
          <rect
            x="48"
            y="15"
            width="54"
            height="7"
            rx="3.5"
            fill="var(--foreground)"
            opacity="0.7"
          />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <g key={i} transform={`translate(16 ${40 + i * 16})`}>
              <rect width="58" height="8" rx="2" fill="var(--border)" />
              <rect
                x="64"
                width="22"
                height="8"
                rx="2"
                fill={i === 1 ? 'var(--info-soft)' : 'var(--border)'}
              />
            </g>
          ))}
        </Sheet>
      </g>

      {/* Поток к результату */}
      <path
        d="M228 172 C 248 154, 262 154, 274 164"
        stroke="var(--primary)"
        strokeWidth="2.5"
        strokeDasharray="5 6"
        fill="none"
        strokeLinecap="round"
        opacity="0.5"
      />
      <g transform="translate(238 164)" filter="url(#li-soft)">
        <circle cx="22" cy="22" r="22" fill="url(#li-accent)" />
        <path
          d="M13 22h17m-7-7 7 7-7 7"
          stroke="var(--primary-foreground)"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Готовый акт */}
      <g transform="translate(290 54) rotate(3 75 105)">
        <Sheet w={150} h={210}>
          <path d="M12 0h126a12 12 0 0 1 12 12v24H0V12A12 12 0 0 1 12 0z" fill="url(#li-accent)" />
          <text
            x="16"
            y="23"
            fontSize="12"
            fontWeight="700"
            fill="var(--primary-foreground)"
            letterSpacing="0.5"
          >
            АОСР № 12
          </text>
          <Lines x={16} y={52} widths={[118, 96, 108]} />
          <rect x="16" y="52" width="58" height="5" rx="2.5" fill="var(--highlight)" />
          <rect x="16" y="64" width="40" height="5" rx="2.5" fill="var(--highlight)" />
          <Lines x={16} y={96} widths={[110, 84, 118, 70]} />
          <rect x="16" y="108" width="50" height="5" rx="2.5" fill="var(--highlight)" />
          {/* Подпись и печать */}
          <path
            d="M18 176 c 8 -14, 14 6, 22 -6 s 10 8, 18 -2"
            stroke="var(--foreground)"
            strokeWidth="1.6"
            fill="none"
            opacity="0.55"
            strokeLinecap="round"
          />
          <circle
            cx="112"
            cy="172"
            r="18"
            fill="none"
            stroke="var(--info)"
            strokeWidth="2"
            opacity="0.45"
          />
          <circle
            cx="112"
            cy="172"
            r="12"
            fill="none"
            stroke="var(--info)"
            strokeWidth="1.2"
            opacity="0.35"
          />
        </Sheet>
      </g>

      {/* Галочка «готово» — парит над актом */}
      <g transform="translate(404 34)" filter="url(#li-soft)">
        <circle cx="20" cy="20" r="20" fill="var(--success)" />
        <path
          d="m11 20 6 6 12-13"
          stroke="var(--card)"
          strokeWidth="3.5"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Плашки */}
      <g transform="translate(320 272)" filter="url(#li-soft)">
        <rect width="86" height="26" rx="13" fill="var(--card)" />
        <circle cx="16" cy="13" r="5" fill="var(--success)" />
        <text x="28" y="17.5" fontSize="11" fontWeight="600" fill="var(--foreground)">
          42 акта
        </text>
      </g>
      <g transform="translate(20 262)" filter="url(#li-soft)">
        <rect width="96" height="26" rx="13" fill="var(--card)" />
        <circle cx="16" cy="13" r="5" fill="var(--info)" />
        <text x="28" y="17.5" fontSize="11" fontWeight="600" fill="var(--foreground)">
          95 позиций
        </text>
      </g>

      {/* Декор */}
      <circle cx="252" cy="70" r="5" fill="var(--chart-4)" opacity="0.8" />
      <circle cx="58" cy="78" r="3.5" fill="var(--chart-3)" opacity="0.6" />
      <circle cx="268" cy="290" r="4" fill="var(--primary)" opacity="0.5" />
    </svg>
  );
}
