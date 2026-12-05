import type { ImportProfileDto } from '@contracts';
import { COLUMN_ROLE_LABELS, COLUMN_ROLES, type ColumnRole, columnLetter } from '@core';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useDeleteProfile, useProfiles, useRenameProfile } from '@/entities/import-profile';
import { errorMessage } from '@/shared/api/http';
import { formatDateTime } from '@/shared/lib/format';
import { filterByQuery } from '@/shared/lib/search';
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
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Download, Pencil, Plus, Trash2 } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { ListSkeleton } from '@/shared/ui/skeletons';

const mappingText = (profile: ImportProfileDto) =>
  COLUMN_ROLES.filter((role) => profile.mapping[role] !== undefined)
    .map(
      (role) =>
        `${COLUMN_ROLE_LABELS[role]} — ${columnLetter(profile.mapping[role as ColumnRole] ?? 0)}`,
    )
    .join(', ');

const exportProfile = (profile: ImportProfileDto) => {
  const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${profile.name.replace(/[\\/:*?"<>|]/g, '-')}.json`;
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
};

/** Профили разметки: повторная загрузка файлов того же формата без правок. */
export function ProfilesPage() {
  const profiles = useProfiles();
  const rename = useRenameProfile();
  const remove = useDeleteProfile();
  const [editing, setEditing] = useState<ImportProfileDto | null>(null);
  const [name, setName] = useState('');

  const rows = profiles.data ?? [];
  const [q, setQ] = useState('');
  const shown = filterByQuery(rows, q, (row) => [row.name, row.sheetName]);

  const startRename = (profile: ImportProfileDto) => {
    setEditing(profile);
    setName(profile.name);
  };

  const submitRename = () => {
    if (!editing) return;
    rename.mutate(
      { id: editing.id, name: name.trim() },
      {
        onSuccess: () => {
          setEditing(null);
          toast.success('Профиль переименован');
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold">Профили разметки</h1>
          <p className="text-sm text-muted-foreground">
            Запомненная разметка колонок и строк. Применяется сама, когда шапка файла совпадает.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/imports">К импортам</Link>
        </Button>
        <Button asChild>
          <Link to="/imports/new">
            <Plus />
            Загрузить файл
          </Link>
        </Button>
      </div>

      <ListToolbar
        search={{ value: q, onChange: setQ, placeholder: 'Название профиля или лист' }}
        active={q ? 1 : 0}
        onReset={() => setQ('')}
      />

      {profiles.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <DataList
          rows={shown}
          rowKey={(row) => row.id}
          empty={
            q ? (
              <NothingFound onReset={() => setQ('')} />
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                  <div>
                    <div className="font-medium">Профилей пока нет</div>
                    <div className="text-sm text-muted-foreground">
                      Разметьте файл на экране загрузки и нажмите «Сохранить как профиль».
                    </div>
                  </div>
                  <Button asChild>
                    <Link to="/imports/new">
                      <Plus />
                      Загрузить смету или КС-2
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )
          }
          columns={[
            {
              key: 'name',
              header: 'Профиль',
              mobile: 'title',
              sortValue: (row) => row.name,
              cell: (row) => (
                <div className="min-w-0">
                  <div className="font-medium">{row.name}</div>
                  <div className="text-xs text-muted-foreground">
                    Лист «{row.sheetName}» · обновлён {formatDateTime(row.updatedAt)}
                  </div>
                </div>
              ),
            },
            {
              key: 'mapping',
              header: 'Колонки',
              mobile: 'body',
              cell: (row) => (
                <span className="text-xs text-muted-foreground">{mappingText(row)}</span>
              ),
            },
            {
              key: 'rows',
              header: 'Правки строк',
              sortValue: (row) => row.rowRules.length,
              cell: (row) => (
                <span className="text-muted-foreground">{row.rowRules.length || '—'}</span>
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
                    title="Скачать профиль"
                    onClick={() => exportProfile(row)}
                  >
                    <Download />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Переименовать"
                    onClick={() => startRename(row)}
                  >
                    <Pencil />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Удалить профиль"
                        disabled={remove.isPending}
                      >
                        <Trash2 />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Удалить профиль «{row.name}»?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Уже сохранённые импорты не изменятся, но автоматически размечать новые
                          файлы этого формата система перестанет.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Отмена</AlertDialogCancel>
                        <AlertDialogAction
                          variant="danger"
                          onClick={() =>
                            remove.mutate(row.id, {
                              onSuccess: () => toast.success('Профиль удалён'),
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

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Переименовать профиль</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="rename-profile">Название</Label>
            <Input
              id="rename-profile"
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitRename()}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Отмена
            </Button>
            <Button onClick={submitRename} disabled={!name.trim() || rename.isPending}>
              {rename.isPending ? 'Сохраняем…' : 'Сохранить'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
