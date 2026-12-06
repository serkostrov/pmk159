import type { ActUpdate } from '@contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ActStatusBadge, useActMarks, useActPreview, useActs, useExportAct } from '@/entities/act';
import { useImport } from '@/entities/import';
import { ActEditor } from '@/features/act-editor';
import { DocxPreview, type DocxPreviewHandle } from '@/features/act-export';
import { ObjectBindingBanner } from '@/features/object-binding';
import { errorMessage, saveFile } from '@/shared/api/http';
import { formatDateTime } from '@/shared/lib/format';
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
} from '@/shared/ui/alert-dialog';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  LinkIcon,
  Lock,
  Mail,
  Printer,
  Share,
} from '@/shared/ui/icons';
import { MessageScreen } from '@/shared/ui/message-screen';
import { PageLoader } from '@/shared/ui/page-loader';
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs';

/** Значение, которое меняется не чаще раза в `ms`: документ не пересобирается на каждую букву. */
function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

const canShareFiles = () =>
  typeof navigator !== 'undefined' &&
  typeof navigator.canShare === 'function' &&
  navigator.canShare({ files: [new File([''], 'a.docx')] });

/**
 * Страница акта: слева — документ так, как он уйдёт в Word, справа — поля. Документ
 * пересобирается по мере правки, ещё до «Сохранить». Сверху — действия с документом.
 */
export function ActPage() {
  const { importId = '', actId = '' } = useParams();
  const navigate = useNavigate();
  const acts = useActs(importId);
  const detail = useImport(importId);
  const exportAct = useExportAct(importId);
  const marks = useActMarks(importId);
  const previewRef = useRef<DocxPreviewHandle>(null);

  const [draft, setDraft] = useState<ActUpdate | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [pane, setPane] = useState<'document' | 'fields'>('document');
  const [exportOpen, setExportOpen] = useState(false);
  const debouncedDraft = useDebounced(draft, 400);
  const preview = useActPreview(importId, actId, debouncedDraft);
  const onDraftChange = useCallback((next: ActUpdate, changed: boolean) => {
    setDraft(next);
    setUnsaved(changed);
  }, []);

  const rows = acts.data ?? [];
  const index = rows.findIndex((row) => row.id === actId);
  const act = index >= 0 ? rows[index] : null;
  const prev = index > 0 ? rows[index - 1] : null;
  const next = index >= 0 && index < rows.length - 1 ? rows[index + 1] : null;
  const back = `/imports/${importId}?tab=acts`;

  // Другой акт — черновик прежнего не должен попасть в его предпросмотр
  // biome-ignore lint/correctness/useExhaustiveDependencies: сбрасываем только при смене акта
  useEffect(() => {
    setDraft(null);
    setUnsaved(false);
  }, [actId]);

  useEffect(() => {
    if (act) document.title = `Акт №${act.number} — АИД`;
    return () => {
      document.title = 'АИД';
    };
  }, [act]);

  if (acts.isPending) return <PageLoader />;
  if (acts.isError || !act) {
    return (
      <MessageScreen
        title="Акт не найден"
        text="Возможно, его удалили или акты пересобрали. Вернитесь к реестру актов."
        actions={
          <Button asChild>
            <Link to={back}>К реестру актов</Link>
          </Button>
        }
      />
    );
  }

  const title = `АОСР №${act.number}`;
  const file = preview.data;
  // Поля уже поменялись, а документ ещё не пересобран
  const stale = !!draft && JSON.stringify(draft) !== JSON.stringify(debouncedDraft);

  const downloadDraft = () => {
    if (file) saveFile(file);
  };

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({
        title,
        files: [new File([file.blob], file.name, { type: file.blob.type })],
      });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') toast.error('Не удалось отправить файл');
    }
  };

  // Почтовая программа открывается с темой и ссылкой; файл скачивается рядом — приложить
  const mail = () => {
    if (!file) return;
    saveFile(file);
    const subject = encodeURIComponent(
      `${title} — ${act.objectName ?? 'исполнительная документация'}`,
    );
    const body = encodeURIComponent(`${title}: ${act.works}\n\nСсылка в АИД: ${location.href}`);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
    toast.info(`Файл «${file.name}» скачан — приложите его к письму`);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast.success('Ссылка на акт скопирована');
    } catch {
      toast.error('Не удалось скопировать ссылку');
    }
  };

  const doExport = () => {
    exportAct.mutate(act.id, {
      onSuccess: () => toast.success(`Акт №${act.number} выгружен в Word`),
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  return (
    <div className="flex min-h-0 flex-col gap-4 lg:h-full">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-3">
        <Button variant="outline" size="icon" asChild>
          <Link to={back} aria-label="К реестру актов" title="К реестру актов">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">Акт №{act.number}</h1>
            <ActStatusBadge status={act.status} />
            {act.exportedAt && (
              <Badge variant="info" title={formatDateTime(act.exportedAt)}>
                Выгружен
              </Badge>
            )}
            {act.printedAt && (
              <Badge variant="success" title={formatDateTime(act.printedAt)}>
                Напечатан
              </Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            {[act.objectName, detail.data?.fileName, act.section].filter(Boolean).join(' · ')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-card shadow-raised">
            <Button
              variant="ghost"
              size="icon"
              disabled={!prev}
              aria-label="Предыдущий акт"
              title={prev ? `Акт №${prev.number}` : undefined}
              onClick={() => prev && navigate(`/imports/${importId}/acts/${prev.id}`)}
            >
              <ChevronLeft />
            </Button>
            <span className="px-1 text-sm text-muted-foreground tabular-nums">
              {index + 1} из {rows.length}
            </span>
            <Button
              variant="ghost"
              size="icon"
              disabled={!next}
              aria-label="Следующий акт"
              title={next ? `Акт №${next.number}` : undefined}
              onClick={() => next && navigate(`/imports/${importId}/acts/${next.id}`)}
            >
              <ChevronRight />
            </Button>
          </div>
          <Button
            variant="outline"
            onClick={async () => {
              await previewRef.current?.print(title);
              // Отменённую печать браузер не отличает от выполненной — отметку можно снять в реестре
              marks.mutate({ actIds: [act.id], printed: true });
            }}
            disabled={!file}
          >
            <Printer />
            Печать
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={!file}>
                <Share />
                Отправить
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              {canShareFiles() && (
                <DropdownMenuItem onSelect={share}>
                  <Share />
                  Отправить файл…
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={mail}>
                <Mail />
                По почте
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={copyLink}>
                <LinkIcon />
                Скопировать ссылку
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {/* Черновик и выгрузка рядом: один и тот же Word, разница — блокируется ли акт */}
          <div className="flex items-center gap-2">
            {/* Выгруженный акт уже не правится — черновик совпал бы с итоговым */}
            {!act.exportedAt && (
              <Button
                variant="outline"
                onClick={downloadDraft}
                disabled={!file}
                title="Word с текущими полями, даже несохранёнными. Акт не блокируется"
              >
                <Download />
                Скачать черновик
              </Button>
            )}
            <Button
              onClick={() => (act.exportedAt ? doExport() : setExportOpen(true))}
              disabled={exportAct.isPending || unsaved}
              title={
                unsaved
                  ? 'Сначала сохраните правки: в Word уходит сохранённый акт'
                  : act.exportedAt
                    ? 'Скачать выгруженный акт ещё раз'
                    : 'Итоговый документ: после выгрузки акт блокируется — править, удалять и объединять нельзя'
              }
            >
              {act.exportedAt ? <FileText /> : <Lock />}
              {exportAct.isPending
                ? 'Собираем…'
                : act.exportedAt
                  ? 'Скачать Word'
                  : 'Выгрузить в Word'}
            </Button>
          </div>
        </div>
      </div>

      {detail.data && <ObjectBindingBanner detail={detail.data} />}

      {/* Узкий экран: документ и поля по очереди; с lg — рядом */}
      <Tabs
        value={pane}
        onValueChange={(value) => setPane(value as typeof pane)}
        className="lg:hidden"
      >
        <TabsList>
          <TabsTrigger value="document">Документ</TabsTrigger>
          <TabsTrigger value="fields">Поля акта</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
        <div
          className={cn(
            'h-[75dvh] min-h-0 overflow-hidden rounded-2xl shadow-card lg:h-auto',
            pane !== 'document' && 'max-lg:hidden',
          )}
        >
          <DocxPreview
            ref={previewRef}
            blob={file?.blob}
            loading={preview.isFetching || stale}
            error={preview.isError ? errorMessage(preview.error) : null}
            className="h-full"
          />
        </div>
        <div className={cn('min-h-0', pane !== 'fields' && 'max-lg:hidden')}>
          <ActEditor
            importId={importId}
            act={act}
            variant="page"
            onDraftChange={onDraftChange}
            onDeleted={() => navigate(back, { replace: true })}
          />
        </div>
      </div>

      <AlertDialog open={exportOpen} onOpenChange={setExportOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Выгрузить акт №{act.number} в Word?</AlertDialogTitle>
            <AlertDialogDescription>
              Скачается итоговый документ, а акт отметится выгруженным: правки, удаление и
              объединение заблокируются. Для проверки без блокировки — «Скачать черновик».
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={doExport}>Выгрузить</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
