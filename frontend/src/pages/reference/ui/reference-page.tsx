import { useState } from 'react';
import { Link } from 'react-router';
import { useReferenceCompare, useReferenceQuarters, useReferenceWorks } from '@/entities/reference';
import { apiUrl } from '@/shared/api/http';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Download, Plus } from '@/shared/ui/icons';
import { SimpleSelect } from '@/shared/ui/simple-select';

/** База «Трансмет»: эталонные названия п.1 по кварталам, экспорт и сравнение. */
export function ReferencePage() {
  const quarters = useReferenceQuarters();
  const [quarter, setQuarter] = useState<string | null>(null);
  const works = useReferenceWorks(quarter);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const compare = useReferenceCompare(from, to);

  const options = (quarters.data ?? []).map((row) => ({
    value: row.quarter,
    label: `${row.quarter} — ${row.count} работ`,
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-semibold">Трансмет</h1>
          <p className="text-sm text-muted-foreground">
            Эталонные названия работ для п.1. Материалы, п.7 и этапы из базы не строятся.
          </p>
        </div>
        <Button asChild>
          <Link to="/reference/import">
            <Plus />
            Импорт квартала
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center gap-2">
          <CardTitle className="text-base">Работы квартала</CardTitle>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="w-64">
              <SimpleSelect
                value={quarter}
                onChange={setQuarter}
                options={options}
                placeholder="Выберите квартал"
                aria-label="Квартал"
              />
            </div>
            {quarter && (
              <Button variant="outline" asChild>
                <a href={apiUrl('/reference-works/export', { quarter })}>
                  <Download />
                  Excel
                </a>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {/* isLoading, не isPending: без квартала запрос выключен и isPending не снимается */}
          {works.isLoading ? (
            <p className="text-sm text-muted-foreground">Загружаю…</p>
          ) : (
            <DataList
              rows={works.data ?? []}
              rowKey={(row) => row.id}
              empty={
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {quarter
                    ? 'В квартале нет работ'
                    : options.length
                      ? 'Выберите квартал'
                      : 'База пуста — загрузите квартал кнопкой «Импорт квартала»'}
                </p>
              }
              columns={[
                { key: 'code', header: 'Код', cell: (row) => row.code || '—' },
                { key: 'name', header: 'Наименование', mobile: 'title', cell: (row) => row.name },
                { key: 'unit', header: 'Ед. изм.', cell: (row) => row.unit || '—' },
              ]}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Сравнение кварталов</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-56">
              <SimpleSelect
                value={from}
                onChange={setFrom}
                options={options}
                placeholder="Было"
                aria-label="Квартал до"
              />
            </div>
            <div className="w-56">
              <SimpleSelect
                value={to}
                onChange={setTo}
                options={options}
                placeholder="Стало"
                aria-label="Квартал после"
              />
            </div>
          </div>
          {compare.isError && (
            <p className="text-sm text-destructive">Не удалось сравнить кварталы</p>
          )}
          {compare.data && (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">Добавлено: {compare.data.added.length}</Badge>
                <Badge variant="outline">Изменено: {compare.data.changed.length}</Badge>
                <Badge variant="destructive">Удалено: {compare.data.removed.length}</Badge>
              </div>
              {compare.data.changed.map((row) => (
                <div key={row.before.id} className="rounded-md border p-2">
                  <div className="text-xs text-muted-foreground">{row.before.code}</div>
                  <div>
                    <span className="line-through text-muted-foreground">{row.before.name}</span>
                    {' → '}
                    <span className="font-medium">{row.after.name}</span>
                  </div>
                </div>
              ))}
              {(compare.data.added.length > 0 || compare.data.removed.length > 0) && (
                <div className="grid gap-2 md:grid-cols-2">
                  <div>
                    <div className="mb-1 text-xs font-medium">Добавлено</div>
                    {compare.data.added.map((row) => (
                      <div key={row.id} className="text-xs">
                        {row.code} — {row.name}
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="mb-1 text-xs font-medium">Удалено</div>
                    {compare.data.removed.map((row) => (
                      <div key={row.id} className="text-xs">
                        {row.code} — {row.name}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
