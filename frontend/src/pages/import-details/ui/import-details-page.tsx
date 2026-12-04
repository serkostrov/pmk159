import type { ImportedPositionDto } from '@contracts';
import { parseDateRu } from '@core';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ImportKindBadge, useDeleteImport, useImport, useSetImportObject } from '@/entities/import';
import { useObjects } from '@/entities/object';
import { apiUrl, download, errorMessage } from '@/shared/api/http';
import { formatDate, formatDateTime, formatMoney, formatNumber, plural } from '@/shared/lib/format';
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
import { DataList } from '@/shared/ui/data-list';
import {
  ArrowLeft,
  CircleCheck,
  Download,
  FileWarning,
  Trash2,
  TriangleAlertIcon,
} from '@/shared/ui/icons';
import { MessageScreen } from '@/shared/ui/message-screen';
import { PageLoader } from '@/shared/ui/page-loader';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { ActsList } from './acts-list';
import { JournalTab } from './journal-tab';
import { RegistryTab } from './registry-tab';

const KIND_LABEL: Record<ImportedPositionDto['kind'], string> = {
  work: 'Работа',
  correction: 'Поправка',
  material: 'Материал',
};

export function ImportDetailsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const detail = useImport(id);
  const remove = useDeleteImport();
  const objects = useObjects();
  const setObject = useSetImportObject();

  if (!id) return <MessageScreen title="Импорт не найден" text="Откройте список импортов." />;
  if (detail.isPending) return <PageLoader />;
  if (detail.isError) {
    return (
      <MessageScreen
        title="Импорт не найден"
        text={errorMessage(detail.error)}
        actions={
          <Button asChild>
            <Link to="/">К импортам</Link>
          </Button>
        }
      />
    );
  }

  const data = detail.data;
  const checks = data.checks;

  const saveFile = async () => {
    try {
      await download(apiUrl(`/imports/${data.id}/file`));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const deleteImport = () => {
    remove.mutate(data.id, {
      onSuccess: () => {
        toast.success('Импорт удалён');
        navigate('/');
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="mr-auto min-w-0">
          <Button variant="ghost" size="sm" asChild className="-ml-2 mb-1">
            <Link to="/">
              <ArrowLeft />
              Импорты
            </Link>
          </Button>
          <h1 className="truncate text-2xl font-semibold" title={data.fileName}>
            {data.fileName}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <ImportKindBadge kind={data.kind} />
            <span>{formatDateTime(data.createdAt)}</span>
            <span>·</span>
            <span>лист «{data.sheetName}»</span>
            {data.profile && <span>· профиль «{data.profile.name}»</span>}
          </div>
        </div>
        <Button variant="outline" onClick={saveFile}>
          <Download />
          Скачать файл
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" disabled={remove.isPending}>
              <Trash2 />
              Удалить
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Удалить импорт?</AlertDialogTitle>
              <AlertDialogDescription>
                Файл и все разобранные позиции будут удалены. Действие необратимо.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction variant="danger" onClick={deleteImport}>
                Удалить
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 py-3">
          <div className="text-sm font-medium">Объект</div>
          <div className="w-full max-w-sm">
            <SimpleSelect
              value={data.objectId}
              onChange={(objectId) =>
                setObject.mutate(
                  { id: data.id, objectId },
                  {
                    onSuccess: () =>
                      toast.success(objectId ? 'Импорт привязан к объекту' : 'Привязка снята'),
                    onError: (error) => toast.error(errorMessage(error)),
                  },
                )
              }
              options={(objects.data ?? []).map((object) => ({
                value: object.id,
                label: object.name,
              }))}
              noneLabel="Не привязан"
              placeholder="Выберите объект"
              aria-label="Объект строительства"
            />
          </div>
          {data.objectName ? (
            <div className="text-xs text-muted-foreground">
              Шапка и дата договора берутся из карточки объекта
              {(() => {
                const object = objects.data?.find((item) => item.id === data.objectId);
                return object?.contractDate
                  ? ` · договор от ${formatDate(object.contractDate)}`
                  : '';
              })()}
            </div>
          ) : (
            <div className="text-xs text-muted-foreground">
              Привяжите импорт к объекту: без него шапка акта и дата договора пустые.
            </div>
          )}
          <Button variant="outline" size="sm" className="ml-auto" asChild>
            <Link to={data.objectId ? `/objects/${data.objectId}` : '/objects'}>
              {data.objectId ? 'Карточка объекта' : 'К объектам'}
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Позиций" value={String(data.positionsCount)} />
        <Stat label="Сумма позиций" value={formatMoney(data.costSum)} />
        <Stat
          label="Работ и материалов"
          value={`${data.works} + ${data.materials}`}
          hint={`${data.corrections} поправок, ${data.negative} замен`}
        />
        <Stat label="Разделов" value={String(data.sections)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Документ и сверка</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[160px_1fr]">
            <dt className="text-muted-foreground">Объект</dt>
            <dd>{data.meta.object ?? '—'}</dd>
            <dt className="text-muted-foreground">Документ</dt>
            <dd>{data.meta.title ?? '—'}</dd>
            <dt className="text-muted-foreground">Номер и дата</dt>
            <dd>
              {[data.meta.number, data.meta.date && formatDate(data.meta.date)]
                .filter(Boolean)
                .join(' от ') || '—'}
            </dd>
            <dt className="text-muted-foreground">Период</dt>
            <dd>
              {data.meta.periodFrom || data.meta.periodTo
                ? `${formatDate(data.meta.periodFrom)} — ${formatDate(data.meta.periodTo)}`
                : '—'}
            </dd>
            <dt className="text-muted-foreground">Итоговая строка</dt>
            <dd>
              {data.totalMatch ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                  <CircleCheck className="size-4" />
                  {data.totalMatch.label}: {formatMoney(data.totalMatch.value)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-destructive">
                  <FileWarning className="size-4" />
                  Сумма не сошлась с итоговой строкой файла
                </span>
              )}
            </dd>
          </dl>

          {checks.missingRoles.length > 0 && (
            <p className="text-sm text-destructive">
              Не указаны колонки: {checks.missingRoles.join(', ')}
            </p>
          )}
          {checks.unknownRows.length > 0 && (
            <p className="flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-400">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
              Не распознано строк: {checks.unknownRows.length} (номера{' '}
              {checks.unknownRows
                .slice(0, 15)
                .map((r) => r + 1)
                .join(', ')}
              {checks.unknownRows.length > 15 ? '…' : ''})
            </p>
          )}
          {checks.incompleteRows.length > 0 && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Без единицы или количества: {checks.incompleteRows.length}{' '}
              {plural(checks.incompleteRows.length, 'строка', 'строки', 'строк')}
            </p>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="acts">
        <TabsList>
          <TabsTrigger value="acts">Акты АОСР</TabsTrigger>
          <TabsTrigger value="journal">Журнал работ</TabsTrigger>
          <TabsTrigger value="registry">Реестр ИД</TabsTrigger>
          <TabsTrigger value="positions">Позиции</TabsTrigger>
        </TabsList>
        <TabsContent value="acts">
          <ActsList
            importId={data.id}
            periodFrom={parseDateRu(data.meta.periodFrom)}
            periodTo={parseDateRu(data.meta.periodTo)}
          />
        </TabsContent>
        <TabsContent value="journal">
          <JournalTab importId={data.id} />
        </TabsContent>
        <TabsContent value="registry">
          <RegistryTab importId={data.id} />
        </TabsContent>
        <TabsContent value="positions">
          <div className="space-y-2">
            <h2 className="sr-only">Позиции</h2>
            <DataList
              rows={data.positions}
              rowKey={(row) => String(row.row)}
              pageSize={100}
              empty={<p className="text-sm text-muted-foreground">Позиции не распознаны.</p>}
              columns={[
                {
                  key: 'name',
                  header: 'Наименование',
                  mobile: 'title',
                  cell: (row) => (
                    <div className="min-w-0">
                      <div className="whitespace-normal">{row.name || '—'}</div>
                      {row.code && (
                        <div className="font-mono text-xs text-muted-foreground">{row.code}</div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'kind',
                  header: 'Тип',
                  mobile: 'aside',
                  cell: (row) => (
                    <Badge
                      variant={
                        row.excluded
                          ? 'destructive'
                          : row.kind === 'material'
                            ? 'secondary'
                            : row.kind === 'correction'
                              ? 'outline'
                              : 'default'
                      }
                    >
                      {row.excluded ? 'Замена' : KIND_LABEL[row.kind]}
                    </Badge>
                  ),
                },
                {
                  key: 'section',
                  header: 'Раздел',
                  mobile: 'body',
                  cell: (row) => (
                    <span className="text-xs text-muted-foreground">
                      {[row.section, row.subsection].filter(Boolean).join(' · ') || '—'}
                    </span>
                  ),
                },
                {
                  key: 'unit',
                  header: 'Ед.',
                  cell: (row) => row.unit || '—',
                },
                {
                  key: 'qty',
                  header: 'Кол-во',
                  cell: (row) => <span className="tabular-nums">{formatNumber(row.qty)}</span>,
                },
                {
                  key: 'price',
                  header: 'Цена',
                  cell: (row) => <span className="tabular-nums">{formatMoney(row.price)}</span>,
                },
                {
                  key: 'cost',
                  header: 'Стоимость',
                  cell: (row) => (
                    <span className="tabular-nums font-medium">{formatMoney(row.cost)}</span>
                  ),
                },
                {
                  key: 'row',
                  header: 'Стр.',
                  mobile: 'hidden',
                  cell: (row) => (
                    <span className="font-mono text-xs text-muted-foreground">{row.row + 1}</span>
                  ),
                },
              ]}
            />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card size="sm" title={hint}>
      <CardContent>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-lg font-semibold tabular-nums">{value}</div>
      </CardContent>
    </Card>
  );
}
