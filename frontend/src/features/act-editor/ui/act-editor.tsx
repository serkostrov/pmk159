import type { ActDto, ActMaterialDto, ActUpdate } from '@contracts';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ActStatusBadge, useDeleteAct, useUpdateAct } from '@/entities/act';
import { useReferenceSuggestions } from '@/entities/reference';
import { ActPreviewDialog } from '@/features/act-export';
import { errorMessage } from '@/shared/api/http';
import { formatDateTime } from '@/shared/lib/format';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Checkbox } from '@/shared/ui/checkbox';
import { FileText, Trash2, TriangleAlertIcon, X } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { Textarea } from '@/shared/ui/textarea';

type Props = {
  importId: string;
  act: ActDto | null;
  onClose: () => void;
  onDeleted?: () => void;
};

/**
 * Боковая панель акта (frontend/AGENTS.md: подробная карточка — панель на странице,
 * не окно). Каждое поле правится и сохраняется до нового импорта или «Пересобрать».
 */
export function ActEditor({ importId, act, onClose, onDeleted }: Props) {
  const update = useUpdateAct();
  const remove = useDeleteAct();
  const [form, setForm] = useState<ActUpdate>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [referenceId, setReferenceId] = useState<string | null>(null);
  const referenceData = useReferenceSuggestions(importId);
  const suggestion = referenceData.data?.suggestions.find((item) => item.actId === act?.id);
  const reference =
    suggestion?.candidates.find((candidate) => candidate.id === referenceId) ??
    suggestion?.candidates[0];

  // Форма заново заполняется при смене акта и при его изменении на сервере (объединение,
  // перенумерация, даты): иначе «Сохранить» затёр бы новые данные старыми из формы.
  // biome-ignore lint/correctness/useExhaustiveDependencies: зависим только от версии акта
  useEffect(() => {
    if (!act) return;
    setForm({
      number: act.number,
      numberLocked: act.numberLocked,
      works: act.works,
      materials: act.materials,
      scheme: act.scheme,
      standards: act.standards,
      subsequent: act.subsequent,
      status: act.status,
      startDate: act.startDate,
      endDate: act.endDate,
    });
  }, [act?.id, act?.updatedAt]);

  if (!act) return null;

  const text = (key: 'works' | 'scheme' | 'standards' | 'subsequent') =>
    (form[key] as string | null | undefined) ?? '';

  const setText = (key: 'works' | 'scheme' | 'standards' | 'subsequent', value: string) =>
    setForm((f) => ({ ...f, [key]: value === '' && key !== 'works' ? null : value }));

  const materials = (form.materials as ActMaterialDto[] | undefined) ?? act.materials;

  // В поле — тот текст, что уйдёт в п.3: если применён документ качества, это qualityText,
  // и правка идёт в него; иначе правка наименования терялась бы при выгрузке
  const setMaterial = (positionId: string, text: string) =>
    setForm((f) => ({
      ...f,
      materials: materials.map((m) =>
        m.positionId !== positionId
          ? m
          : m.qualityText !== undefined
            ? { ...m, qualityText: text }
            : { ...m, name: text },
      ),
    }));

  const dropMaterial = (positionId: string) =>
    setForm((f) => ({ ...f, materials: materials.filter((m) => m.positionId !== positionId) }));

  const save = () => {
    update.mutate(
      { id: act.id, patch: form },
      {
        onSuccess: () => toast.success(`Акт №${form.number ?? act.number} сохранён`),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const deleteAct = () => {
    remove.mutate(act.id, {
      onSuccess: () => {
        toast.success(`Акт №${act.number} удалён`);
        onDeleted?.();
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  return (
    <Card className="flex max-h-[calc(100dvh-2rem)] flex-col lg:sticky lg:top-0">
      <CardHeader className="flex-row items-start justify-between gap-2 border-b pb-3">
        <div className="min-w-0">
          <CardTitle className="text-base">Акт №{act.number}</CardTitle>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <ActStatusBadge status={act.status} />
            {act.exportedAt && <Badge variant="secondary">Выгружен</Badge>}
            <span>
              {[act.section, act.subsection].filter(Boolean).join(' · ') || 'без раздела'}
            </span>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setPreviewOpen(true)}
          title="Предпросмотр Word"
        >
          <FileText />
          Предпросмотр
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Закрыть панель">
          <X />
        </Button>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 space-y-3 overflow-y-auto pt-3">
        {act.exportedAt && (
          <div className="rounded-lg border border-sky-500/40 bg-sky-50/50 p-2.5 text-xs dark:bg-sky-950/10">
            Акт выгружен {formatDateTime(act.exportedAt)}. Правки, удаление и объединение
            заблокированы.
          </div>
        )}
        {act.representativeWarnings.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-50/50 p-2.5 text-xs dark:bg-amber-950/10">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
              <TriangleAlertIcon className="size-4" />
              Документы представителей
            </div>
            <ul className="list-inside list-disc space-y-1">
              {act.representativeWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}
        {suggestion && reference && !act.exportedAt && (
          <div className="rounded-lg border border-sky-500/40 bg-sky-50/50 p-2.5 text-xs dark:bg-sky-950/10">
            <div className="mb-1 font-medium text-sky-700 dark:text-sky-400">
              Трансмет: эталонное название для п.1
            </div>
            {suggestion.candidates.length > 1 && (
              <div className="mb-2">
                <SimpleSelect
                  value={reference.id}
                  onChange={setReferenceId}
                  options={suggestion.candidates.map((candidate) => ({
                    value: candidate.id,
                    label: candidate.name,
                  }))}
                  aria-label="Эталонное название"
                />
              </div>
            )}
            <div className="mb-2">{reference.name}</div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setForm((prev) => ({ ...prev, works: reference.suggestedWorks }))}
              >
                Подставить в п.1
              </Button>
              <span className="text-muted-foreground">Проверьте и сохраните акт</span>
            </div>
          </div>
        )}
        <div className="grid grid-cols-[110px_1fr] gap-2">
          <div className="space-y-1">
            <Label htmlFor="act-number">Номер</Label>
            <Input
              id="act-number"
              value={form.number ?? ''}
              maxLength={20}
              onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Статус</Label>
            <SimpleSelect
              value={form.status ?? act.status}
              onChange={(v) =>
                setForm((f) => ({ ...f, status: (v as ActUpdate['status']) ?? act.status }))
              }
              options={[
                { value: 'ready', label: 'Готов' },
                { value: 'no_quality_doc', label: 'Нет документа качества' },
                { value: 'needs_scheme', label: 'Нужна исполнительная схема' },
              ]}
              aria-label="Статус акта"
            />
          </div>
        </div>

        <label
          htmlFor="act-number-locked"
          className="flex items-center gap-2 text-xs text-muted-foreground"
        >
          <Checkbox
            id="act-number-locked"
            checked={Boolean(form.numberLocked)}
            onCheckedChange={(checked) =>
              setForm((f) => ({ ...f, numberLocked: checked === true }))
            }
          />
          Номер зафиксирован — перенумерация его не трогает
        </label>

        <div className="space-y-1">
          <Label htmlFor="act-works">п.1 — работы и объём</Label>
          <Textarea
            id="act-works"
            value={text('works')}
            onChange={(e) => setText('works', e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="act-start">Начало работ</Label>
            <Input
              id="act-start"
              type="date"
              value={form.startDate ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value || null }))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="act-end">Окончание работ</Label>
            <Input
              id="act-end"
              type="date"
              value={form.endDate ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value || null }))}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>п.3 — материалы</Label>
          {materials.length === 0 ? (
            <p className="text-xs text-muted-foreground">Материалов нет — «не применялись».</p>
          ) : (
            <ul className="space-y-1.5">
              {materials.map((m) => (
                <li key={m.positionId} className="flex items-start gap-1">
                  <Textarea
                    value={m.qualityText ?? m.name}
                    onChange={(e) => setMaterial(m.positionId, e.target.value)}
                    className="min-h-0 text-xs"
                    aria-label="Материал"
                  />
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    title="Убрать материал из акта"
                    onClick={() => dropMaterial(m.positionId)}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-muted-foreground">
            Перепривязка к другому акту — на карточке материала под списком актов.
          </p>
        </div>

        <div className="space-y-1">
          <Label htmlFor="act-scheme">п.4 — исполнительная схема</Label>
          <Input
            id="act-scheme"
            value={text('scheme')}
            placeholder="Пусто — схема не требуется"
            onChange={(e) => setText('scheme', e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="act-standards">п.6 — СП и СНиП</Label>
          <Textarea
            id="act-standards"
            value={text('standards')}
            className="min-h-16"
            onChange={(e) => setText('standards', e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="act-subsequent">п.7 — последующие работы</Label>
          <Input
            id="act-subsequent"
            value={text('subsequent')}
            placeholder="Пусто — работы не связаны"
            onChange={(e) => setText('subsequent', e.target.value)}
          />
        </div>
      </CardContent>
      <div className="flex items-center gap-2 border-t p-3">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="destructive"
              size="sm"
              disabled={remove.isPending || Boolean(act.exportedAt)}
            >
              <Trash2 />
              Удалить
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Удалить акт №{act.number}?</AlertDialogTitle>
              <AlertDialogDescription>
                Незафиксированные номера после удаления сомкнутся. Действие необратимо.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction variant="danger" onClick={deleteAct}>
                Удалить
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Button
          className="ml-auto"
          onClick={save}
          disabled={update.isPending || Boolean(act.exportedAt)}
        >
          {act.exportedAt ? 'Выгружен' : update.isPending ? 'Сохраняем…' : 'Сохранить'}
        </Button>
      </div>
      <ActPreviewDialog
        importId={importId}
        act={act}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />
    </Card>
  );
}
