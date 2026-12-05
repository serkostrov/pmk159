import type { OrganizationDto, OrganizationInput, PartySuggestion } from '@contracts';
import { ORGANIZATION_KIND_LABELS, ORGANIZATION_KINDS } from '@contracts';
import { innError, ogrnError } from '@core';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import {
  useCreateOrganization,
  useDeleteOrganization,
  useOrganizationsPage,
  useUpdateOrganization,
} from '@/entities/organization';
import { AddressInput, LookupByIdButton, PartyNameInput } from '@/features/suggest';
import { errorMessage } from '@/shared/api/http';
import { formatDateTime } from '@/shared/lib/format';
import { useListParams } from '@/shared/lib/use-list-params';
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
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Field, FieldLabel } from '@/shared/ui/field';
import { FormDialog } from '@/shared/ui/form-dialog';
import { Pencil, Plus, Trash2, Upload } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { FilterSelect, ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { ListSkeleton } from '@/shared/ui/skeletons';
import { Textarea } from '@/shared/ui/textarea';

type FormState = {
  name: string;
  kind: OrganizationInput['kind'];
  inn: string;
  ogrn: string;
  address: string;
  sro: string;
  phone: string;
};

const EMPTY: FormState = {
  name: '',
  kind: 'other',
  inn: '',
  ogrn: '',
  address: '',
  sro: '',
  phone: '',
};

const toForm = (row: OrganizationDto): FormState => ({
  name: row.name,
  kind: row.kind,
  inn: row.inn ?? '',
  ogrn: row.ogrn ?? '',
  address: row.address ?? '',
  sro: row.sro ?? '',
  phone: row.phone ?? '',
});

const kindOptions = ORGANIZATION_KINDS.map((value) => ({
  value,
  label: ORGANIZATION_KIND_LABELS[value],
}));

/** Справочник организаций: заказчики, генподрядчики, исполнители, проектировщики. */
export function OrganizationsPage() {
  const list = useListParams(['kind'], { sort: 'name' });
  const organizations = useOrganizationsPage(list.query);
  const create = useCreateOrganization();
  const update = useUpdateOrganization();
  const remove = useDeleteOrganization();
  const [editing, setEditing] = useState<OrganizationDto | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);

  const rows = organizations.data?.items ?? [];
  const hasErrors = Boolean(innError(form.inn) || ogrnError(form.ogrn));

  const openNew = () => {
    setForm(EMPTY);
    setEditing('new');
  };

  const openEdit = (row: OrganizationDto) => {
    setForm(toForm(row));
    setEditing(row);
  };

  /** Реквизиты из ЕГРЮЛ: наименование, ИНН, ОГРН и адрес. Тип, СРО и телефон не трогаем */
  const fillFromRegistry = (party: PartySuggestion) =>
    setForm((prev) => ({
      ...prev,
      name: party.name,
      inn: party.inn ?? prev.inn,
      ogrn: party.ogrn ?? prev.ogrn,
      address: party.address ?? prev.address,
    }));

  const submit = () => {
    if (!editing) return;
    if (!form.name.trim()) {
      toast.error('Введите наименование организации');
      return;
    }
    if (hasErrors) {
      toast.error('Проверьте ИНН и ОГРН');
      return;
    }
    const body: OrganizationInput = {
      name: form.name.trim(),
      kind: form.kind,
      inn: form.inn.trim() || null,
      ogrn: form.ogrn.trim() || null,
      address: form.address.trim() || null,
      sro: form.sro.trim() || null,
      phone: form.phone.trim() || null,
    };
    const mutation = editing === 'new' ? create : update;
    const variables = editing === 'new' ? body : { id: (editing as OrganizationDto).id, body };
    mutation.mutate(variables as never, {
      onSuccess: () => {
        toast.success(editing === 'new' ? 'Организация добавлена' : 'Организация сохранена');
        setEditing(null);
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold">Организации</h1>
          <p className="text-sm text-muted-foreground">
            Заказчики, генподрядчики, исполнители и проектировщики. ИНН и ОГРН проверяются по
            контрольной сумме.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/organizations/import">
            <Upload />
            Импорт из Excel
          </Link>
        </Button>
        <Button onClick={openNew}>
          <Plus />
          Добавить
        </Button>
      </div>

      <ListToolbar
        search={{
          value: list.q,
          onChange: list.setQ,
          placeholder: 'Название, ИНН, ОГРН, адрес',
          loading: organizations.isFetching && organizations.isPlaceholderData,
        }}
        filters={
          <FilterSelect
            label="Роль"
            value={list.filters.kind}
            onChange={(v) => list.setFilter('kind', v)}
            options={kindOptions}
          />
        }
        active={list.active}
        onReset={list.reset}
      />

      {organizations.isPending ? (
        <ListSkeleton rows={5} />
      ) : (
        <DataList
          rows={rows}
          rowKey={(row) => row.id}
          sort={list.sortProps}
          pagination={list.pageProps(organizations.data?.total ?? 0)}
          loading={organizations.isPlaceholderData}
          empty={
            list.active ? (
              <NothingFound onReset={list.reset} />
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                  <div>
                    <div className="font-medium">Организаций пока нет</div>
                    <div className="text-sm text-muted-foreground">
                      Добавьте вручную или загрузите список генподрядчиков из Excel.
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" asChild>
                      <Link to="/organizations/import">
                        <Upload />
                        Импорт из Excel
                      </Link>
                    </Button>
                    <Button onClick={openNew}>
                      <Plus />
                      Добавить
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          }
          columns={[
            {
              key: 'name',
              header: 'Организация',
              sortKey: 'name',
              mobile: 'title',
              cell: (row) => (
                <div className="min-w-0">
                  <div className="font-medium">{row.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {ORGANIZATION_KIND_LABELS[row.kind]}
                  </div>
                </div>
              ),
            },
            {
              key: 'requisites',
              header: 'ИНН / ОГРН',
              sortKey: 'inn',
              mobile: 'body',
              cell: (row) => (
                <div className="space-y-0.5 text-xs">
                  <div>ИНН {row.inn ?? '—'}</div>
                  <div className="text-muted-foreground">ОГРН {row.ogrn ?? '—'}</div>
                </div>
              ),
            },
            {
              key: 'address',
              header: 'Адрес и СРО',
              mobile: 'body',
              cell: (row) => (
                <div className="max-w-80 space-y-0.5 text-xs">
                  <div>{row.address ?? '—'}</div>
                  {row.sro && <div className="text-muted-foreground">{row.sro}</div>}
                </div>
              ),
            },
            {
              key: 'usage',
              header: 'Использование',
              cell: (row) => (
                <div className="flex flex-wrap gap-1">
                  <Badge variant="secondary">
                    {row.objectsCount} {row.objectsCount === 1 ? 'объект' : 'объектов'}
                  </Badge>
                  <Badge variant="outline">{row.representativesCount} предст.</Badge>
                </div>
              ),
            },
            {
              key: 'updated',
              header: 'Обновлено',
              sortKey: 'updatedAt',
              mobile: 'hidden',
              cell: (row) => (
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(row.updatedAt)}
                </span>
              ),
            },
            {
              key: 'actions',
              header: '',
              mobile: 'aside',
              cell: (row) => (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Изменить"
                    onClick={() => openEdit(row)}
                  >
                    <Pencil />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon-sm" title="Удалить">
                        <Trash2 />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Удалить организацию «{row.name}»?</AlertDialogTitle>
                        <AlertDialogDescription>
                          В объектах она станет пустой, представители останутся в справочнике.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Отмена</AlertDialogCancel>
                        <AlertDialogAction
                          variant="danger"
                          onClick={() =>
                            remove.mutate(row.id, {
                              onSuccess: () => toast.success('Организация удалена'),
                              onError: (error) => toast.error(errorMessage(error)),
                            })
                          }
                        >
                          Удалить
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ),
            },
          ]}
        />
      )}

      <FormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === 'new' ? 'Новая организация' : 'Организация'}
        onSubmit={submit}
        submitting={create.isPending || update.isPending}
      >
        <Field>
          <FieldLabel htmlFor="org-name">Наименование</FieldLabel>
          <PartyNameInput
            id="org-name"
            value={form.name}
            onChange={(name) => setForm({ ...form, name })}
            onPick={fillFromRegistry}
            placeholder="ООО «ПМК №159» — или начните вводить ИНН"
          />
        </Field>
        <Field>
          <FieldLabel>Тип</FieldLabel>
          <SimpleSelect
            value={form.kind}
            onChange={(value) =>
              setForm({ ...form, kind: (value as OrganizationInput['kind']) ?? 'other' })
            }
            options={kindOptions}
            aria-label="Тип организации"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="org-inn">ИНН</FieldLabel>
            <Input
              id="org-inn"
              value={form.inn}
              onChange={(e) => setForm({ ...form, inn: e.target.value })}
              aria-invalid={Boolean(innError(form.inn))}
              inputMode="numeric"
            />
            {innError(form.inn) && (
              <div className="text-xs text-destructive">{innError(form.inn)}</div>
            )}
            <LookupByIdButton kind="inn" value={form.inn} onFound={fillFromRegistry} />
          </Field>
          <Field>
            <FieldLabel htmlFor="org-ogrn">ОГРН</FieldLabel>
            <Input
              id="org-ogrn"
              value={form.ogrn}
              onChange={(e) => setForm({ ...form, ogrn: e.target.value })}
              aria-invalid={Boolean(ogrnError(form.ogrn))}
              inputMode="numeric"
            />
            {ogrnError(form.ogrn) && (
              <div className="text-xs text-destructive">{ogrnError(form.ogrn)}</div>
            )}
            <LookupByIdButton kind="ogrn" value={form.ogrn} onFound={fillFromRegistry} />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="org-address">Адрес</FieldLabel>
          <AddressInput
            id="org-address"
            value={form.address}
            onChange={(address) => setForm({ ...form, address })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="org-sro">СРО</FieldLabel>
          <Textarea
            id="org-sro"
            value={form.sro}
            onChange={(e) => setForm({ ...form, sro: e.target.value })}
            className="min-h-16"
            placeholder="Наименование СРО, номер свидетельства и дата"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="org-phone">Телефон</FieldLabel>
          <Input
            id="org-phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </Field>
      </FormDialog>
    </div>
  );
}
