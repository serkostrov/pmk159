import type { QualityDocumentDto, QualityDocumentInput, QualityDocumentKind } from '@contracts';
import { QUALITY_DOCUMENT_KIND_LABELS, QUALITY_DOCUMENT_KINDS } from '@contracts';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  useAttachQualityPdf,
  useCreateQualityDocument,
  useDeleteQualityDocument,
  useQualityDocumentsPage,
  useUpdateQualityDocument,
} from '@/entities/quality';
import { apiUrl, errorMessage } from '@/shared/api/http';
import { formatDate, formatFileSize } from '@/shared/lib/format';
import { useListParams } from '@/shared/lib/use-list-params';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Field, FieldLabel } from '@/shared/ui/field';
import { FormDialog } from '@/shared/ui/form-dialog';
import { Download, FileText, Pencil, Plus, Trash2 } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { FilterSelect, ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { ListSkeleton } from '@/shared/ui/skeletons';
import { Textarea } from '@/shared/ui/textarea';

type FormState = {
  name: string;
  keywords: string;
  actText: string;
  kind: QualityDocumentKind;
  number: string;
  documentDate: string;
  validUntil: string;
  note: string;
};

const EMPTY: FormState = {
  name: '',
  keywords: '',
  actText: '',
  kind: 'certificate',
  number: '',
  documentDate: '',
  validUntil: '',
  note: '',
};

const toForm = (row: QualityDocumentDto): FormState => ({
  name: row.name,
  keywords: row.keywords.join(', '),
  actText: row.actText ?? '',
  kind: row.kind,
  number: row.number ?? '',
  documentDate: row.documentDate ?? '',
  validUntil: row.validUntil ?? '',
  note: row.note ?? '',
});

const KIND_OPTIONS = QUALITY_DOCUMENT_KINDS.map((value) => ({
  value,
  label: QUALITY_DOCUMENT_KIND_LABELS[value],
}));

const VALIDITY_OPTIONS = [
  { value: 'valid', label: 'Действует' },
  { value: 'expiring', label: 'Истекает за 30 дней' },
  { value: 'expired', label: 'Истёк' },
  { value: 'unlimited', label: 'Бессрочный' },
];

/** Срок действия: истёк — красный, истекает в ближайшие 30 дней — жёлтый. */
function ValidUntil({ value }: { value: string | null }) {
  if (!value) return <span className="text-muted-foreground">бессрочно</span>;
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  if (value < today) return <Badge variant="destructive">истёк {formatDate(value)}</Badge>;
  if (value <= soon) return <Badge variant="warning">до {formatDate(value)}</Badge>;
  return <span className="tabular-nums">{formatDate(value)}</span>;
}

/** Справочник документов качества: ключевые слова, реквизиты и PDF. */
export function QualityPage() {
  const list = useListParams(['kind', 'validity', 'pdf'], { sort: 'name' });
  const documents = useQualityDocumentsPage(list.query);
  const create = useCreateQualityDocument();
  const update = useUpdateQualityDocument();
  const remove = useDeleteQualityDocument();
  const attach = useAttachQualityPdf();
  const [params] = useSearchParams();
  const fileInput = useRef<HTMLInputElement>(null);

  const [editing, setEditing] = useState<QualityDocumentDto | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [pdf, setPdf] = useState<File | null>(null);

  useEffect(() => {
    const name = params.get('new');
    if (!name) return;
    setForm({ ...EMPTY, name, keywords: name });
    setEditing('new');
  }, [params]);

  const openNew = () => {
    setForm(EMPTY);
    setPdf(null);
    setEditing('new');
  };

  const openEdit = (row: QualityDocumentDto) => {
    setForm(toForm(row));
    setPdf(null);
    setEditing(row);
  };

  const submit = async () => {
    if (!editing) return;
    if (!form.name.trim()) {
      toast.error('Введите название документа');
      return;
    }
    const body: QualityDocumentInput = {
      name: form.name.trim(),
      keywords: form.keywords
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
      actText: form.actText.trim() || null,
      kind: form.kind,
      number: form.number.trim() || null,
      documentDate: form.documentDate || null,
      validUntil: form.validUntil || null,
      note: form.note.trim() || null,
    };
    try {
      const saved =
        editing === 'new'
          ? await create.mutateAsync(body)
          : await update.mutateAsync({ id: editing.id, body });
      if (pdf) await attach.mutateAsync({ id: saved.id, file: pdf });
      toast.success(editing === 'new' ? 'Документ добавлен' : 'Документ сохранён');
      setEditing(null);
      setPdf(null);
      if (fileInput.current) fileInput.current.value = '';
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold">Документы качества</h1>
          <p className="text-sm text-muted-foreground">
            Сертификаты, паспорта и декларации. Подбор материала — по ключевым словам, при
            нескольких кандидатах выбор делает инженер.
          </p>
        </div>
        <Button onClick={openNew}>
          <Plus />
          Добавить
        </Button>
      </div>

      <ListToolbar
        search={{
          value: list.q,
          onChange: list.setQ,
          placeholder: 'Название, номер, ключевое слово',
          loading: documents.isFetching && documents.isPlaceholderData,
        }}
        filters={
          <>
            <FilterSelect
              label="Вид"
              value={list.filters.kind}
              onChange={(v) => list.setFilter('kind', v)}
              options={KIND_OPTIONS}
            />
            <FilterSelect
              label="Срок"
              value={list.filters.validity}
              onChange={(v) => list.setFilter('validity', v)}
              options={VALIDITY_OPTIONS}
            />
            <FilterSelect
              label="PDF"
              value={list.filters.pdf}
              onChange={(v) => list.setFilter('pdf', v)}
              options={[
                { value: 'with', label: 'Приложен' },
                { value: 'without', label: 'Не приложен' },
              ]}
            />
          </>
        }
        active={list.active}
        onReset={list.reset}
      />

      {documents.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <DataList
          rows={documents.data?.items ?? []}
          rowKey={(row) => row.id}
          sort={list.sortProps}
          pagination={list.pageProps(documents.data?.total ?? 0)}
          loading={documents.isPlaceholderData}
          empty={
            list.active ? (
              <NothingFound onReset={list.reset} />
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                  <FileText className="size-8 text-muted-foreground" />
                  <div>
                    <div className="font-medium">Документов пока нет</div>
                    <div className="text-sm text-muted-foreground">
                      Добавьте сертификат или паспорт и укажите ключевые слова материала.
                    </div>
                  </div>
                  <Button onClick={openNew}>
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
              header: 'Документ',
              sortKey: 'name',
              mobile: 'title',
              cell: (row) => (
                <div className="min-w-0">
                  <div className="font-medium">{row.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {QUALITY_DOCUMENT_KIND_LABELS[row.kind]}
                    {row.number ? ` № ${row.number}` : ''}
                    {row.documentDate ? ` от ${formatDate(row.documentDate)}` : ''}
                  </div>
                </div>
              ),
            },
            {
              key: 'keywords',
              header: 'Ключевые слова',
              mobile: 'body',
              cell: (row) => (
                <div className="flex flex-wrap gap-1">
                  {row.keywords.map((keyword) => (
                    <Badge key={keyword} variant="outline">
                      {keyword}
                    </Badge>
                  ))}
                </div>
              ),
            },
            {
              key: 'validUntil',
              header: 'Действует до',
              sortKey: 'validUntil',
              cell: (row) => <ValidUntil value={row.validUntil} />,
            },
            {
              key: 'pdf',
              header: 'PDF',
              cell: (row) =>
                row.hasPdf ? (
                  <div className="flex items-center gap-1 text-xs">
                    <FileText className="size-4 text-muted-foreground" />
                    <span className="max-w-40 truncate">{row.pdfFileName}</span>
                    <span className="text-muted-foreground">
                      {row.pdfSize ? formatFileSize(row.pdfSize) : ''}
                    </span>
                  </div>
                ) : (
                  <span className="text-muted-foreground">не приложен</span>
                ),
            },
            {
              key: 'actions',
              header: '',
              mobile: 'aside',
              cell: (row) => (
                <div className="flex items-center gap-1">
                  {row.hasPdf && (
                    <Button variant="ghost" size="icon-sm" asChild title="Скачать PDF">
                      <a href={apiUrl(`/quality-documents/${row.id}/pdf`, { download: 1 })}>
                        <Download />
                      </a>
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Изменить"
                    onClick={() => openEdit(row)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Удалить"
                    onClick={() =>
                      remove.mutate(row.id, {
                        onSuccess: () => toast.success('Документ удалён'),
                        onError: (error) => toast.error(errorMessage(error)),
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      <FormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === 'new' ? 'Новый документ качества' : 'Документ качества'}
        onSubmit={submit}
        submitting={create.isPending || update.isPending || attach.isPending}
      >
        <Field>
          <FieldLabel htmlFor="quality-name">Название</FieldLabel>
          <Input
            id="quality-name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="quality-keywords">
            Ключевые слова через запятую — все должны встретиться
          </FieldLabel>
          <Input
            id="quality-keywords"
            value={form.keywords}
            onChange={(e) => setForm({ ...form, keywords: e.target.value })}
            placeholder="кабель силовой, ввгнг"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="quality-text">Как писать материал в п.3</FieldLabel>
          <Textarea
            id="quality-text"
            value={form.actText}
            onChange={(e) => setForm({ ...form, actText: e.target.value })}
            className="min-h-20"
            placeholder="Кабель … (сертификат соответствия № … от …)"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel>Вид документа</FieldLabel>
            <SimpleSelect
              value={form.kind}
              onChange={(value) =>
                setForm({ ...form, kind: (value as QualityDocumentKind | null) ?? 'other' })
              }
              options={QUALITY_DOCUMENT_KINDS.map((value) => ({
                value,
                label: QUALITY_DOCUMENT_KIND_LABELS[value],
              }))}
              aria-label="Вид документа"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="quality-number">Номер</FieldLabel>
            <Input
              id="quality-number"
              value={form.number}
              onChange={(e) => setForm({ ...form, number: e.target.value })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="quality-date">Дата документа</FieldLabel>
            <Input
              id="quality-date"
              type="date"
              value={form.documentDate}
              onChange={(e) => setForm({ ...form, documentDate: e.target.value })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="quality-until">Действует до</FieldLabel>
            <Input
              id="quality-until"
              type="date"
              value={form.validUntil}
              onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
            />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="quality-pdf">PDF</FieldLabel>
          <Input
            id="quality-pdf"
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setPdf(e.target.files?.[0] ?? null)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="quality-note">Примечание</FieldLabel>
          <Input
            id="quality-note"
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
          />
        </Field>
      </FormDialog>
    </div>
  );
}
