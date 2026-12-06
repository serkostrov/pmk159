import { type LoginInput, loginSchema } from '@contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import type { z } from 'zod';
import { useLogin, useSession } from '@/entities/session';
import { errorMessage } from '@/shared/api/http';
import { Button } from '@/shared/ui/button';
import { EmailInput } from '@/shared/ui/email-input';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { PasswordInput } from '@/shared/ui/password-input';
import { AuthLayout } from './auth-layout';

export function LoginPage() {
  const session = useSession();
  const login = useLogin();
  const navigate = useNavigate();
  const state = useLocation().state as { from?: string; email?: string } | null;
  const from = state?.from ?? '/';
  const form = useForm<LoginInput, unknown, z.output<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: state?.email ?? '', password: '' },
  });

  if (session.data) return <Navigate to={from} replace />;

  const onSubmit = form.handleSubmit((values) =>
    login.mutate(values, {
      onSuccess: () => navigate(from, { replace: true }),
    }),
  );

  return (
    <AuthLayout title="Вход в АИД" subtitle="Учётную запись выдаёт администратор">
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <Field data-invalid={!!form.formState.errors.email}>
            <FieldLabel htmlFor="email">Почта</FieldLabel>
            <EmailInput
              id="email"
              className="h-12 px-3.5 md:text-[15px]"
              autoFocus
              autoComplete="username"
              {...form.register('email', { onChange: () => login.reset() })}
            />
            <FieldError errors={[form.formState.errors.email]} />
          </Field>
          <Field data-invalid={!!form.formState.errors.password}>
            <div className="flex items-baseline justify-between gap-2">
              <FieldLabel htmlFor="password">Пароль</FieldLabel>
              <Link
                to="/forgot-password"
                state={{ email: form.watch('email') }}
                className="text-sm text-primary hover:underline"
              >
                Забыли пароль?
              </Link>
            </div>
            <PasswordInput
              id="password"
              className="h-12 px-3.5 md:text-[15px]"
              autoComplete="current-password"
              {...form.register('password')}
            />
            <FieldError errors={[form.formState.errors.password]} />
          </Field>
          {login.isError && (
            <p className="text-sm text-destructive" role="alert">
              {errorMessage(login.error)}
            </p>
          )}
          <Button type="submit" size="lg" className="mt-1" disabled={login.isPending}>
            {login.isPending ? 'Входим…' : 'Войти'}
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  );
}
