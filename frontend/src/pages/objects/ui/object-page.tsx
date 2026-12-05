import type { ObjectInput, RepresentativeRole } from '@contracts';
import { REPRESENTATIVE_ROLE_LABELS, REPRESENTATIVE_ROLES } from '@contracts';
import { activeDocument, documentLabel } from '@core';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  useDeleteObject,
  useObject,
  useSetObjectRepresentatives,
  useUpdateObject,
} from '@/entities/object';
import { useOrganizations } from '@/entities/organization';
import { useRepresentatives } from '@/entities/representative';
import { errorMessage } from '@/shared/api/http';
import { formatDate, plural } from '@/shared/lib/format';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Field, FieldLabel } from '@/shared/ui/field';
import {
  ArrowLeft,
  Building2,
  FileSpreadsheet,
  Pencil,
  Plus,
  Trash2,
  TriangleAlertIcon,
  Users,
} from '@/shared/ui/icons';
import { PageLoader } from '@/shared/ui/page-loader';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { InstitutionTypeBadge } from './institution-type-badge';
import { ObjectFormDialog } from './object-form-dialog';

const today = () => new Date().toISOString().slice(0, 10);

/** Карточка объекта: договор, организации, представители и привязанные импорты. */
export function ObjectPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const object = useObject(id);
  const organizations = useOrganizations();
  const representatives = useRepresentatives();
  const update = useUpdateObject();
  const remove = useDeleteObject();
  const setAssignments = useSetObjectRepresentatives();

  const [editing, setEditing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [roles, setRoles] = useState<Partial<Record<RepresentativeRole, string | null>>>({});

  const data = object.data;

  useEffect(() => {
    if (!assigning) return;
    const next: Partial<Record<RepresentativeRole, string | null>> = {};
    for (const role of REPRESENTATIVE_ROLES) next[role] = null;
    for (const assignment of data?.representatives ?? [])
      next[assignment.role] = assignment.representative.id;
    setRoles(next);
  }, [assigning, data?.representatives]);

  if (object.isPending) return <PageLoader />;
  if (object.isError || !data) {
    return (
      <div className="space-y-3">
        <Button variant="outline" onClick={() => navigate('/objects')}>
          <ArrowLeft />К объектам
        </Button>
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {object.isError ? errorMessage(object.error) : 'Объект не найден'}
          </CardContent>
        </Card>
      </div>
    );
  }

  const submit = (body: ObjectInput) => {
    if (!body.name.trim()) {
      toast.error('Введите наименование объекта');
      return;
    }
    update.mutate(
      { id, body },
      {
        onSuccess: () => {
          toast.success('Карточка объекта сохранена');
          setEditing(false);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const saveAssignments = () => {
    const assignments = REPRESENTATIVE_ROLES.flatMap((role, sort) => {
      const representativeId = roles[role];
      return representativeId ? [{ role, representativeId, sort }] : [];
    });
    setAssignments.mutate(
      { id, body: { assignments } },
      {
        onSuccess: () => {
          toast.success('Представители назначены');
          setAssigning(false);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const repOptions = (representatives.data ?? []).map((rep) => ({
    value: rep.id,
    label: `${rep.fullName} — ${rep.position}`,
  }));

  const orgRow = (label: string, org: { id: string; name: string; inn: string | null } | null) => (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b py-2 last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-right text-sm">
        {org ? (
          <>
            {org.name}
            {org.inn && <span className="text-muted-foreground"> · ИНН {org.inn}</span>}
          </>
        ) : (
          <span className="text-muted-foreground">не выбрана</span>
        )}
      </span>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-2">
        <Button variant="outline" size="icon" asChild title="К объектам">
          <Link to="/objects">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{data.name}</h1>
            {data.institutionType && <InstitutionTypeBadge type={data.institutionType} />}
          </div>
          <p className="text-sm text-muted-foreground">{data.address ?? 'Адрес не указан'}</p>
        </div>
        <Button variant="outline" onClick={() => setEditing(true)}>
          <Pencil />
          Изменить
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon" title="Удалить объект">
              <Trash2 />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Удалить объект «{data.name}»?</AlertDialogTitle>
              <AlertDialogDescription>
                Импорты и акты останутся, но потеряют привязку к объекту.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction
                variant="danger"
                onClick={() =>
                  remove.mutate(id, {
                    onSuccess: () => {
                      toast.success('Объект удалён');
                      navigate('/objects');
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
      </div>

      {data.warnings.length > 0 && (
        <Card className="border-warning/40 bg-warning-soft/60">
          <CardContent className="flex gap-3 py-3">
            <TriangleAlertIcon className="mt-0.5 size-5 shrink-0 text-warning" />
            <ul className="space-y-1 text-sm">
              {data.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Договор</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <div>
              {data.contractType}
              {data.contractNumber ? ` № ${data.contractNumber}` : ''}
            </div>
            <div className="text-muted-foreground">
              {data.contractDate ? `от ${formatDate(data.contractDate)}` : 'Дата не заполнена'}
            </div>
            <div className="text-muted-foreground">
              {data.copies} экз. · доп. сведения: {data.additionalInfo}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="size-4" />
              Организации
            </CardTitle>
          </CardHeader>
          <CardContent>
            {orgRow('Застройщик', data.customer)}
            {orgRow('Строительство', data.generalContractor)}
            {orgRow('Выполнило работы', data.contractor)}
            {orgRow('Проектировщик', data.designer)}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4" />
            Представители
          </CardTitle>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/representatives">
                <Plus />
                Справочник
              </Link>
            </Button>
            <Button size="sm" onClick={() => setAssigning(true)}>
              Назначить
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {data.representatives.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Представители не назначены. Добавьте их в справочнике и назначьте на роли.
            </p>
          ) : (
            <div className="space-y-3">
              {REPRESENTATIVE_ROLES.map((role) => {
                const assignment = data.representatives.find((a) => a.role === role);
                if (!assignment) return null;
                const docs = assignment.representative.documents;
                const active = activeDocument(docs, today());
                return (
                  // Строка ведёт на карточку представителя: там приказы и доверенности
                  <div
                    key={role}
                    className="relative -mx-3 flex flex-wrap items-start justify-between gap-2 rounded-xl border-b px-3 py-2 transition-colors last:border-0 hover:bg-accent/70"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-muted-foreground">
                        {REPRESENTATIVE_ROLE_LABELS[role]}
                      </div>
                      <Link
                        to={`/representatives?id=${assignment.representative.id}`}
                        className="font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/40"
                      >
                        {assignment.representative.fullName}
                      </Link>
                      <div className="text-sm text-muted-foreground">
                        {assignment.representative.position}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 text-right text-xs">
                      {active ? (
                        <Badge variant="secondary">{documentLabel(active)}</Badge>
                      ) : (
                        <>
                          <Badge variant="destructive">Нет действующего документа</Badge>
                          <Button size="sm" variant="outline" className="relative z-10" asChild>
                            <Link
                              to={`/representatives?id=${assignment.representative.id}&document=new`}
                            >
                              <Plus />
                              Добавить приказ или доверенность
                            </Link>
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="size-4" />
            Импорты объекта
          </CardTitle>
          <Button size="sm" className="ml-auto" asChild>
            {/* Экран загрузки откроется с этим объектом: шапка актов и дата договора — сразу */}
            <Link to={`/imports/new?objectId=${data.id}`}>
              <Plus />
              Загрузить КС-2
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {data.imports.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Импортов пока нет. Загрузите КС-2 или смету — они сразу привяжутся к этому объекту.
            </p>
          ) : (
            <div className="space-y-2">
              {data.imports.map((item) => (
                <Link
                  key={item.id}
                  to={`/imports/${item.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm transition-colors hover:bg-muted/50"
                >
                  <span className="min-w-0 truncate">{item.fileName}</span>
                  <span className="text-xs text-muted-foreground">
                    {item.actsCount} {plural(item.actsCount, 'акт', 'акта', 'актов')} ·{' '}
                    {formatDate(item.createdAt)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ObjectFormDialog
        open={editing}
        onOpenChange={setEditing}
        organizations={organizations.data ?? []}
        initial={data}
        submitting={update.isPending}
        onSubmit={submit}
      />

      <Dialog open={assigning} onOpenChange={setAssigning}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Представители по ролям</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {REPRESENTATIVE_ROLES.map((role) => (
              <Field key={role}>
                <FieldLabel>{REPRESENTATIVE_ROLE_LABELS[role]}</FieldLabel>
                <SimpleSelect
                  value={roles[role] ?? null}
                  onChange={(value) => setRoles((prev) => ({ ...prev, [role]: value }))}
                  options={repOptions}
                  noneLabel="Не назначен"
                  placeholder="Не назначен"
                  aria-label={REPRESENTATIVE_ROLE_LABELS[role]}
                />
              </Field>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssigning(false)}>
              Отмена
            </Button>
            <Button onClick={saveAssignments} disabled={setAssignments.isPending}>
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
