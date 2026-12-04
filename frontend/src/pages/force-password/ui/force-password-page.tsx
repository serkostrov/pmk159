import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { sessionKey, useChangePassword } from '@/entities/session';
import { errorMessage } from '@/shared/api/http';
import { Button } from '@/shared/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Logo } from '@/shared/ui/logo';
import { PasswordInput } from '@/shared/ui/password-input';

/** Обязательная смена пароля при первом входе (пароль выдал администратор). */
export function ForcePasswordPage() {
  const changePassword = useChangePassword();
  const qc = useQueryClient();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    setError(null);
    if (!current) return setError('Введите текущий пароль');
    if (next.length < 8) return setError('Пароль — минимум 8 символов');
    if (next !== repeat) return setError('Пароли не совпадают');
    changePassword.mutate(
      { current, next },
      {
        onSuccess: () => {
          toast.success('Пароль изменён');
          qc.invalidateQueries({ queryKey: sessionKey });
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-6">
      <div className="w-full max-w-[420px]">
        <Logo subtitle={false} className="mb-10" />
        <h2 className="text-xl font-semibold tracking-tight">Смените пароль</h2>
        <p className="mt-1.5 mb-8 text-sm text-muted-foreground">
          Пароль вам выдал администратор. Придумайте собственный, чтобы продолжить работу.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          noValidate
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="force-current">Текущий пароль (от администратора)</FieldLabel>
              <PasswordInput
                id="force-current"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                autoFocus
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="force-next">Новый пароль</FieldLabel>
              <PasswordInput
                id="force-next"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="force-repeat">Повторите пароль</FieldLabel>
              <PasswordInput
                id="force-repeat"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
              />
            </Field>
            <Button
              type="submit"
              size="lg"
              disabled={!current || !next || !repeat || changePassword.isPending}
              className="w-full"
            >
              Сменить пароль и войти
            </Button>
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
          </FieldGroup>
        </form>
      </div>
    </div>
  );
}
