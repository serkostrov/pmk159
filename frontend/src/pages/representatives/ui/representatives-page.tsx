import type {
  DocumentKind,
  RepresentativeDocumentDto,
  RepresentativeDocumentInput,
  RepresentativeDto,
  RepresentativeInput,
} from '@contracts';
import { DOCUMENT_KIND_LABELS, DOCUMENT_KINDS } from '@contracts';
import { activeDocument, documentLabel } from '@core';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useOrganizations } from '@/entities/organization';
import {
  useAddRepresentativeDocument,
  useCreateRepresentative,
  useDeleteRepresentative,
  useDeleteRepresentativeDocument,
  useRepresentative,
  useRepresentativesPage,
  useUpdateRepresentative,
  useUpdateRepresentativeDocument,
} from '@/entities/representative';
import { errorMessage } from '@/shared/api/http';
import { formatDate } from '@/shared/lib/format';
import { useListParams } from '@/shared/lib/use-list-params';
import { useMediaQuery } from '@/shared/lib/use-media-query';
import { cn } from '@/shared/lib/utils';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Field, FieldLabel } from '@/shared/ui/field';
import { FormDialog } from '@/shared/ui/form-dialog';
import { Pencil, Plus, Trash2, Users, X } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { FilterSelect, ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { ListSkeleton } from '@/shared/ui/skeletons';
import { Textarea } from '@/shared/ui/textarea';

type PersonForm = {
  fullName: string;
  position: string;
  organizationId: string | null;
  headerText: string;
  signatureText: string;
};

type DocumentForm = {
  kind: DocumentKind;
  number: string;
  issuedAt: string;
  validFrom: string;
  validTo: string;
  note: string;
};

const EMPTY_PERSON: PersonForm = {
  fullName: '',
  position: '',
  organizationId: null,
  headerText: '',
  signatureText: '',
};

const EMPTY_DOCUMENT: DocumentForm = {
  kind: 'order',
  number: '',
  issuedAt: '',
  validFrom: '',
  validTo: '',
  note: '',
};

const today = () => new Date().toISOString().slice(0, 10);

const toPersonForm = (row: RepresentativeDto): PersonForm => ({
  fullName: row.fullName,
  position: row.position,
  organizationId: row.organizationId,
  headerText: row.headerText,
  signatureText: row.signatureText,
});

const toDocumentForm = (row?: RepresentativeDocumentDto): DocumentForm =>
  row
    ? {
        kind: row.kind,
        number: row.number,
        issuedAt: row.issuedAt ?? '',
        validFrom: row.validFrom ?? '',
        validTo: row.validTo ?? '',
        note: row.note ?? '',
      }
    : EMPTY_DOCUMENT;

const DOC_STATE_OPTIONS = [
  { value: 'active', label: 'Есть действующий' },
  { value: 'expiring', label: 'Истекает за 30 дней' },
  { value: 'expired', label: 'Все истекли' },
  { value: 'none', label: 'Нет документов' },
];

/** Справочник представителей: два текста, организация, приказы и доверенности. */
export function RepresentativesPage() {
  const list = useListParams(['organizationId', 'docs'], { sort: 'fullName' });
  const representatives = useRepresentativesPage(list.query);
  const organizations = useOrganizations();
  const create = useCreateRepresentative();
  const update = useUpdateRepresentative();
  const remove = useDeleteRepresentative();
  const addDocument = useAddRepresentativeDocument();
  const updateDocument = useUpdateRepresentativeDocument();
  const deleteDocument = useDeleteRepresentativeDocument();

  // Выбранный представитель — в адресе (?id=…): на карточку ведут ссылки со страницы объекта,
  // а ?document=new сразу открывает добавление приказа или доверенности
  const [searchParams, setSearchParams] = useSearchParams();
  const wide = useMediaQuery('(min-width: 1280px)');
  const selectedId = searchParams.get('id');
  const setSelectedId = (id: string | null) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('id', id);
        else next.delete('id');
        next.delete('document');
        return next;
      },
      { replace: true },
    );
  const [person, setPerson] = useState<PersonForm>(EMPTY_PERSON);
  const [creating, setCreating] = useState(false);
  const [newPerson, setNewPerson] = useState<PersonForm>(EMPTY_PERSON);
  const [documentOpen, setDocumentOpen] = useState(false);
  const [editingDocument, setEditingDocument] = useState<RepresentativeDocumentDto | null>(null);
  const [documentForm, setDocumentForm] = useState<DocumentForm>(EMPTY_DOCUMENT);

  const rows = representatives.data?.items ?? [];
  // Выбранный может уйти с текущей страницы (поиск, другая страница) — тогда грузим его отдельно
  const selectedOnPage = rows.find((row) => row.id === selectedId);
  const selectedById = useRepresentative(selectedOnPage ? '' : (selectedId ?? ''));
  const selected = selectedOnPage ?? (selectedId ? selectedById.data : undefined) ?? null;

  useEffect(() => {
    if (selected) setPerson(toPersonForm(selected));
  }, [selected]);

  const orgOptions = (organizations.data ?? []).map((org) => ({
    value: org.id,
    label: org.name,
  }));

  const personBody = (form: PersonForm): RepresentativeInput => ({
    fullName: form.fullName.trim(),
    position: form.position.trim(),
    organizationId: form.organizationId,
    headerText: form.headerText.trim() || null,
    signatureText: form.signatureText.trim() || null,
  });

  const submitNew = () => {
    if (!newPerson.fullName.trim() || !newPerson.position.trim()) {
      toast.error('Заполните ФИО и должность');
      return;
    }
    create.mutate(personBody(newPerson), {
      onSuccess: (row) => {
        toast.success('Представитель добавлен');
        setCreating(false);
        setNewPerson(EMPTY_PERSON);
        setSelectedId(row.id);
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  const submitPerson = () => {
    if (!selected) return;
    if (!person.fullName.trim() || !person.position.trim()) {
      toast.error('Заполните ФИО и должность');
      return;
    }
    update.mutate(
      { id: selected.id, body: personBody(person) },
      {
        onSuccess: () => toast.success('Представитель сохранён'),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const openDocument = (row?: RepresentativeDocumentDto) => {
    setEditingDocument(row ?? null);
    setDocumentForm(toDocumentForm(row));
    setDocumentOpen(true);
  };

  const wantsDocument = searchParams.get('document') === 'new';
  // biome-ignore lint/correctness/useExhaustiveDependencies: открываем один раз, когда карточка загрузилась
  useEffect(() => {
    if (!wantsDocument || !selected) return;
    openDocument();
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('document');
        return next;
      },
      { replace: true },
    );
  }, [wantsDocument, selected?.id]);

  const submitDocument = () => {
    if (!selected) return;
    if (!documentForm.number.trim()) {
      toast.error('Введите номер приказа или доверенности');
      return;
    }
    if (
      documentForm.validFrom &&
      documentForm.validTo &&
      documentForm.validTo < documentForm.validFrom
    ) {
      toast.error('Срок «по» раньше срока «с»');
      return;
    }
    const body: RepresentativeDocumentInput = {
      kind: documentForm.kind,
      number: documentForm.number.trim(),
      issuedAt: documentForm.issuedAt || null,
      validFrom: documentForm.validFrom || null,
      validTo: documentForm.validTo || null,
      note: documentForm.note.trim() || null,
    };
    const mutation = editingDocument
      ? updateDocument.mutateAsync({
          id: selected.id,
          documentId: editingDocument.id,
          body,
        })
      : addDocument.mutateAsync({ id: selected.id, body });
    mutation
      .then(() => {
        toast.success(editingDocument ? 'Документ сохранён' : 'Документ добавлен');
        setDocumentOpen(false);
      })
      .catch((error) => toast.error(errorMessage(error)));
  };

  // Карточка представителя: на широком экране — панель справа от списка,
  // на узком — окно (на телефоне Dialog сам становится шторкой снизу)
  const deleteButton = selected ? (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" className="w-full">
          <Trash2 />
          Удалить представителя
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Удалить представителя?</AlertDialogTitle>
          <AlertDialogDescription>
            Вместе с приказами и доверенностями. Если он назначен на объект, сначала замените его
            там.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Отмена</AlertDialogCancel>
          <AlertDialogAction
            variant="danger"
            onClick={() =>
              remove.mutate(selected.id, {
                onSuccess: () => {
                  toast.success('Представитель удалён');
                  setSelectedId(null);
                },
                onError: (error) => toast.error(errorMessage(error)),
              })
            }
          >
            Удалить
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ) : null;

  const panelBody = selected ? (
    <>
      <Field>
        <FieldLabel htmlFor="rep-name">ФИО</FieldLabel>
        <Input
          id="rep-name"
          value={person.fullName}
          onChange={(e) => setPerson({ ...person, fullName: e.target.value })}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="rep-position">Должность</FieldLabel>
        <Input
          id="rep-position"
          value={person.position}
          onChange={(e) => setPerson({ ...person, position: e.target.value })}
        />
      </Field>
      <Field>
        <FieldLabel>Организация</FieldLabel>
        <SimpleSelect
          value={person.organizationId}
          onChange={(value) => setPerson({ ...person, organizationId: value })}
          options={orgOptions}
          noneLabel="Без организации"
          aria-label="Организация представителя"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="rep-header">Полностью для шапки</FieldLabel>
        <Textarea
          id="rep-header"
          value={person.headerText}
          onChange={(e) => setPerson({ ...person, headerText: e.target.value })}
          className="min-h-20"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="rep-signature">Должность и ФИО для подписи</FieldLabel>
        <Input
          id="rep-signature"
          value={person.signatureText}
          onChange={(e) => setPerson({ ...person, signatureText: e.target.value })}
        />
      </Field>
      <Button onClick={submitPerson} disabled={update.isPending} className="w-full">
        Сохранить
      </Button>

      <div className="flex items-center justify-between border-t pt-3">
        <div className="text-sm font-medium">Приказы и доверенности</div>
        <Button variant="outline" size="sm" onClick={() => openDocument()}>
          <Plus />
          Добавить
        </Button>
      </div>
      {selected.documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Документов нет — акты с датами будут подсвечены.
        </p>
      ) : (
        <div className="space-y-2">
          {selected.documents.map((document) => {
            const active = activeDocument([document], today());
            return (
              <div
                key={document.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm"
              >
                <div className="min-w-0">
                  <div>{documentLabel(document)}</div>
                  <div className="text-xs text-muted-foreground">
                    {document.validFrom || document.validTo
                      ? `действует ${formatDate(document.validFrom)} — ${formatDate(document.validTo)}`
                      : 'срок не указан'}
                  </div>
                  {active ? (
                    <Badge variant="secondary" className="mt-1">
                      действует сегодня
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="mt-1">
                      не действует сегодня
                    </Badge>
                  )}
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Изменить документ"
                    onClick={() => openDocument(document)}
                  >
                    <Pencil />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon-sm" title="Удалить документ">
                        <Trash2 />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Удалить документ?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Акты, где он был нужен, станут подсвеченными.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Отмена</AlertDialogCancel>
                        <AlertDialogAction
                          variant="danger"
                          onClick={() =>
                            deleteDocument.mutate(
                              { id: selected.id, documentId: document.id },
                              {
                                onSuccess: () => toast.success('Документ удалён'),
                                onError: (error) => toast.error(errorMessage(error)),
                              },
                            )
                          }
                        >
                          Удалить
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  ) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold">Представители</h1>
          <p className="text-sm text-muted-foreground">
            Должность, два текста для шапки и подписи, приказы и доверенности со сроками.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus />
          Добавить
        </Button>
      </div>

      <ListToolbar
        search={{
          value: list.q,
          onChange: list.setQ,
          placeholder: 'ФИО, должность, организация',
          loading: representatives.isFetching && representatives.isPlaceholderData,
        }}
        filters={
          <>
            <FilterSelect
              label="Организация"
              value={list.filters.organizationId}
              onChange={(v) => list.setFilter('organizationId', v)}
              options={orgOptions}
            />
            <FilterSelect
              label="Документы"
              value={list.filters.docs}
              onChange={(v) => list.setFilter('docs', v)}
              options={DOC_STATE_OPTIONS}
            />
          </>
        }
        active={list.active}
        onReset={list.reset}
      />

      {representatives.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <div
          className={cn(
            'grid min-w-0 gap-4',
            selected && wide && 'grid-cols-[minmax(0,1fr)_420px]',
          )}
        >
          <DataList
            rows={rows}
            rowKey={(row) => row.id}
            onRowClick={(row) => setSelectedId(row.id)}
            sort={list.sortProps}
            pagination={list.pageProps(representatives.data?.total ?? 0)}
            loading={representatives.isPlaceholderData}
            empty={
              list.active ? (
                <NothingFound onReset={list.reset} />
              ) : (
                <Card>
                  <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                    <Users className="size-8 text-muted-foreground" />
                    <div>
                      <div className="font-medium">Представителей пока нет</div>
                      <div className="text-sm text-muted-foreground">
                        Добавьте главного инженера, прораба и представителя заказчика.
                      </div>
                    </div>
                    <Button onClick={() => setCreating(true)}>
                      <Plus />
                      Добавить
                    </Button>
                  </CardContent>
                </Card>
              )
            }
            columns={[
              {
                key: 'name',
                header: 'Представитель',
                sortKey: 'fullName',
                mobile: 'title',
                cell: (row) => (
                  <div className="min-w-0">
                    <div className="font-medium">{row.fullName}</div>
                    <div className="text-xs text-muted-foreground">{row.position}</div>
                  </div>
                ),
              },
              {
                key: 'organization',
                header: 'Организация',
                sortKey: 'organization',
                mobile: 'body',
                cell: (row) => <span className="text-sm">{row.organization?.name ?? '—'}</span>,
              },
              {
                key: 'documents',
                header: 'Документы',
                cell: (row) => {
                  const active = activeDocument(row.documents, today());
                  return active ? (
                    <Badge variant="secondary">{documentLabel(active)}</Badge>
                  ) : (
                    <Badge variant="destructive">нет действующего</Badge>
                  );
                },
              },
              {
                key: 'actions',
                header: '',
                mobile: 'aside',
                cell: (row) => (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Открыть"
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedId(row.id);
                    }}
                  >
                    <Pencil />
                  </Button>
                ),
              },
            ]}
          />

          {selected && wide && (
            <Card className="h-fit min-w-0 gap-0 py-0 xl:sticky xl:top-4">
              <div className="flex items-start gap-1 border-b px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="text-base font-semibold">{selected.fullName}</div>
                  <div className="text-xs text-muted-foreground">{selected.position}</div>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Закрыть панель"
                  onClick={() => setSelectedId(null)}
                >
                  <X />
                </Button>
              </div>
              <div className="space-y-3 px-5 py-4">{panelBody}</div>
              {/* Удаление — отдельно внизу, подальше от крестика */}
              <div className="border-t px-5 py-4">{deleteButton}</div>
            </Card>
          )}
        </div>
      )}

      <FormDialog
        open={creating}
        onOpenChange={setCreating}
        title="Новый представитель"
        onSubmit={submitNew}
        submitting={create.isPending}
      >
        <Field>
          <FieldLabel htmlFor="new-rep-name">ФИО</FieldLabel>
          <Input
            id="new-rep-name"
            value={newPerson.fullName}
            onChange={(e) => setNewPerson({ ...newPerson, fullName: e.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="new-rep-position">Должность</FieldLabel>
          <Input
            id="new-rep-position"
            value={newPerson.position}
            onChange={(e) => setNewPerson({ ...newPerson, position: e.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel>Организация</FieldLabel>
          <SimpleSelect
            value={newPerson.organizationId}
            onChange={(value) => setNewPerson({ ...newPerson, organizationId: value })}
            options={orgOptions}
            noneLabel="Без организации"
            aria-label="Организация представителя"
          />
        </Field>
      </FormDialog>

      <Dialog
        open={Boolean(selected) && !wide}
        onOpenChange={(open) => !open && setSelectedId(null)}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader className="flex-row items-start gap-1 pr-8 text-left">
            <div className="min-w-0 flex-1">
              <DialogTitle>{selected?.fullName}</DialogTitle>
              <DialogDescription>{selected?.position}</DialogDescription>
            </div>
          </DialogHeader>
          <div className="space-y-3">{panelBody}</div>
          <div className="border-t pt-4">{deleteButton}</div>
        </DialogContent>
      </Dialog>

      <Dialog open={documentOpen} onOpenChange={setDocumentOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingDocument ? 'Приказ или доверенность' : 'Новый приказ или доверенность'}
            </DialogTitle>
            {selected && (
              <DialogDescription>
                {selected.fullName}, {selected.position}
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="space-y-3">
            <Field>
              <FieldLabel>Вид документа</FieldLabel>
              <SimpleSelect
                value={documentForm.kind}
                onChange={(value) =>
                  setDocumentForm({
                    ...documentForm,
                    kind: (value as DocumentKind | null) ?? 'order',
                  })
                }
                options={DOCUMENT_KINDS.map((value) => ({
                  value,
                  label: DOCUMENT_KIND_LABELS[value],
                }))}
                aria-label="Вид документа"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="doc-number">Номер</FieldLabel>
              <Input
                id="doc-number"
                value={documentForm.number}
                onChange={(e) => setDocumentForm({ ...documentForm, number: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="doc-issued">Дата выдачи</FieldLabel>
                <Input
                  id="doc-issued"
                  type="date"
                  value={documentForm.issuedAt}
                  onChange={(e) => setDocumentForm({ ...documentForm, issuedAt: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="doc-from">Действует с</FieldLabel>
                <Input
                  id="doc-from"
                  type="date"
                  value={documentForm.validFrom}
                  onChange={(e) => setDocumentForm({ ...documentForm, validFrom: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="doc-to">Действует по</FieldLabel>
                <Input
                  id="doc-to"
                  type="date"
                  value={documentForm.validTo}
                  onChange={(e) => setDocumentForm({ ...documentForm, validTo: e.target.value })}
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="doc-note">Примечание</FieldLabel>
              <Input
                id="doc-note"
                value={documentForm.note}
                onChange={(e) => setDocumentForm({ ...documentForm, note: e.target.value })}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDocumentOpen(false)}>
              Отмена
            </Button>
            <Button
              onClick={submitDocument}
              disabled={addDocument.isPending || updateDocument.isPending}
            >
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
