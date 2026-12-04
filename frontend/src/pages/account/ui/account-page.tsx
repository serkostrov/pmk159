import { ROLE_LABELS } from '@contracts';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  useChangeEmail,
  useChangePassword,
  useCurrentUser,
  useLogout,
  useLogoutOthers,
  useUpdateProfile,
} from '@/entities/session';
import { ThemeToggle } from '@/features/theme-toggle';
import { errorMessage } from '@/shared/api/http';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { EmailInput } from '@/shared/ui/email-input';
import { Field, FieldDescription, FieldLabel } from '@/shared/ui/field';
import { LogOut } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { PasswordInput } from '@/shared/ui/password-input';

/** Профиль: личные данные, почта, пароль, оформление, сеансы, выход. */
export function AccountPage() {
  const user = useCurrentUser();
  const logout = useLogout();
  const updateProfile = useUpdateProfile();
  const changeEmail = useChangeEmail();
  const changePassword = useChangePassword();
  const logoutOthers = useLogoutOthers();

  const [fullName, setFullName] = useState(user.fullName);
  const [newEmail, setNewEmail] = useState('');
  const [emailCurrent, setEmailCurrent] = useState('');
  const [curPass, setCurPass] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [repeatPass, setRepeatPass] = useState('');

  const saveName = () => {
    if (!fullName.trim() || fullName.trim() === user.fullName) return;
    updateProfile.mutate(
      { fullName: fullName.trim() },
      {
        onSuccess: () => toast.success('Имя сохранено'),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const submitEmail = () => {
    if (!newEmail.trim()) return toast.error('Введите новую почту');
    if (!emailCurrent) return toast.error('Введите текущий пароль');
    changeEmail.mutate(
      { email: newEmail.trim(), current: emailCurrent },
      {
        onSuccess: () => {
          toast.success('Почта изменена');
          setNewEmail('');
          setEmailCurrent('');
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const submitPassword = () => {
    if (nextPass.length < 8) return toast.error('Новый пароль — минимум 8 символов');
    if (nextPass !== repeatPass) return toast.error('Пароли не совпадают');
    changePassword.mutate(
      { current: curPass, next: nextPass },
      {
        onSuccess: () => {
          toast.success('Пароль изменён. Другие устройства вышли из системы.');
          setCurPass('');
          setNextPass('');
          setRepeatPass('');
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  // Выход — главная кнопка страницы: большая и красная, на широком экране справа в шапке
  const logoutButton = (className?: string) => (
    <Button
      variant="danger"
      size="lg"
      onClick={() => logout.mutate(undefined, { onError: (e) => toast.error(errorMessage(e)) })}
      disabled={logout.isPending}
      className={className}
    >
      <LogOut />
      Выйти из системы
    </Button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-card text-lg font-bold text-info shadow-raised">
            {initials(user.fullName)}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold">{user.fullName}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="truncate">{user.email}</span>
              <Badge variant={user.role === 'admin' ? 'violet' : 'secondary'}>
                {ROLE_LABELS[user.role]}
              </Badge>
            </div>
          </div>
        </div>
        {logoutButton('hidden sm:inline-flex')}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Личные данные</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field>
              <FieldLabel htmlFor="acct-name">ФИО</FieldLabel>
              <Input
                id="acct-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </Field>
            <Button
              onClick={saveName}
              disabled={
                !fullName.trim() || fullName.trim() === user.fullName || updateProfile.isPending
              }
            >
              Сохранить
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Почта для входа</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="acct-email">Новая почта</FieldLabel>
                <EmailInput
                  id="acct-email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder={user.email}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="acct-email-cur">Текущий пароль</FieldLabel>
                <PasswordInput
                  id="acct-email-cur"
                  value={emailCurrent}
                  onChange={(e) => setEmailCurrent(e.target.value)}
                />
              </Field>
            </div>
            <Button
              variant="outline"
              onClick={submitEmail}
              disabled={!newEmail.trim() || !emailCurrent || changeEmail.isPending}
            >
              Сменить почту
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Пароль</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field>
              <FieldLabel htmlFor="acct-pass-cur">Текущий пароль</FieldLabel>
              <PasswordInput
                id="acct-pass-cur"
                value={curPass}
                onChange={(e) => setCurPass(e.target.value)}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="acct-pass-next">Новый пароль</FieldLabel>
                <PasswordInput
                  id="acct-pass-next"
                  value={nextPass}
                  onChange={(e) => setNextPass(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="acct-pass-repeat">Повторите</FieldLabel>
                <PasswordInput
                  id="acct-pass-repeat"
                  value={repeatPass}
                  onChange={(e) => setRepeatPass(e.target.value)}
                />
              </Field>
            </div>
            <FieldDescription>
              После смены пароля остальные устройства выйдут из системы.
            </FieldDescription>
            <Button
              variant="outline"
              onClick={submitPassword}
              disabled={!curPass || nextPass.length < 8 || !repeatPass || changePassword.isPending}
            >
              Сменить пароль
            </Button>
          </CardContent>
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Оформление</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">Тема приложения</span>
              <ThemeToggle />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Сеансы</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Завершить вход на всех остальных устройствах, кроме этого.
              </p>
              <Button
                variant="outline"
                onClick={() =>
                  logoutOthers.mutate(undefined, {
                    onSuccess: () => toast.success('Другие устройства вышли из системы'),
                    onError: (error) => toast.error(errorMessage(error)),
                  })
                }
                disabled={logoutOthers.isPending}
              >
                Выйти на других устройствах
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* На телефоне выход — заметным красным блоком под карточками */}
      <div className="space-y-3 rounded-2xl border border-destructive/25 bg-destructive-soft p-4 sm:hidden">
        <div>
          <div className="font-semibold text-destructive">Выход из системы</div>
          <div className="text-sm text-muted-foreground">Завершить вход на этом устройстве</div>
        </div>
        {logoutButton('w-full')}
      </div>
    </div>
  );
}

/** Инициалы для аватара: «Иванов Иван» → «ИИ». */
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}
