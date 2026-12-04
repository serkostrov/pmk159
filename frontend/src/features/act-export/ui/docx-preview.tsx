import { renderAsync } from 'docx-preview';
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Loader2, ZoomIn, ZoomOut } from '@/shared/ui/icons';

export type DocxPreviewHandle = {
  /** Печать документа как есть: страницы A4 без серого фона и теней */
  print: (title: string) => void;
};

type Props = {
  blob: Blob | undefined;
  /** Собирается новый вариант: прежний остаётся на экране, сверху — индикатор */
  loading?: boolean;
  error?: string | null;
  className?: string;
  ref?: Ref<DocxPreviewHandle>;
};

const ZOOMS = [0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5];

/** Стили печати: страница docx-preview уже размечена в см, поля листа — нулевые. */
const PRINT_CSS = `
@page { size: A4; margin: 0; }
html, body { margin: 0; background: #fff; }
.docx-wrapper { background: none !important; padding: 0 !important; display: block !important; }
.docx-wrapper > section.docx { box-shadow: none !important; margin: 0 !important; break-after: page; }
`;

/**
 * Предпросмотр docx в браузере (docx-preview, без внешних сервисов). Страницы — как в Word,
 * по умолчанию масштаб «по ширине» области; новый вариант документа подменяет прежний
 * целиком, без мигания пустотой.
 */
export function DocxPreview({ blob, loading, error, className, ref }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [fit, setFit] = useState(1);
  const [pageWidth, setPageWidth] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    if (!blob || !host.current) return;
    let cancelled = false;
    const next = document.createElement('div');
    setRendering(true);
    renderAsync(blob, next, next, {
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      breakPages: true,
      experimental: true,
    })
      .then(() => {
        if (cancelled || !host.current) return;
        host.current.replaceChildren(...next.childNodes);
        setRenderError(null);
        const page = host.current.querySelector<HTMLElement>('section.docx');
        setPageWidth(page?.offsetWidth ?? 0);
      })
      .catch(() => !cancelled && setRenderError('Не удалось показать документ'))
      .finally(() => !cancelled && setRendering(false));
    return () => {
      cancelled = true;
    };
  }, [blob]);

  // «По ширине»: страница целиком влезает в область, но не крупнее 100 %
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el || !pageWidth) return;
    const update = () => setFit(Math.min(1.25, Math.max(0.3, (el.clientWidth - 32) / pageWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageWidth]);

  useImperativeHandle(ref, () => ({
    print: (title) => {
      if (!host.current?.innerHTML) return;
      const frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
      const safeTitle = title.replace(/</g, '&lt;');
      frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>${PRINT_CSS}</style></head><body>${host.current.innerHTML}</body></html>`;
      frame.onload = () => {
        const win = frame.contentWindow;
        if (!win) return;
        win.addEventListener('afterprint', () => frame.remove());
        win.focus();
        win.print();
        // Safari не всегда шлёт afterprint
        setTimeout(() => frame.remove(), 60_000);
      };
      document.body.append(frame);
    },
  }));

  const scale = zoom === 'fit' ? fit : zoom;
  const step = (dir: 1 | -1) => {
    const index = ZOOMS.findIndex((z) => z >= scale - 0.001);
    const from = index === -1 ? ZOOMS.length - 1 : index;
    const next = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, from + dir))] ?? 1;
    setZoom(next);
  };
  const busy = loading || rendering;
  const shownError = error ?? renderError;
  const empty = !blob && !shownError;

  return (
    <div className={cn('relative flex min-h-0 flex-col overflow-hidden', className)}>
      <div
        ref={viewport}
        className="min-h-0 flex-1 overflow-auto overscroll-contain bg-muted [&_.docx-wrapper]:bg-transparent! [&_.docx-wrapper]:p-4! [&_.docx-wrapper>section.docx]:mb-4! [&_.docx-wrapper>section.docx]:rounded-sm [&_.docx-wrapper>section.docx]:shadow-raised!"
      >
        <div
          ref={host}
          style={{ zoom: scale }}
          // isolate: у docx-preview страницы с z-index — не даём им лечь поверх панели масштаба
          className={cn('isolate w-max min-w-full transition-opacity', busy && 'opacity-60')}
        />
        {empty && (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            Собираем документ…
          </div>
        )}
        {shownError && (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-destructive">
            {shownError}
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute right-3 bottom-3 left-3 z-10 flex items-end justify-between gap-2">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-medium shadow-raised transition-opacity',
            busy ? 'opacity-100' : 'opacity-0',
          )}
          aria-live="polite"
        >
          <Loader2 className="size-3.5 animate-spin" />
          {busy ? 'Обновляем документ…' : ''}
        </span>
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl bg-card p-1 shadow-raised">
          <Button variant="ghost" size="icon-sm" aria-label="Уменьшить" onClick={() => step(-1)}>
            <ZoomOut />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="min-w-16 px-2 tabular-nums"
            title="По ширине"
            aria-pressed={zoom === 'fit'}
            onClick={() => setZoom('fit')}
          >
            {Math.round(scale * 100)}%
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Увеличить" onClick={() => step(1)}>
            <ZoomIn />
          </Button>
        </div>
      </div>
    </div>
  );
}
