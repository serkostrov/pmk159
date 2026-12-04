import type { ActDto } from '@contracts';
import { renderAsync } from 'docx-preview';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { usePreviewAct } from '@/entities/act';
import { errorMessage } from '@/shared/api/http';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { PageLoader } from '@/shared/ui/page-loader';

type Props = {
  importId: string;
  act: ActDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Предпросмотр акта: тот же docx, что уйдёт в Word, но без отметки «выгружен». */
export function ActPreviewDialog({ importId, act, open, onOpenChange }: Props) {
  const preview = usePreviewAct(importId);
  const container = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: перерисовываем только при открытии/смене акта
  useEffect(() => {
    if (!open || !act) return;
    let cancelled = false;
    preview
      .mutateAsync(act.id)
      .then(async (blob) => {
        if (cancelled || !container.current) return;
        container.current.innerHTML = '';
        await renderAsync(blob, container.current, undefined, {
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
        });
      })
      .catch((error) => toast.error(errorMessage(error)));
    return () => {
      cancelled = true;
    };
  }, [open, act?.id]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[88vh] max-w-5xl flex-col">
        <DialogHeader>
          <DialogTitle>Предпросмотр — акт №{act?.number ?? ''}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto rounded-md border bg-muted/20 p-2">
          {preview.isPending && <PageLoader />}
          <div ref={container} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
