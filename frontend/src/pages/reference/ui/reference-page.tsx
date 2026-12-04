import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  useReferenceCompare,
  useReferenceQuarters,
  useReferenceUnits,
  useReferenceWorksPage,
} from '@/entities/reference';
import { apiUrl } from '@/shared/api/http';
import { useListParams } from '@/shared/lib/use-list-params';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Download, Plus } from '@/shared/ui/icons';
import { FilterSelect, ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { SimpleSelect } from '@/shared/ui/simple-select';

/** База «Трансмет»: эталонные названия п.1 по кварталам, экспорт и сравнение. */
export function ReferencePage() {
  const quarters = useReferenceQuarters();
  const [params, setParams] = useSearchParams();
  // Квартал — в адресе; по умолчанию последний загруженный
  const quarter = params.get('quarter') || quarters.data?.[0]?.quarter || null;
  const setQuarter = (value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set('quarter', value);
        else next.delete('quarter');
        // Другой квартал — с первой страницы, единицы у него свои
        next.delete('page');
        next.delete('unit');
        return next;
      },
      { replace: true },
    );
  const list = useListParams(['unit'], { sort: 'code' });
  const works = useReferenceWorksPage({ ...list.query, quarter: quarter ?? undefined });
  const units = useReferenceUnits(quarter);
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
          <h1 className="text-2xl font-bold">Трансмет</h1>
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

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">Работы квартала</h2>
          <SimpleSelect
            value={quarter}
            onChange={setQuarter}
            options={options}
            placeholder="Выберите квартал"
            aria-label="Квартал"
            className="w-64"
          />
          {quarter && (
            <Button variant="outline" asChild>
              <a href={apiUrl('/reference-works/export', { quarter })}>
                <Download />
                Excel
              </a>
            </Button>
          )}
        </div>

        {quarter && (
          <ListToolbar
            search={{
              value: list.q,
              onChange: list.setQ,
              placeholder: 'Код или наименование',
              loading: works.isFetching && works.isPlaceholderData,
            }}
            filters={
              <FilterSelect
                label="Ед. изм."
                value={list.filters.unit}
                onChange={(v) => list.setFilter('unit', v)}
                options={(units.data ?? []).map((u) => ({ value: u, label: u }))}
              />
            }
            active={list.active}
            onReset={list.reset}
          />
        )}

        {/* isLoading, не isPending: без квартала запрос выключен и isPending не снимается */}
        {quarters.isLoading || works.isLoading ? (
          <p className="text-sm text-muted-foreground">Загружаю…</p>
        ) : (
          <DataList
            rows={works.data?.items ?? []}
            rowKey={(row) => row.id}
            sort={list.sortProps}
            pagination={list.pageProps(works.data?.total ?? 0)}
            loading={works.isPlaceholderData}
            empty={
              list.active ? (
                <NothingFound onReset={list.reset} />
              ) : (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    {quarter
                      ? 'В квартале нет работ'
                      : 'База пуста — загрузите квартал кнопкой «Импорт квартала»'}
                  </CardContent>
                </Card>
              )
            }
            columns={[
              {
                key: 'code',
                header: 'Код',
                sortKey: 'code',
                className: 'w-40',
                cell: (row) => <span className="font-mono text-xs">{row.code || '—'}</span>,
              },
              {
                key: 'name',
                header: 'Наименование',
                sortKey: 'name',
                mobile: 'title',
                cell: (row) => row.name,
              },
              {
                key: 'unit',
                header: 'Ед. изм.',
                sortKey: 'unit',
                className: 'w-28',
                cell: (row) => row.unit || '—',
              },
            ]}
          />
        )}
      </section>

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
