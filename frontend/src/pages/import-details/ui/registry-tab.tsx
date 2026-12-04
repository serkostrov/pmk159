import { useState } from 'react';
import { toast } from 'sonner';
import { useRegistry } from '@/entities/journal';
import { apiUrl, download, errorMessage } from '@/shared/api/http';
import { plural } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Download, TriangleAlertIcon } from '@/shared/ui/icons';
import { ListSkeleton } from '@/shared/ui/skeletons';

type Props = { importId: string };

/** Реестр ИД: СРО из справочника, затем акты; строится из актов при открытии. */
export function RegistryTab({ importId }: Props) {
  const [downloading, setDownloading] = useState(false);
  const registry = useRegistry(importId);

  const save = async () => {
    setDownloading(true);
    try {
      await download(apiUrl(`/imports/${importId}/registry/export`));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDownloading(false);
    }
  };

  if (registry.isPending) return <ListSkeleton rows={6} />;
  if (registry.isError) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-muted-foreground">
          Не удалось собрать реестр по этому импорту.
        </CardContent>
      </Card>
    );
  }

  const data = registry.data;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="mr-auto min-w-0">
          <h2 className="text-lg font-semibold">Реестр ИД</h2>
          <p className="text-sm text-muted-foreground">
            Первая строка — СРО исполнителя, дальше акты с экземплярами и листами. Даты те же, что в
            шапке Word.
          </p>
        </div>
        <Button variant="outline" onClick={save} disabled={downloading || !data.rows.length}>
          <Download />
          Excel
        </Button>
      </div>

      {data.warnings.map((warning) => (
        <p
          key={warning}
          className="flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-400"
        >
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
          {warning}
        </p>
      ))}

      <Card>
        <CardContent className="space-y-1 py-3 text-sm">
          <div>
            <span className="text-muted-foreground">Подрядчик: </span>
            {data.contractorName || '—'}
          </div>
          <div>
            <span className="text-muted-foreground">Договор: </span>
            {data.contract || '—'}
          </div>
          <div>
            <span className="text-muted-foreground">Объект: </span>
            {data.objectName || '—'}
            {data.objectAddress ? `, ${data.objectAddress}` : ''}
          </div>
          <div>
            <span className="text-muted-foreground">СРО: </span>
            {data.sro || 'не заполнено'}
          </div>
          <div className="text-muted-foreground">
            {data.actsCount} {plural(data.actsCount, 'акт', 'акта', 'актов')} · дата АОСР —
            окончание работ
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Документы</CardTitle>
        </CardHeader>
        <CardContent>
          <DataList
            rows={data.rows}
            rowKey={(row) => `${row.kind}-${row.actId ?? 'sro'}`}
            empty={<p className="text-sm text-muted-foreground">Актов нет — реестр пуст.</p>}
            columns={[
              {
                key: 'number',
                header: '№',
                mobile: 'aside',
                className: 'w-12',
                cell: (row) => <span className="tabular-nums">{row.number}</span>,
              },
              {
                key: 'name',
                header: 'Наименование работ',
                mobile: 'title',
                cell: (row) => (
                  <div
                    className={
                      row.kind === 'sro'
                        ? 'max-w-2xl font-medium whitespace-normal'
                        : 'max-w-2xl whitespace-normal'
                    }
                  >
                    {row.name}
                  </div>
                ),
              },
              {
                key: 'copies',
                header: 'Экз.',
                mobile: 'meta',
                className: 'w-16',
                cell: (row) => <span className="tabular-nums">{row.copies}</span>,
              },
              {
                key: 'sheets',
                header: 'Листов',
                mobile: 'meta',
                className: 'w-20',
                cell: (row) => <span className="tabular-nums">{row.sheets}</span>,
              },
            ]}
          />
        </CardContent>
      </Card>
    </div>
  );
}
