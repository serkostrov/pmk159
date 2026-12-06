import type { JournalGrouping } from '@contracts';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useJournal } from '@/entities/journal';
import { apiUrl, download, errorMessage } from '@/shared/api/http';
import { plural } from '@/shared/lib/format';
import { filterByQuery } from '@/shared/lib/search';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Download, TriangleAlertIcon } from '@/shared/ui/icons';
import { ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { ListSkeleton } from '@/shared/ui/skeletons';

type Props = { importId: string };

/** Журнал работ: строка на день или на акт, строится из актов при открытии. */
export function JournalTab({ importId }: Props) {
  const [grouping, setGrouping] = useState<JournalGrouping>('day');
  const [downloading, setDownloading] = useState(false);
  const journal = useJournal(importId, grouping);
  const [q, setQ] = useState('');
  const rows = useMemo(
    () =>
      filterByQuery(journal.data?.rows ?? [], q, (row) => [
        row.works,
        row.dateLabel,
        ...row.actNumbers.map((n) => `№${n}`),
      ]),
    [journal.data, q],
  );

  const save = async () => {
    setDownloading(true);
    try {
      await download(apiUrl(`/imports/${importId}/journal/export`, { group: grouping }));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDownloading(false);
    }
  };

  if (journal.isPending) return <ListSkeleton rows={6} />;
  if (journal.isError) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-muted-foreground">
          Не удалось собрать журнал по этому импорту.
        </CardContent>
      </Card>
    );
  }

  const data = journal.data;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="mr-auto min-w-0">
          <h2 className="text-lg font-semibold">Журнал работ</h2>
          <p className="text-sm text-muted-foreground">
            Строка на день или на акт. Собирается из актов при каждом открытии — правка акта видна
            сразу.
          </p>
        </div>
        <div className="w-44">
          <SimpleSelect
            value={grouping}
            onChange={(value) => setGrouping(value === 'act' ? 'act' : 'day')}
            options={[
              { value: 'day', label: 'По дням' },
              { value: 'act', label: 'По актам' },
            ]}
            placeholder="Группировка"
            aria-label="Группировка журнала"
          />
        </div>
        <Button variant="outline" onClick={save} disabled={downloading || !data.rows.length}>
          <Download />
          Excel
        </Button>
      </div>

      {data.warning && (
        <p className="flex items-start gap-1.5 text-sm text-warning">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
          {data.warning}
        </p>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span>
          {data.actsCount} {plural(data.actsCount, 'акт', 'акта', 'актов')}
        </span>
        <span>
          {data.rows.length} {plural(data.rows.length, 'строка', 'строки', 'строк')}
        </span>
        {data.withoutDate > 0 && <span className="text-warning">{data.withoutDate} без даты</span>}
        <span>Исполнитель: {data.representative || 'не указан'}</span>
      </div>

      <ListToolbar
        search={{ value: q, onChange: setQ, placeholder: 'Работы, дата, номер акта' }}
        active={q ? 1 : 0}
        onReset={() => setQ('')}
      />
      <DataList
        rows={rows}
        rowKey={(row) => `${row.date ?? 'none'}-${row.actNumbers.join('-')}`}
        empty={
          q ? (
            <NothingFound onReset={() => setQ('')} />
          ) : (
            <p className="text-sm text-muted-foreground">Актов нет — журнал пуст.</p>
          )
        }
        columns={[
          {
            key: 'number',
            header: '№',
            mobile: 'aside',
            className: 'w-12 align-top',
            sortValue: (row) => row.number,
            cell: (row) => <span className="tabular-nums">{row.number}</span>,
          },
          {
            key: 'date',
            header: 'Дата',
            mobile: 'meta',
            className: 'w-36 align-top',
            sortValue: (row) => row.date,
            cell: (row) => (
              <span className="whitespace-nowrap">{row.date ? row.dateLabel : 'Без даты'}</span>
            ),
          },
          {
            key: 'works',
            header: 'Наименование работ',
            mobile: 'title',
            className: 'align-top',
            sortValue: (row) => row.works,
            cell: (row) => <div className="whitespace-normal">{row.works}</div>,
          },
          {
            key: 'acts',
            header: 'Акты',
            mobile: 'hidden',
            className: 'w-24 align-top text-right',
            cell: (row) => (
              <span className="text-xs text-muted-foreground">
                {row.actCount > 1
                  ? `${row.actCount} ${plural(row.actCount, 'акт', 'акта', 'актов')}`
                  : `№${row.actNumbers[0]}`}
              </span>
            ),
          },
        ]}
      />

      <p className="text-xs text-muted-foreground">
        По дням — как в «Копии автозаполнения»: работы одного дня в одной строке, многодневный акт
        стоит на каждом рабочем дне своего срока. По актам — строка на акт со сроком работ.
      </p>
    </div>
  );
}
