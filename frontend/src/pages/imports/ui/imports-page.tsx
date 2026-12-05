import { Link } from 'react-router';
import { ImportKindBadge, useImportsPage } from '@/entities/import';
import { useObjects } from '@/entities/object';
import { formatDateTime, formatFileSize, formatMoney, plural } from '@/shared/lib/format';
import { useListParams } from '@/shared/lib/use-list-params';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { FileSpreadsheet, Plus, TriangleAlertIcon } from '@/shared/ui/icons';
import { FilterSelect, ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { ListSkeleton } from '@/shared/ui/skeletons';

/** Импорты: загруженные сметы и КС-2, из которых собираются акты. */
export function ImportsPage() {
  const list = useListParams(['kind', 'objectId'], { sort: 'createdAt', dir: 'desc' });
  const imports = useImportsPage(list.query);
  const objects = useObjects();
  const rows = imports.data?.items ?? [];
  const objectOptions = [
    { value: 'none', label: 'Без объекта' },
    ...(objects.data ?? []).map((o) => ({ value: o.id, label: o.name })),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold">Импорты</h1>
          <p className="text-sm text-muted-foreground">
            Сметы и акты КС-2, из которых собирается исполнительная документация.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/profiles">Профили разметки</Link>
        </Button>
        <Button asChild>
          <Link to="/imports/new">
            <Plus />
            Загрузить файл
          </Link>
        </Button>
      </div>

      <ListToolbar
        search={{
          value: list.q,
          onChange: list.setQ,
          placeholder: 'Имя файла или объект',
          loading: imports.isFetching && imports.isPlaceholderData,
        }}
        filters={
          <>
            <FilterSelect
              label="Тип"
              value={list.filters.kind}
              onChange={(v) => list.setFilter('kind', v)}
              options={[
                { value: 'ks2', label: 'КС-2' },
                { value: 'estimate', label: 'Смета' },
                { value: 'unknown', label: 'Не определён' },
              ]}
            />
            <FilterSelect
              label="Объект"
              value={list.filters.objectId}
              onChange={(v) => list.setFilter('objectId', v)}
              options={objectOptions}
              className="sm:max-w-72"
            />
          </>
        }
        active={list.active}
        onReset={list.reset}
      />

      {imports.isPending ? (
        <ListSkeleton rows={5} />
      ) : imports.isError ? (
        <Card>
          <CardContent className="flex items-center gap-3 py-8 text-sm">
            <TriangleAlertIcon className="size-5 text-destructive" />
            <div className="mr-auto">Не удалось загрузить список. Проверьте связь с сервером.</div>
            <Button variant="outline" onClick={() => imports.refetch()}>
              Повторить
            </Button>
          </CardContent>
        </Card>
      ) : (
        <DataList
          rows={rows}
          rowKey={(row) => row.id}
          rowHref={(row) => `/imports/${row.id}`}
          rowLabel={(row) => `Импорт ${row.fileName}`}
          sort={list.sortProps}
          pagination={list.pageProps(imports.data?.total ?? 0)}
          loading={imports.isPlaceholderData}
          empty={
            list.active ? (
              <NothingFound onReset={list.reset} />
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                  <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <FileSpreadsheet className="size-6" />
                  </span>
                  <div>
                    <div className="font-medium">Импортов пока нет</div>
                    <div className="text-sm text-muted-foreground">
                      Загрузите смету или КС-2 — система разберёт колонки и позиции.
                    </div>
                  </div>
                  <Button asChild>
                    <Link to="/imports/new">
                      <Plus />
                      Загрузить первый файл
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )
          }
          columns={[
            {
              key: 'file',
              header: 'Файл',
              sortKey: 'fileName',
              mobile: 'title',
              cell: (row) => (
                <div className="min-w-0">
                  <div className="font-medium break-words md:truncate" title={row.fileName}>
                    {row.fileName}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDateTime(row.createdAt)} · {formatFileSize(row.fileSize)}
                  </div>
                </div>
              ),
            },
            {
              key: 'object',
              header: 'Объект',
              className: 'max-w-64',
              cell: (row) =>
                row.objectName ? (
                  <div className="line-clamp-2 break-words" title={row.objectName}>
                    {row.objectName}
                  </div>
                ) : (
                  <Badge variant="warning" title="Без объекта в актах не будет шапки и подписей">
                    Не привязан
                  </Badge>
                ),
            },
            {
              key: 'kind',
              header: 'Тип',
              mobile: 'aside',
              cell: (row) => <ImportKindBadge kind={row.kind} />,
            },
            {
              key: 'positions',
              header: 'Позиции',
              sortKey: 'positionsCount',
              cell: (row) => (
                <div>
                  <div>
                    {row.positionsCount}{' '}
                    {plural(row.positionsCount, 'позиция', 'позиции', 'позиций')}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {row.works} раб. · {row.materials} мат.
                  </div>
                </div>
              ),
            },
            {
              key: 'sum',
              header: 'Сумма',
              sortKey: 'costSum',
              cell: (row) => <span className="tabular-nums">{formatMoney(row.costSum)}</span>,
            },
            {
              key: 'match',
              header: 'Сверка',
              cell: (row) =>
                row.totalMatch ? (
                  <Badge variant="success">Сходится</Badge>
                ) : (
                  <Badge variant="destructive">Не сходится</Badge>
                ),
            },
          ]}
        />
      )}
    </div>
  );
}
