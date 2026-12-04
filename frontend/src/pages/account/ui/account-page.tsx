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

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Профиль</h1>
        <p className="text-sm text-muted-foreground">Ваши данные, вход и оформление</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Личные данные</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field>
            <FieldLabel htmlFor="acct-name">ФИО</FieldLabel>
            <Input id="acct-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <div className="flex items-center gap-2">
            <Badge variant="info">{ROLE_LABELS[user.role]}</Badge>
            <span className="text-xs text-muted-foreground">Почта для входа — {user.email}</span>
          </div>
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
          <Field>
            <FieldLabel htmlFor="acct-email">Новая почта</FieldLabel>
            <EmailInput
              id="acct-email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="acct-email-cur">Текущий пароль</FieldLabel>
            <PasswordInput
              id="acct-email-cur"
              value={emailCurrent}
              onChange={(e) => setEmailCurrent(e.target.value)}
            />
            <FieldDescription>Для смены почты нужен текущий пароль.</FieldDescription>
          </Field>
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

      <Card>
        <CardHeader>
          <CardTitle>Оформление</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between">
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

      <Card>
        <CardContent className="flex items-center justify-between">
          <div>
            <div className="font-medium">Выйти</div>
            <div className="text-sm text-muted-foreground">Завершить вход на этом устройстве</div>
          </div>
          <Button
            variant="outline"
            onClick={() =>
              logout.mutate(undefined, { onError: (e) => toast.error(errorMessage(e)) })
            }
            disabled={logout.isPending}
          >
            <LogOut />
            Выйти
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
