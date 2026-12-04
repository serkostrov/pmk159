import type { ActDto, ActMaterialDto, ActUpdate } from '@contracts';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useUpdateAct } from '@/entities/act';
import { errorMessage } from '@/shared/api/http';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { Textarea } from '@/shared/ui/textarea';

type Props = {
  act: ActDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Редактор акта: каждое поле правится вручную и сохраняется до нового импорта. */
export function ActEditor({ act, open, onOpenChange }: Props) {
  const update = useUpdateAct();
  const [form, setForm] = useState<ActUpdate>({});

  // biome-ignore lint/correctness/useExhaustiveDependencies: форма сбрасывается при открытии акта
  useEffect(() => {
    if (!act) return;
    setForm({
      number: act.number,
      works: act.works,
      materials: act.materials,
      scheme: act.scheme,
      standards: act.standards,
      subsequent: act.subsequent,
      status: act.status,
    });
  }, [act?.id, open]);

  if (!act) return null;

  const text = (key: 'works' | 'scheme' | 'standards' | 'subsequent') =>
    (form[key] as string | null | undefined) ?? '';

  const setText = (key: 'works' | 'scheme' | 'standards' | 'subsequent', value: string) =>
    setForm((f) => ({ ...f, [key]: value === '' && key !== 'works' ? null : value }));

  const materials = (form.materials as ActMaterialDto[] | undefined) ?? act.materials;

  const setMaterial = (positionId: string, name: string) =>
    setForm((f) => ({
      ...f,
      materials: materials.map((m) => (m.positionId === positionId ? { ...m, name } : m)),
    }));

  const dropMaterial = (positionId: string) =>
    setForm((f) => ({
      ...f,
      materials: materials.filter((m) => m.positionId !== positionId),
    }));

  const save = () => {
    update.mutate(
      { id: act.id, patch: form },
      {
        onSuccess: () => {
          onOpenChange(false);
          toast.success(`Акт №${form.number ?? act.number} сохранён`);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="max-h-[88dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Акт №{act.number}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[120px_1fr_180px]">
            <div className="space-y-1.5">
              <Label htmlFor="act-number">Номер</Label>
              <Input
                id="act-number"
                value={form.number ?? ''}
                maxLength={20}
                onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="act-section">Раздел / подраздел</Label>
              <Input
                id="act-section"
                readOnly
                value={[act.section, act.subsection].filter(Boolean).join(' · ') || '—'}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Статус</Label>
              <SimpleSelect
                value={form.status ?? act.status}
                onChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    status: (v as ActUpdate['status']) ?? act.status,
                  }))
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

          <div className="space-y-1.5">
            <Label htmlFor="act-works">п.1 — наименование работ и объём</Label>
            <Textarea
              id="act-works"
              value={text('works')}
              onChange={(e) => setText('works', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>п.3 — применённые материалы</Label>
            {materials.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Материалов нет — в акт пойдёт «не применялись».
              </p>
            ) : (
              <ul className="space-y-2">
                {materials.map((m) => (
                  <li key={m.positionId} className="flex items-start gap-2">
                    <Textarea
                      value={m.name}
                      onChange={(e) => setMaterial(m.positionId, e.target.value)}
                      className="min-h-0"
                      aria-label="Материал"
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Убрать материал из акта"
                      onClick={() => dropMaterial(m.positionId)}
                    >
                      ✕
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              Убрать материал можно и здесь, но перепривязка к другому акту — на карточке материала
              в списке позиций.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="act-scheme">п.4 — исполнительная схема</Label>
            <Input
              id="act-scheme"
              value={text('scheme')}
              placeholder="Схема не требуется — оставьте пустым"
              onChange={(e) => setText('scheme', e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="act-standards">п.6 — СП и СНиП</Label>
            <Textarea
              id="act-standards"
              value={text('standards')}
              onChange={(e) => setText('standards', e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="act-subsequent">п.7 — разрешается производство последующих работ</Label>
            <Input
              id="act-subsequent"
              value={text('subsequent')}
              placeholder="Пусто — работы не связаны"
              onChange={(e) => setText('subsequent', e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Заполняется только для связанных работ; список связей — в «Правилах актов».
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            {update.isPending ? 'Сохраняем…' : 'Сохранить'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
