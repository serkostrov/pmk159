import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useApplyQuality, useImportQuality } from '@/entities/quality';
import { errorMessage } from '@/shared/api/http';
import { plural } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { FileText, Plus } from '@/shared/ui/icons';
import { SimpleSelect } from '@/shared/ui/simple-select';

type Props = {
  importId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Применение документов качества к материалам актов; несколько кандидатов — выбор вручную. */
export function QualityApplyDialog({ importId, open, onOpenChange }: Props) {
  const report = useImportQuality(importId);
  const apply = useApplyQuality(importId);
  const [selected, setSelected] = useState<Record<string, string | null>>({});

  const materials = useMemo(() => report.data?.materials ?? [], [report.data]);

  useEffect(() => {
    if (!open || !report.data) return;
    const next: Record<string, string | null> = {};
    for (const material of report.data.materials) {
      next[material.name] = material.candidates.length === 1 ? material.candidates[0].id : null;
    }
    setSelected(next);
  }, [open, report.data]);

  const items = materials
    .filter((material) => selected[material.name])
    .map((material) => ({
      name: material.name,
      documentId: selected[material.name] as string,
    }));

  const submit = () => {
    if (!items.length) return;
    apply.mutate(
      { items },
      {
        onSuccess: (result) => {
          toast.success(
            `Обновлено актов: ${result.updatedActs}, материалов: ${result.materialsUpdated}. Пропущено выгруженных: ${result.skippedExported}`,
          );
          onOpenChange(false);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-4xl flex-col">
        <DialogHeader>
          <DialogTitle>Документы качества в п.3</DialogTitle>
          <DialogDescription>
            Подбор по ключевым словам. Если кандидатов несколько, выберите нужный — первый
            автоматически не подставляется. Выгруженные акты не меняются.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {report.isPending && <p className="text-sm text-muted-foreground">Загружаю материалы…</p>}
          {materials.map((material) => {
            const value = selected[material.name] ?? null;
            return (
              <div key={material.name} className="rounded-lg border p-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{material.name}</div>
                    <div className="text-xs text-muted-foreground">
                      в {material.actsCount} {plural(material.actsCount, 'акте', 'актах', 'актах')}
                      {material.exportedCount > 0 &&
                        `, выгружено ${material.exportedCount} — пропустятся`}
                    </div>
                  </div>
                  {material.candidates.length === 0 ? (
                    <Button variant="outline" size="sm" asChild>
                      <Link
                        to={`/quality?new=${encodeURIComponent(material.name)}`}
                        onClick={() => onOpenChange(false)}
                      >
                        <Plus />В базу
                      </Link>
                    </Button>
                  ) : (
                    <div className="w-full max-w-md">
                      <SimpleSelect
                        value={value}
                        onChange={(documentId) =>
                          setSelected((prev) => ({ ...prev, [material.name]: documentId }))
                        }
                        options={material.candidates.map((document) => ({
                          value: document.id,
                          label: document.name,
                        }))}
                        noneLabel="Не применять"
                        placeholder={
                          material.candidates.length > 1 ? 'Выберите документ' : 'Выберите'
                        }
                        aria-label={`Документ для ${material.name}`}
                      />
                      {material.candidates.length > 1 && (
                        <div className="mt-1 text-[11px] text-warning">
                          Найдено несколько документов — выберите вручную
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {!report.isPending && materials.length === 0 && (
            <p className="text-sm text-muted-foreground">В актах этого импорта нет материалов.</p>
          )}
        </div>

        <DialogFooter className="items-center">
          <div className="mr-auto flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary">Выбрано: {items.length}</Badge>
            {report.data && report.data.missing > 0 && (
              <span>Без документа: {report.data.missing}</span>
            )}
            <Button variant="link" className="h-auto p-0" asChild>
              <Link to="/quality" onClick={() => onOpenChange(false)}>
                <FileText />
                Справочник документов
              </Link>
            </Button>
          </div>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button onClick={submit} disabled={!items.length || apply.isPending}>
            {apply.isPending ? 'Применяю…' : 'Применить к актам'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
