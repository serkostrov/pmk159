import { useState } from 'react';
import { toast } from 'sonner';
import { useExportAct, useExportPackage } from '@/entities/act';
import { errorMessage } from '@/shared/api/http';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

type Props = {
  importId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: string[];
  allIds: string[];
};

/** Выгрузка: один акт — docx, несколько — zip с отдельными файлами и общим документом. */
export function ExportDialog({ importId, open, onOpenChange, selectedIds, allIds }: Props) {
  const single = useExportAct(importId);
  const pack = useExportPackage(importId);
  const [combined, setCombined] = useState(true);
  const ids = selectedIds.length ? selectedIds : allIds;
  const pending = single.isPending || pack.isPending;

  const submit = () => {
    if (!ids.length) return;
    if (ids.length === 1) {
      single.mutate(ids[0], {
        onSuccess: () => {
          toast.success('Акт выгружен в Word');
          onOpenChange(false);
        },
        onError: (error) => toast.error(errorMessage(error)),
      });
      return;
    }
    pack.mutate(
      { actIds: selectedIds.length ? selectedIds : undefined, combined },
      {
        onSuccess: () => {
          toast.success(`Выгружено актов: ${ids.length}`);
          onOpenChange(false);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Выгрузить в Word</DialogTitle>
          <DialogDescription>
            {selectedIds.length
              ? `Выбрано актов: ${selectedIds.length}`
              : `Будут выгружены все акты: ${allIds.length}`}
            . После выгрузки правки этих актов заблокируются.
          </DialogDescription>
        </DialogHeader>
        {ids.length > 1 && (
          <label htmlFor="export-combined" className="flex items-start gap-2 text-sm">
            <Checkbox
              id="export-combined"
              checked={combined}
              onCheckedChange={(value) => setCombined(value === true)}
              className="mt-0.5"
            />
            <span>
              Добавить общий документ
              <span className="block text-xs text-muted-foreground">
                Один .docx со всеми актами через разрыв страницы. Отдельные файлы всё равно будут в
                архиве.
              </span>
            </span>
          </label>
        )}
        <div className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
          {ids.length === 1
            ? 'Один акт скачается файлом .docx.'
            : 'Папка-архив .zip: отдельные акты и, если включено, общий документ.'}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button onClick={submit} disabled={!ids.length || pending}>
            {pending ? 'Собираю…' : 'Выгрузить'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
