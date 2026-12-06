import type { ReactNode } from 'react';
import { ThemeToggle } from '@/features/theme-toggle';
import { Logo } from '@/shared/ui/logo';
import { LoginIllustration } from './login-illustration';

/** Каркас страниц без входа: вход, «Забыли пароль?», новый пароль по ссылке. */
export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: ReactNode;
  subtitle: ReactNode;
  children: ReactNode;
}) {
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
          <Logo className="mb-10 lg:hidden" />
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-1.5 mb-8 text-sm text-muted-foreground">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
