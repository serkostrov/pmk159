import { PASSWORD_RESET_TTL_MINUTES, type PasswordForgot, passwordForgotSchema } from '@contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import type { z } from 'zod';
import { useForgotPassword } from '@/entities/session';
import { errorMessage } from '@/shared/api/http';
import { Button } from '@/shared/ui/button';
import { EmailInput } from '@/shared/ui/email-input';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { ArrowLeft, CheckCircle2 } from '@/shared/ui/icons';
import { AuthLayout } from './auth-layout';

/** «Забыли пароль?»: почта → письмо со ссылкой на новый пароль. */
export function ForgotPasswordPage() {
  const initial = (useLocation().state as { email?: string } | null)?.email ?? '';
  const send = useForgotPassword();
  const form = useForm<PasswordForgot, unknown, z.output<typeof passwordForgotSchema>>({
    resolver: zodResolver(passwordForgotSchema),
    defaultValues: { email: initial },
  });
  const onSubmit = form.handleSubmit((values) => send.mutate(values));
  const email = form.getValues('email');

  const back = (
    <Button variant="ghost" asChild className="mt-6 -ml-3">
      <Link to="/login" state={{ email }}>
        <ArrowLeft />
        Ко входу
      </Link>
    </Button>
  );

  if (send.isSuccess) {
    return (
      <AuthLayout
        title={
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-success" />
            Проверьте почту
          </span>
        }
        subtitle={`Если ${email} есть в АИД, на неё ушло письмо со ссылкой для нового пароля.`}
      >
        <div className="space-y-3 text-sm text-muted-foreground">
          <p>
            Ссылка действует {PASSWORD_RESET_TTL_MINUTES} минут и срабатывает один раз. Новый запрос
            отменяет прежнюю ссылку.
          </p>
          <p>
            Письма нет несколько минут — загляните в «Спам» или попросите администратора выдать
            временный пароль.
          </p>
        </div>
        <Button variant="outline" className="mt-6" onClick={() => send.reset()}>
          Отправить ещё раз
        </Button>
        <div>{back}</div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Восстановление пароля"
      subtitle="Укажите почту, с которой входите в АИД, — пришлём ссылку для нового пароля"
    >
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <Field data-invalid={!!form.formState.errors.email}>
            <FieldLabel htmlFor="email">Почта</FieldLabel>
            <EmailInput
              id="email"
              className="h-12 px-3.5 md:text-[15px]"
              autoFocus
              autoComplete="username"
              {...form.register('email', { onChange: () => send.reset() })}
            />
            <FieldError errors={[form.formState.errors.email]} />
          </Field>
          {send.isError && (
            <p className="text-sm text-destructive" role="alert">
              {errorMessage(send.error)}
            </p>
          )}
          <Button type="submit" size="lg" className="mt-1" disabled={send.isPending}>
            {send.isPending ? 'Отправляем…' : 'Отправить ссылку'}
          </Button>
        </FieldGroup>
      </form>
      {back}
    </AuthLayout>
  );
}
