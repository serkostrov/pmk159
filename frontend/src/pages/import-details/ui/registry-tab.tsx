import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useRegistry } from '@/entities/journal';
import { apiUrl, download, errorMessage } from '@/shared/api/http';
import { plural } from '@/shared/lib/format';
import { filterByQuery } from '@/shared/lib/search';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Download, TriangleAlertIcon } from '@/shared/ui/icons';
import { ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { ListSkeleton } from '@/shared/ui/skeletons';

type Props = { importId: string };

/** Реестр ИД: СРО из справочника, затем акты; строится из актов при открытии. */
export function RegistryTab({ importId }: Props) {
  const [downloading, setDownloading] = useState(false);
  const registry = useRegistry(importId);
  const [q, setQ] = useState('');
  const rows = useMemo(
    () => filterByQuery(registry.data?.rows ?? [], q, (row) => [row.name]),
    [registry.data, q],
  );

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
            Опись документов для сдачи заказчику: первая строка — СРО исполнителя, дальше акты с
            экземплярами и листами. Даты те же, что в шапке Word. Клик по акту открывает его.
          </p>
        </div>
        <Button variant="outline" onClick={save} disabled={downloading || !data.rows.length}>
          <Download />
          Excel
        </Button>
      </div>

      {data.warnings.map((warning) => (
        <p key={warning} className="flex items-start gap-1.5 text-sm text-warning">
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

      <h3 className="pt-2 text-base font-semibold">Документы</h3>
      <ListToolbar
        search={{ value: q, onChange: setQ, placeholder: 'Наименование работ' }}
        active={q ? 1 : 0}
        onReset={() => setQ('')}
      />
      <DataList
        rows={rows}
        rowKey={(row) => `${row.kind}-${row.actId ?? 'sro'}`}
        rowHref={(row) => (row.actId ? `/imports/${importId}/acts/${row.actId}` : null)}
        rowLabel={(row) => (row.actNumber ? `Открыть акт №${row.actNumber}` : row.name)}
        empty={
          q ? (
            <NothingFound onReset={() => setQ('')} />
          ) : (
            <p className="text-sm text-muted-foreground">Актов нет — реестр пуст.</p>
          )
        }
        columns={[
          {
            key: 'number',
            header: '№',
            mobile: 'aside',
            className: 'w-12',
            sortValue: (row) => row.number,
            cell: (row) => <span className="tabular-nums">{row.number}</span>,
          },
          {
            key: 'name',
            header: 'Наименование работ',
            mobile: 'title',
            sortValue: (row) => row.name,
            cell: (row) => (
              <div
                className={
                  row.kind === 'sro'
                    ? 'font-medium whitespace-normal'
                    : 'whitespace-normal'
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
            sortValue: (row) => row.sheets,
            cell: (row) => <span className="tabular-nums">{row.sheets}</span>,
          },
        ]}
      />
    </div>
  );
}
