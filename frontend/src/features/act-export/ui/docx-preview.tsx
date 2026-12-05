import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Loader2, ZoomIn, ZoomOut } from '@/shared/ui/icons';
import { printPages, renderPaged } from '../lib/paginate';

export type DocxPreviewHandle = {
  /** Печать документа как на экране: те же страницы A4, без серого фона и теней */
  print: (title: string) => Promise<void>;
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

/**
 * Предпросмотр docx в браузере (docx-preview, без внешних сервисов). Страницы раскладываем
 * сами (`renderPaged`): листы A4 с полями документа, как в Word и Pages. По умолчанию масштаб «по ширине» области; новый вариант документа подменяет прежний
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
    setRendering(true);
    renderPaged(blob)
      .then((nodes) => {
        if (cancelled || !host.current) return;
        host.current.replaceChildren(...nodes);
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
      if (!host.current?.innerHTML) return Promise.resolve();
      return printPages(host.current.innerHTML, title);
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
