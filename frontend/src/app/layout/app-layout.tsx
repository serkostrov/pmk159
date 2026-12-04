import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useCurrentUser, useLogout } from '@/entities/session';
import { ThemeToggle } from '@/features/theme-toggle';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import {
  BookOpen,
  Building2,
  FileSpreadsheet,
  FileText,
  type IconComponent,
  LogOut,
  Users,
} from '@/shared/ui/icons';
import { Logo } from '@/shared/ui/logo';

type NavItem = { to: string; label: string; icon: IconComponent };

const NAV: NavItem[] = [
  { to: '/', label: 'Импорты', icon: FileSpreadsheet },
  { to: '/rules', label: 'Правила актов', icon: BookOpen },
  { to: '/profiles', label: 'Профили разметки', icon: BookOpen },
  { to: '/objects', label: 'Объекты', icon: Building2 },
  { to: '/organizations', label: 'Организации', icon: Building2 },
  { to: '/representatives', label: 'Представители', icon: Users },
  { to: '/quality', label: 'Документы качества', icon: FileText },
  { to: '/reference', label: 'Трансмет', icon: BookOpen },
];

/**
 * Каркас: боковое меню на десктопе, шапка на узком экране. Инженер ПТО работает за
 * компьютером с широкими таблицами, поэтому основной вид — десктоп.
 */
export function AppLayout() {
  const user = useCurrentUser();
  const logout = useLogout();

  // Прокручивается только блок контента: при смене страницы возвращаем его наверх
  const mainRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: реагируем только на смену пути
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    // Оболочка ровно в высоту экрана: меню неподвижно, прокручивается только <main>
    <div className="flex h-dvh overflow-hidden bg-muted/30">
      {/* Меню всегда тёмное: класс dark включает внутри него токены тёмной темы */}
      <aside className="dark hidden w-60 shrink-0 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar text-foreground md:flex">
        <Link
          to="/"
          aria-label="На главную"
          className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Logo className="px-4 py-4" />
        </Link>
        <nav className="flex flex-col gap-1 px-2">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground/80 transition-colors hover:bg-muted hover:text-foreground',
                  isActive &&
                    'bg-accent font-medium text-accent-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-0.75 before:rounded-full before:bg-primary hover:bg-accent hover:text-accent-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="size-[18px]" weight={isActive ? 'fill' : 'regular'} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-1 border-t px-2 py-2">
          <div className="min-w-0 flex-1 px-3 py-2">
            <div className="truncate text-sm font-medium">{user.fullName}</div>
            <div className="truncate text-xs text-muted-foreground">{user.email}</div>
          </div>
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Выйти"
            title="Выйти"
            onClick={() => logout.mutate()}
          >
            <LogOut />
          </Button>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-1 border-b bg-background px-4 py-2 md:hidden">
          <Link to="/" aria-label="На главную" className="mr-auto rounded-md">
            <Logo subtitle={false} className="[&_svg]:size-7" />
          </Link>
          <ThemeToggle />
          <Button variant="ghost" size="icon" aria-label="Выйти" onClick={() => logout.mutate()}>
            <LogOut />
          </Button>
        </header>
        <main
          ref={mainRef}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 [scrollbar-gutter:stable] md:p-6"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
