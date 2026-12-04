import type { ObjectInput } from '@contracts';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useCreateObject, useObjects } from '@/entities/object';
import { useOrganizations } from '@/entities/organization';
import { errorMessage } from '@/shared/api/http';
import { formatDate } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Building2, Plus } from '@/shared/ui/icons';
import { ListSkeleton } from '@/shared/ui/skeletons';
import { ObjectFormDialog } from './object-form-dialog';

/** Объекты строительства: карточка, участники, привязанные импорты. */
export function ObjectsPage() {
  const navigate = useNavigate();
  const objects = useObjects();
  const organizations = useOrganizations();
  const create = useCreateObject();
  const [creating, setCreating] = useState(false);

  const rows = objects.data ?? [];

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
          <h1 className="text-2xl font-semibold">Объекты</h1>
          <p className="text-sm text-muted-foreground">
            Шапка АОСР, договор и участники. К объекту привязываются сметы и КС-2.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus />
          Новый объект
        </Button>
      </div>

      {objects.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <DataList
          rows={rows}
          rowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/objects/${row.id}`)}
          empty={
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                <Building2 className="size-8 text-muted-foreground" />
                <div>
                  <div className="font-medium">Объектов пока нет</div>
                  <div className="text-sm text-muted-foreground">
                    Заведите карточку объекта, чтобы акты получили шапку и даты.
                  </div>
                </div>
                <Button onClick={() => setCreating(true)}>
                  <Plus />
                  Новый объект
                </Button>
              </CardContent>
            </Card>
          }
          columns={[
            {
              key: 'name',
              header: 'Объект',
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
              cell: (row) =>
                row.institutionType ? (
                  <Badge variant="outline">{row.institutionType}</Badge>
                ) : (
                  <span className="text-muted-foreground">—</span>
                ),
            },
            {
              key: 'imports',
              header: 'Импорты и акты',
              cell: (row) => (
                <div className="flex gap-1">
                  <Badge variant="secondary">{row.importsCount} имп.</Badge>
                  <Badge variant="outline">{row.actsCount} актов</Badge>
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
