import { ACT_STATUS_LABELS, ACT_STATUSES, type ActsOverview, type DateMode } from '@contracts';
import { materialsText } from '@core';
import { useDeferredValue, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ActStatusBadge,
  useActs,
  useActsOverview,
  useAssignDates,
  useCreateAct,
  useLinkMaterial,
  useMergeActs,
  useRecreateActs,
  useRenumberActs,
} from '@/entities/act';
import { ActEditor } from '@/features/act-editor';
import { ExportDialog, TemplateDialog } from '@/features/act-export';
import { QualityApplyDialog } from '@/features/quality-apply';
import { apiUrl, download, errorMessage } from '@/shared/api/http';
import { formatDate } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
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
import { Card, CardContent } from '@/shared/ui/card';
import { Checkbox } from '@/shared/ui/checkbox';
import { DataList } from '@/shared/ui/data-list';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import {
  CalendarDays,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  ListNumbers,
  Lock,
  Pencil,
  Plus,
  RotateCw,
  Search,
  TriangleAlertIcon,
} from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { NumberInput } from '@/shared/ui/number-input';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { ListSkeleton } from '@/shared/ui/skeletons';

type Props = {
  importId: string;
  /** Период КС-2 в ISO; даты актов не выходят за него */
  periodFrom: string | null;
  periodTo: string | null;
};

/** Реестр актов: фильтры, выбор, объединение, номера, даты и боковая панель акта. */
export function ActsList({ importId, periodFrom, periodTo }: Props) {
  const acts = useActs(importId);
  const overview = useActsOverview(importId);
  const link = useLinkMaterial(importId);
  const recreate = useRecreateActs(importId);
  const create = useCreateAct(importId);
  const merge = useMergeActs(importId);
  const renumber = useRenumberActs(importId);
  const assignDates = useAssignDates(importId);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [section, setSection] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [moving, setMoving] = useState<{ positionId: string } | null>(null);
  const [datesOpen, setDatesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [mergeDownloading, setMergeDownloading] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [dateForm, setDateForm] = useState<{
    startDate: string;
    mode: DateMode;
    perDay: number;
  }>({ startDate: '', mode: 'mon-fri', perDay: 1 });

  const rows = acts.data ?? [];
  const stats: ActsOverview | undefined = overview.data;
  const selected = rows.find((act) => act.id === selectedId) ?? null;

  const sections = useMemo(
    () => [...new Set(rows.map((act) => act.section).filter((s): s is string => !!s))],
    [rows],
  );
  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return rows.filter((act) => {
      if (section && act.section !== section) return false;
      if (status && act.status !== status) return false;
      if (!q) return true;
      return [act.number, act.works, act.section, act.subsection]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [rows, section, status, deferredQuery]);

  const allChecked = filtered.length > 0 && filtered.every((act) => checked.has(act.id));

  const toggleOne = (id: string, value: boolean) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleAll = (value: boolean) => {
    setChecked(value ? new Set(filtered.map((act) => act.id)) : new Set());
  };

  if (acts.isPending) return <ListSkeleton rows={6} />;
  if (acts.isError) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-muted-foreground">
          Не удалось собрать акты по этому импорту.
        </CardContent>
      </Card>
    );
  }

  const moveMaterial = (positionId: string, actId: string | null) => {
    link.mutate(
      { positionId, actId },
      {
        onSuccess: () => {
          setMoving(null);
          toast.success(actId ? 'Материал перепривязан' : 'Материал снят с акта');
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const addAct = () => {
    create.mutate(
      { works: 'Новый акт' },
      {
        onSuccess: (act) => {
          setSelectedId(act.id);
          toast.success(`Акт №${act.number} добавлен`);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const mergeSelected = () => {
    const ids = [...checked];
    const target = ids[0];
    merge.mutate(
      { actIds: ids },
      {
        onSuccess: (next) => {
          setChecked(new Set());
          setSelectedId(
            target && next.some((a) => a.id === target) ? target : (next[0]?.id ?? null),
          );
          toast.success('Акты объединены');
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const saveMergeExcel = async () => {
    setMergeDownloading(true);
    try {
      await download(apiUrl(`/imports/${importId}/merge/export`));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setMergeDownloading(false);
    }
  };

  const doRenumber = () => {
    renumber.mutate(1, {
      onSuccess: () => toast.success('Незафиксированные номера перенумерованы'),
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  const submitDates = () => {
    assignDates.mutate(
      {
        mode: dateForm.mode,
        perDay: dateForm.perDay,
        startDate: dateForm.startDate || undefined,
      },
      {
        onSuccess: (result) => {
          setDatesOpen(false);
          if (result.unassigned > 0) {
            toast.warning(
              `Даты поставлены ${result.assigned} актам, ${result.unassigned} остались без даты: в периоде не хватило рабочих дней`,
            );
          } else {
            toast.success(`Даты расставлены: ${result.dates.length} рабочих дней`);
          }
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Номер, работа, раздел"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8"
            />
          </div>
          <SimpleSelect
            value={section}
            onChange={setSection}
            options={sections.map((s) => ({ value: s, label: s }))}
            noneLabel="Все разделы"
            placeholder="Все разделы"
            className="w-52"
            aria-label="Раздел"
          />
          <SimpleSelect
            value={status}
            onChange={setStatus}
            options={ACT_STATUSES.map((s) => ({ value: s, label: ACT_STATUS_LABELS[s] }))}
            noneLabel="Все статусы"
            placeholder="Все статусы"
            className="w-52"
            aria-label="Статус"
          />
        </div>
        <Button variant="outline" onClick={addAct} disabled={create.isPending}>
          <Plus />
          Акт
        </Button>
        <Button
          variant="outline"
          onClick={mergeSelected}
          disabled={checked.size < 2 || merge.isPending}
          title="Объединить выбранные акты"
        >
          <Copy />
          Объединить{checked.size > 0 ? ` (${checked.size})` : ''}
        </Button>
        <Button variant="outline" onClick={doRenumber} disabled={renumber.isPending}>
          <ListNumbers />
          Номера
        </Button>
        <Button
          variant="outline"
          onClick={() => setDatesOpen(true)}
          disabled={!periodFrom || !periodTo}
          title={!periodFrom ? 'В импорте нет периода КС-2' : undefined}
        >
          <CalendarDays />
          Даты
        </Button>
        <Button
          variant="outline"
          onClick={() => setExportOpen(true)}
          disabled={!rows.length}
          title="Выгрузить выбранные или все акты в Word"
        >
          <Download />
          Выгрузить
        </Button>
        <Button
          variant="outline"
          onClick={saveMergeExcel}
          disabled={mergeDownloading || !rows.length}
          title="Excel с листом «работы» для слияния Word"
        >
          <FileSpreadsheet />
          Excel для слияния
        </Button>
        <Button variant="outline" onClick={() => setTemplateOpen(true)}>
          <FileText />
          Шаблон
        </Button>
        <Button variant="outline" onClick={() => setQualityOpen(true)}>
          <FileText />
          Качества
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={recreate.isPending}>
              <RotateCw />
              Пересобрать
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Пересобрать акты по правилам?</AlertDialogTitle>
              <AlertDialogDescription>
                Будут потеряны ручные правки, зафиксированные номера, перепривязка материалов и все
                даты. Действие необратимо.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction
                variant="danger"
                onClick={() =>
                  recreate.mutate(undefined, {
                    onSuccess: () => {
                      setChecked(new Set());
                      setSelectedId(null);
                      toast.success('Акты пересобраны');
                    },
                    onError: (error) => toast.error(errorMessage(error)),
                  })
                }
              >
                Пересобрать
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          {filtered.length} из {stats?.total ?? rows.length} актов: готово {stats?.ready ?? 0}, со
          схемой {stats?.needsScheme ?? 0}
        </span>
        {stats && stats.unlinkedMaterials.length > 0 && (
          <Badge variant="destructive">
            {stats.unlinkedMaterials.length} материалов без работы
          </Badge>
        )}
        {checked.size >= 2 && <span>выбрано {checked.size}</span>}
      </div>

      <div className={cn('grid min-w-0 gap-4', selected && 'xl:grid-cols-[minmax(0,1fr)_420px]')}>
        <div className="min-w-0 space-y-3">
          <DataList
            rows={filtered}
            rowKey={(act) => act.id}
            onRowClick={(act) => setSelectedId(act.id)}
            pageSize={100}
            empty={
              <p className="text-sm text-muted-foreground">
                {rows.length ? 'Ничего не найдено по фильтрам.' : 'Актов нет — пересоберите их.'}
              </p>
            }
            columns={[
              {
                key: 'select',
                header: (
                  <Checkbox
                    checked={allChecked}
                    onCheckedChange={(value) => toggleAll(value === true)}
                    aria-label="Выбрать все"
                  />
                ),
                mobile: 'aside',
                className: 'w-8',
                cell: (act) => (
                  // Промах мимо флажка в его ячейке не должен открывать панель акта
                  // biome-ignore lint/a11y/noStaticElementInteractions: только гасит клик строки
                  // biome-ignore lint/a11y/useKeyWithClickEvents: клавиатура работает на самом флажке
                  <span className="-m-2 inline-flex p-2" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={checked.has(act.id)}
                      onCheckedChange={(value) => toggleOne(act.id, value === true)}
                      aria-label={`Выбрать акт ${act.number}`}
                    />
                  </span>
                ),
              },
              {
                key: 'number',
                header: '№',
                mobile: 'aside',
                className: 'w-16',
                cell: (act) => (
                  <span className="inline-flex items-center gap-1 font-medium">
                    {act.number}
                    {act.numberLocked && (
                      <Lock
                        className="size-3.5 text-muted-foreground"
                        aria-label="Номер зафиксирован"
                      />
                    )}
                    {act.exportedAt && (
                      <CheckCircle2
                        className="size-4 text-sky-600"
                        aria-label="Акт выгружен в Word"
                      />
                    )}
                    {act.representativeWarnings.length > 0 && (
                      <span
                        role="img"
                        title={act.representativeWarnings.join('\n')}
                        aria-label="Документ представителя не действует на дату акта"
                      >
                        <TriangleAlertIcon className="size-4 text-amber-600" />
                      </span>
                    )}
                  </span>
                ),
              },
              {
                key: 'works',
                header: 'п.1 — работы',
                mobile: 'title',
                cell: (act) => (
                  <div className="min-w-0">
                    <div className="whitespace-normal">{act.works}</div>
                    <div className="text-xs text-muted-foreground">
                      {[act.section, act.subsection].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                ),
              },
              {
                key: 'dates',
                header: 'Даты',
                mobile: 'meta',
                className: 'w-40',
                cell: (act) =>
                  act.startDate || act.endDate ? (
                    <span className="text-xs whitespace-nowrap">
                      {formatDate(act.startDate)}
                      {act.endDate && act.endDate !== act.startDate
                        ? ` — ${formatDate(act.endDate)}`
                        : ''}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  ),
              },
              {
                key: 'materials',
                header: 'п.3 — материалы',
                mobile: 'hidden',
                cell: (act) => (
                  <div className="max-w-md text-xs whitespace-normal text-muted-foreground">
                    {materialsText(act.materials)}
                  </div>
                ),
              },
              {
                key: 'subsequent',
                header: 'п.7',
                mobile: 'hidden',
                cell: (act) => (
                  <span className="text-xs whitespace-normal">{act.subsequent ?? '—'}</span>
                ),
              },
              {
                key: 'status',
                header: 'Статус',
                mobile: 'aside',
                cell: (act) => <ActStatusBadge status={act.status} />,
              },
              {
                key: 'edit',
                header: '',
                mobile: 'aside',
                cell: () => <Pencil className="size-4 text-muted-foreground" aria-hidden />,
              },
            ]}
          />

          {stats && stats.unlinkedMaterials.length > 0 && (
            <Card className="border-destructive/40">
              <CardContent className="space-y-2 text-sm">
                <div className="flex items-center gap-2 font-medium">
                  <TriangleAlertIcon className="size-4 text-destructive" />
                  Материалы без работы — в акты не попали
                </div>
                <p className="text-xs text-muted-foreground">
                  В файле материал стоит до первой работы или вне подраздела. Перепривяжите его к
                  нужному акту.
                </p>
                <ul className="space-y-1 text-xs">
                  {stats.unlinkedMaterials.map((m) => (
                    <li key={m.positionId} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate">{m.name}</span>
                      <span className="text-muted-foreground">{m.reason}</span>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => setMoving({ positionId: m.positionId })}
                      >
                        Привязать
                      </Button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        {selected && (
          <ActEditor
            importId={importId}
            act={selected}
            onClose={() => setSelectedId(null)}
            onDeleted={() => setSelectedId(null)}
          />
        )}
      </div>

      <ExportDialog
        importId={importId}
        open={exportOpen}
        onOpenChange={setExportOpen}
        selectedIds={[...checked]}
        allIds={rows.map((act) => act.id)}
      />

      <TemplateDialog open={templateOpen} onOpenChange={setTemplateOpen} />
      <QualityApplyDialog importId={importId} open={qualityOpen} onOpenChange={setQualityOpen} />

      {moving && (
        <AlertDialog open onOpenChange={(open) => !open && setMoving(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>К какому акту привязать материал?</AlertDialogTitle>
              <AlertDialogDescription>
                Материал встанет в п.3 выбранного акта; «без акта» — убрать из всех.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {rows.map((act) => (
                <Button
                  key={act.id}
                  variant="ghost"
                  className="h-auto w-full justify-start py-1.5 text-left text-xs whitespace-normal"
                  disabled={link.isPending}
                  onClick={() => moveMaterial(moving.positionId, act.id)}
                >
                  №{act.number} {act.works}
                </Button>
              ))}
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction
                variant="danger"
                onClick={() => moveMaterial(moving.positionId, null)}
              >
                Без акта
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      <Dialog open={datesOpen} onOpenChange={setDatesOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Расставить даты актов</DialogTitle>
            <DialogDescription>
              Даты идут по рабочим дням периода КС-2:{' '}
              {periodFrom && periodTo
                ? `${formatDate(periodFrom)} — ${formatDate(periodTo)}`
                : 'период не найден'}
              . Праздники РФ и Татарстана пропускаются; в образцах заказчика есть выходные, поэтому
              режим выбирается.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="dates-start">Начало (пусто — с даты договора объекта)</Label>
              <Input
                id="dates-start"
                type="date"
                min={periodFrom ?? undefined}
                max={periodTo ?? undefined}
                value={dateForm.startDate}
                onChange={(e) => setDateForm((f) => ({ ...f, startDate: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Без объекта или договора — с начала периода. Договор раньше периода — тоже с начала
                периода: даты не выходят за КС-2.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Режим</Label>
                <SimpleSelect
                  value={dateForm.mode}
                  onChange={(v) =>
                    setDateForm((f) => ({ ...f, mode: (v as DateMode) ?? 'mon-fri' }))
                  }
                  options={[
                    { value: 'mon-fri', label: 'Пн–Пт' },
                    { value: 'mon-sat', label: 'Пн–Сб' },
                    { value: 'all', label: 'Все дни' },
                  ]}
                  aria-label="Режим рабочих дней"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="dates-per-day">Актов в день</Label>
                <NumberInput
                  id="dates-per-day"
                  min={1}
                  max={20}
                  value={dateForm.perDay}
                  onChange={(e) =>
                    setDateForm((f) => ({ ...f, perDay: Number(e.target.value) || 1 }))
                  }
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Текущие даты всех актов будут перезаписаны. Зафиксированные номера не меняются.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDatesOpen(false)}>
              Отмена
            </Button>
            <Button onClick={submitDates} disabled={assignDates.isPending}>
              {assignDates.isPending ? 'Ставим…' : 'Расставить даты'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
