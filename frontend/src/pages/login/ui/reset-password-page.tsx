import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { useResetPassword } from '@/entities/session';
import { errorMessage } from '@/shared/api/http';
import { Button } from '@/shared/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { PasswordInput } from '@/shared/ui/password-input';
import { AuthLayout } from './auth-layout';

const schema = z
  .object({
    password: z.string().min(8, 'Минимум 8 символов').max(200),
    repeat: z.string(),
  })
  .refine((v) => v.password === v.repeat, { message: 'Пароли не совпадают', path: ['repeat'] });
type Values = z.infer<typeof schema>;

/** Новый пароль по ссылке из письма «Забыли пароль?». */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const reset = useResetPassword();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', repeat: '' },
  });

  if (!token) {
    return (
      <AuthLayout
        title="Ссылка неполная"
        subtitle="Откройте ссылку из письма целиком или запросите новую."
      >
        <Button asChild size="lg">
          <Link to="/forgot-password">Запросить новую ссылку</Link>
        </Button>
      </AuthLayout>
    );
  }

  const onSubmit = form.handleSubmit(({ password }) =>
    reset.mutate(
      { token, password },
      {
        onSuccess: () => {
          toast.success('Пароль изменён — войдите с новым паролем');
          navigate('/login', { replace: true });
        },
      },
    ),
  );

  return (
    <AuthLayout
      title="Новый пароль"
      subtitle="Не короче 8 символов. Остальные устройства выйдут из АИД."
    >
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <Field data-invalid={!!form.formState.errors.password}>
            <FieldLabel htmlFor="password">Новый пароль</FieldLabel>
            <PasswordInput
              id="password"
              className="h-12 px-3.5 md:text-[15px]"
              autoFocus
              autoComplete="new-password"
              {...form.register('password', { onChange: () => reset.reset() })}
            />
            <FieldError errors={[form.formState.errors.password]} />
          </Field>
          <Field data-invalid={!!form.formState.errors.repeat}>
            <FieldLabel htmlFor="repeat">Повторите пароль</FieldLabel>
            <PasswordInput
              id="repeat"
              className="h-12 px-3.5 md:text-[15px]"
              autoComplete="new-password"
              {...form.register('repeat')}
            />
            <FieldError errors={[form.formState.errors.repeat]} />
          </Field>
          {reset.isError && (
            <div className="space-y-1 text-sm" role="alert">
              <p className="text-destructive">{errorMessage(reset.error)}</p>
              <Link to="/forgot-password" className="text-primary hover:underline">
                Запросить новую ссылку
              </Link>
            </div>
          )}
          <Button type="submit" size="lg" className="mt-1" disabled={reset.isPending}>
            {reset.isPending ? 'Сохраняем…' : 'Сохранить пароль'}
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  );
}
