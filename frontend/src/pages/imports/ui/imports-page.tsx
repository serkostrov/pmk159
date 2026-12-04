import { Link, useNavigate } from 'react-router';
import { ImportKindBadge, useImports } from '@/entities/import';
import { formatDateTime, formatFileSize, formatMoney, plural } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { FileSpreadsheet, Plus, TriangleAlertIcon } from '@/shared/ui/icons';
import { ListSkeleton } from '@/shared/ui/skeletons';

/** Импорты: загруженные сметы и КС-2, из которых собираются акты. */
export function ImportsPage() {
  const imports = useImports();
  const navigate = useNavigate();
  const rows = imports.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-semibold">Импорты</h1>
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
          onRowClick={(row) => navigate(`/imports/${row.id}`)}
          empty={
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
          }
          columns={[
            {
              key: 'file',
              header: 'Файл',
              mobile: 'title',
              cell: (row) => (
                <div className="min-w-0">
                  <div className="truncate font-medium" title={row.fileName}>
                    {row.fileName}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDateTime(row.createdAt)} · {formatFileSize(row.fileSize)}
                  </div>
                </div>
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
              cell: (row) => <span className="tabular-nums">{formatMoney(row.costSum)}</span>,
            },
            {
              key: 'match',
              header: 'Сверка',
              cell: (row) =>
                row.totalMatch ? (
                  <Badge
                    variant="outline"
                    className="border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                  >
                    Сходится
                  </Badge>
                ) : (
                  <Badge variant="destructive">Не сходится</Badge>
                ),
            },
            {
              key: 'sheet',
              header: 'Лист',
              mobile: 'hidden',
              cell: (row) => <span className="text-muted-foreground">{row.sheetName}</span>,
            },
            {
              key: 'profile',
              header: 'Профиль',
              mobile: 'hidden',
              cell: (row) => (
                <span className="text-muted-foreground">{row.profile?.name ?? '—'}</span>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
