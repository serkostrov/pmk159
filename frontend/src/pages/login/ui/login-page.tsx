import { type LoginInput, loginSchema } from '@contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router';
import type { z } from 'zod';
import { useLogin, useSession } from '@/entities/session';
import { ThemeToggle } from '@/features/theme-toggle';
import { errorMessage } from '@/shared/api/http';
import { Button } from '@/shared/ui/button';
import { EmailInput } from '@/shared/ui/email-input';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Logo } from '@/shared/ui/logo';
import { PasswordInput } from '@/shared/ui/password-input';
import { LoginIllustration } from './login-illustration';

export function LoginPage() {
  const session = useSession();
  const login = useLogin();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const form = useForm<LoginInput, unknown, z.output<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  if (session.data) return <Navigate to={from} replace />;

  const onSubmit = form.handleSubmit((values) =>
    login.mutate(values, {
      onSuccess: () => navigate(from, { replace: true }),
    }),
  );

  return (
    <div className="flex min-h-dvh bg-background">
      {/* Левая панель — только на широком экране */}
      <aside className="relative hidden w-[520px] shrink-0 flex-col items-center bg-[linear-gradient(160deg,var(--muted)_0%,var(--background)_55%,var(--primary-soft)_100%)] px-8 py-8 lg:flex">
        <Logo className="self-start" />
        <div className="my-auto flex flex-col items-center gap-3 text-center">
          <h1 className="text-3xl font-bold tracking-tight">С возвращением</h1>
          <p className="max-w-80 text-muted-foreground">
            Исполнительная документация из сметы и КС-2 — без ручного переноса
          </p>
          <LoginIllustration className="mt-4 w-full max-w-[460px]" />
        </div>
        <p className="text-xs text-muted-foreground">АОСР · журнал работ · реестр ИД</p>
      </aside>

      <main className="relative flex flex-1 items-center justify-center p-6">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-[420px]">
          <Logo subtitle={false} className="mb-10 lg:hidden" />
          <h2 className="text-xl font-semibold tracking-tight">Вход в ИД-Мастер</h2>
          <p className="mt-1.5 mb-8 text-sm text-muted-foreground">
            Учётную запись выдаёт администратор
          </p>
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
                <FieldLabel htmlFor="password">Пароль</FieldLabel>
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
        </div>
      </main>
    </div>
  );
}
