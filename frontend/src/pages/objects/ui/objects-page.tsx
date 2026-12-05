import type { ObjectInput } from '@contracts';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useCreateObject, useObjectsPage } from '@/entities/object';
import { useOrganizations } from '@/entities/organization';
import { errorMessage } from '@/shared/api/http';
import { formatDate, plural } from '@/shared/lib/format';
import { useListParams } from '@/shared/lib/use-list-params';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Building2, Plus, Upload } from '@/shared/ui/icons';
import { FilterSelect, ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { ListSkeleton } from '@/shared/ui/skeletons';
import { InstitutionTypeBadge } from './institution-type-badge';
import { ObjectFormDialog } from './object-form-dialog';

/** Объекты строительства: карточка, участники, привязанные импорты. */
export function ObjectsPage() {
  const navigate = useNavigate();
  const list = useListParams(['institutionType', 'acts'], { sort: 'updatedAt', dir: 'desc' });
  const objects = useObjectsPage(list.query);
  const organizations = useOrganizations();
  const create = useCreateObject();
  const [creating, setCreating] = useState(false);

  const rows = objects.data?.items ?? [];

  const submit = (body: ObjectInput) => {
    if (!body.name.trim()) {
      toast.error('Введите наименование объекта');
      return;
    }
    create.mutate(body, {
      onSuccess: (object) => {
        toast.success('Объект создан');
        setCreating(false);
        navigate(`/objects/${object.id}`);
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold">Объекты</h1>
          <p className="text-sm text-muted-foreground">
            Шапка АОСР, договор и участники. К объекту привязываются сметы и КС-2.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/objects/import">
            <Upload />
            Импорт из Excel
          </Link>
        </Button>
        <Button onClick={() => setCreating(true)}>
          <Plus />
          Новый объект
        </Button>
      </div>

      <ListToolbar
        search={{
          value: list.q,
          onChange: list.setQ,
          placeholder: 'Название, адрес, договор, участник',
          loading: objects.isFetching && objects.isPlaceholderData,
        }}
        filters={
          <>
            <FilterSelect
              label="Тип"
              value={list.filters.institutionType}
              onChange={(v) => list.setFilter('institutionType', v)}
              options={[
                { value: 'ГКУ', label: 'ГКУ' },
                { value: 'ГБУ', label: 'ГБУ' },
                { value: 'none', label: 'Не указан' },
              ]}
            />
            <FilterSelect
              label="Акты"
              value={list.filters.acts}
              onChange={(v) => list.setFilter('acts', v)}
              options={[
                { value: 'with', label: 'Есть акты' },
                { value: 'without', label: 'Без актов' },
              ]}
            />
          </>
        }
        active={list.active}
        onReset={list.reset}
      />

      {objects.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <DataList
          rows={rows}
          rowKey={(row) => row.id}
          rowHref={(row) => `/objects/${row.id}`}
          rowLabel={(row) => `Объект ${row.name}`}
          sort={list.sortProps}
          pagination={list.pageProps(objects.data?.total ?? 0)}
          loading={objects.isPlaceholderData}
          empty={
            list.active ? (
              <NothingFound onReset={list.reset} />
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                  <Building2 className="size-8 text-muted-foreground" />
                  <div>
                    <div className="font-medium">Объектов пока нет</div>
                    <div className="text-sm text-muted-foreground">
                      Заведите карточку объекта, чтобы акты получили шапку и даты.
                    </div>
                  </div>
                  <Button variant="outline" asChild>
                    <Link to="/objects/import">
                      <Upload />
                      Импорт из Excel
                    </Link>
                  </Button>
                  <Button onClick={() => setCreating(true)}>
                    <Plus />
                    Новый объект
                  </Button>
                </CardContent>
              </Card>
            )
          }
          columns={[
            {
              key: 'name',
              header: 'Объект',
              sortKey: 'name',
              mobile: 'title',
              cell: (row) => (
                <div className="min-w-0">
                  <div className="font-medium">{row.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {row.address ?? 'Адрес не указан'}
                  </div>
                </div>
              ),
            },
            {
              key: 'contract',
              header: 'Договор',
              sortKey: 'contractDate',
              cell: (row) => (
                <div className="text-xs">
                  <div>{row.contractNumber ? `№ ${row.contractNumber}` : 'Не заполнен'}</div>
                  <div className="text-muted-foreground">{formatDate(row.contractDate)}</div>
                </div>
              ),
            },
            {
              key: 'type',
              header: 'Тип',
              sortKey: 'institutionType',
              cell: (row) =>
                row.institutionType ? (
                  <InstitutionTypeBadge type={row.institutionType} />
                ) : (
                  <span className="text-muted-foreground">—</span>
                ),
            },
            {
              key: 'imports',
              header: 'Импорты и акты',
              cell: (row) => (
                <div className="flex gap-1">
                  <Badge variant={row.importsCount ? 'default' : 'secondary'}>
                    {row.importsCount} имп.
                  </Badge>
                  <Badge variant={row.actsCount ? 'success' : 'secondary'}>
                    {row.actsCount} {plural(row.actsCount, 'акт', 'акта', 'актов')}
                  </Badge>
                </div>
              ),
            },
          ]}
        />
      )}

      <ObjectFormDialog
        open={creating}
        onOpenChange={setCreating}
        organizations={organizations.data ?? []}
        submitting={create.isPending}
        onSubmit={submit}
      />
    </div>
  );
}
