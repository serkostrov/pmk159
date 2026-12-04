import { ROLE_LABELS, ROLES, type UserCreate, type UserDto, type UserUpdate } from '@contracts';
import { useState } from 'react';
import { toast } from 'sonner';
import { useCurrentUser, useIsAdmin } from '@/entities/session';
import {
  useCreateUser,
  useDeleteUser,
  useResetPassword,
  useRestoreUser,
  useUpdateUser,
  useUsersPage,
} from '@/entities/user';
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
} from '@/shared/ui/alert-dialog';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { ArchiveRestore, Lock, Pencil, Plus, Trash2, Users } from '@/shared/ui/icons';
import { FilterSelect, ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { ListSkeleton } from '@/shared/ui/skeletons';
import { UserFormDialog } from './user-form-dialog';
import { UserPasswordDialog } from './user-password-dialog';

/** Пользователи: администратор заводит, выдаёт пароль, удаляет и восстанавливает. */
export function UsersPage() {
  const isAdmin = useIsAdmin();
  const me = useCurrentUser();
  const list = useListParams(['role', 'state'], { sort: 'fullName', dir: 'asc' });
  const users = useUsersPage(list.query);
  const create = useCreateUser();
  const update = useUpdateUser();
  const resetPassword = useResetPassword();
  const deleteUser = useDeleteUser();
  const restoreUser = useRestoreUser();

  const rows = users.data?.items ?? [];

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserDto | null>(null);
  const [resetting, setResetting] = useState<UserDto | null>(null);
  const [removing, setRemoving] = useState<UserDto | null>(null);

  const submit = (body: UserCreate | UserUpdate, target?: UserDto) => {
    const mutation = target ? update : create;
    mutation.mutate((target ? { id: target.id, body } : body) as never, {
      onSuccess: () => {
        toast.success(target ? 'Пользователь сохранён' : 'Пользователь создан');
        setEditing(null);
        setCreating(false);
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  const confirmRemove = () => {
    if (!removing) return;
    deleteUser.mutate(removing.id, {
      onSuccess: () => toast.success('Доступ отозван'),
      onError: (error) => toast.error(errorMessage(error)),
      onSettled: () => setRemoving(null),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold">Пользователи</h1>
          <p className="text-sm text-muted-foreground">
            Кто работает в ИД-Мастере.{' '}
            {isAdmin
              ? 'Администратор заводит записи и выдает пароли.'
              : 'Изменения доступны администратору.'}
          </p>
        </div>
        {isAdmin && (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            Новый пользователь
          </Button>
        )}
      </div>

      <ListToolbar
        search={{
          value: list.q,
          onChange: list.setQ,
          placeholder: 'Имя, почта',
          loading: users.isFetching && users.isPlaceholderData,
        }}
        filters={
          <>
            <FilterSelect
              label="Роль"
              value={list.filters.role}
              onChange={(v) => list.setFilter('role', v)}
              options={ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }))}
            />
            <FilterSelect
              label="Статус"
              value={list.filters.state}
              onChange={(v) => list.setFilter('state', v)}
              options={[
                { value: 'active', label: 'Активные' },
                { value: 'deleted', label: 'Отозван доступ' },
              ]}
            />
          </>
        }
        active={list.active}
        onReset={list.reset}
      />

      {users.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <DataList
          rows={rows}
          rowKey={(row) => row.id}
          breakpoint="lg"
          sort={list.sortProps}
          pagination={list.pageProps(users.data?.total ?? 0)}
          loading={users.isPlaceholderData}
          empty={
            list.active ? (
              <NothingFound onReset={list.reset} />
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                  <Users className="size-8 text-muted-foreground" />
                  <div>
                    <div className="font-medium">Пользователей пока нет</div>
                    <div className="text-sm text-muted-foreground">
                      Заведите первую запись, чтобы коллеги могли войти.
                    </div>
                  </div>
                  {isAdmin && (
                    <Button onClick={() => setCreating(true)}>
                      <Plus />
                      Новый пользователь
                    </Button>
                  )}
                </CardContent>
              </Card>
            )
          }
          columns={[
            {
              key: 'fullName',
              header: 'Пользователь',
              sortKey: 'fullName',
              // Колонка забирает остаток ширины, длинные ФИО и почта обрезаются многоточием
              className: 'w-full max-w-0',
              mobile: 'title',
              cell: (row) => (
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-sm font-bold text-info">
                    {(row.fullName || row.email)
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w[0]?.toUpperCase())
                      .join('')}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {row.fullName}
                      {row.id === me.id && (
                        <span className="ml-1.5 font-normal text-muted-foreground">(вы)</span>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{row.email}</div>
                  </div>
                </div>
              ),
            },
            {
              key: 'role',
              header: 'Роль',
              sortKey: 'role',
              mobile: 'aside',
              cell: (row) => (
                <div className="flex flex-wrap gap-1">
                  <Badge variant={row.role === 'admin' ? 'violet' : 'secondary'}>
                    {ROLE_LABELS[row.role]}
                  </Badge>
                  {row.deletedAt && <Badge variant="destructive">доступ отозван</Badge>}
                </div>
              ),
            },
            {
              key: 'lastLoginAt',
              header: 'Последний вход',
              sortKey: 'lastLoginAt',
              cell: (row) => (
                <span className={row.lastLoginAt ? undefined : 'text-muted-foreground'}>
                  {row.lastLoginAt ? formatDateTime(row.lastLoginAt) : 'не входил'}
                </span>
              ),
            },
            ...(isAdmin
              ? ([
                  {
                    key: 'actions',
                    header: '',
                    cell: (row: UserDto) => {
                      const actions = (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Новый пароль"
                            aria-label={`Новый пароль для ${row.fullName}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setResetting(row);
                            }}
                          >
                            <Lock />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Изменить"
                            aria-label={`Изменить ${row.fullName}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditing(row);
                            }}
                          >
                            <Pencil />
                          </Button>
                          {row.id !== me.id && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title={row.deletedAt ? 'Восстановить доступ' : 'Отозвать доступ'}
                              aria-label={
                                row.deletedAt
                                  ? `Восстановить доступ ${row.fullName}`
                                  : `Отозвать доступ ${row.fullName}`
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                if (row.deletedAt) {
                                  restoreUser.mutate(row.id, {
                                    onSuccess: () => toast.success('Доступ восстановлен'),
                                    onError: (error) => toast.error(errorMessage(error)),
                                  });
                                } else {
                                  setRemoving(row);
                                }
                              }}
                            >
                              {row.deletedAt ? <ArchiveRestore /> : <Trash2 />}
                            </Button>
                          )}
                        </div>
                      );
                      return actions;
                    },
                  },
                ] as const)
              : []),
          ]}
        />
      )}

      <UserFormDialog
        create={creating}
        edit={editing}
        submitting={editing ? update.isPending : create.isPending}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
        onSubmit={submit}
      />

      <UserPasswordDialog
        user={resetting}
        submitting={resetPassword.isPending}
        onOpenChange={(open) => {
          if (!open) setResetting(null);
        }}
        onSubmit={(password) => {
          if (!resetting) return;
          resetPassword.mutate(
            { id: resetting.id, password },
            {
              onSuccess: () => toast.success('Пароль обновлён'),
              onError: (error) => toast.error(errorMessage(error)),
              onSettled: () => setResetting(null),
            },
          );
        }}
      />

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Отозвать доступ</AlertDialogTitle>
            <AlertDialogDescription>
              {removing &&
                `«${removing.fullName}» не сможет войти в приложение. Учётная запись не удаляется — доступ можно восстановить позже.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRemove}>Отозвать доступ</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
