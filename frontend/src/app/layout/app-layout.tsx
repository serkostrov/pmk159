import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { useCurrentUser } from '@/entities/session';
import { ThemeToggle } from '@/features/theme-toggle';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog';
import {
  Badge,
  Building2,
  Domain,
  History,
  type IconComponent,
  Inventory,
  Menu,
  Rule,
  SidebarCollapse,
  SidebarExpand,
  Tune,
  UploadFile,
  Users,
  Verified,
} from '@/shared/ui/icons';
import { Logo, LogoMark } from '@/shared/ui/logo';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip';

type NavItem = { to: string; label: string; icon: IconComponent };
type NavGroup = { title: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    title: 'Работа',
    items: [
      { to: '/', label: 'Импорты', icon: UploadFile },
      { to: '/objects', label: 'Объекты', icon: Building2 },
    ],
  },
  {
    title: 'Справочники',
    items: [
      { to: '/organizations', label: 'Организации', icon: Domain },
      { to: '/representatives', label: 'Представители', icon: Badge },
      { to: '/quality', label: 'Документы качества', icon: Verified },
      { to: '/reference', label: 'Трансмет', icon: Inventory },
    ],
  },
  {
    title: 'Настройки',
    items: [
      { to: '/rules', label: 'Правила актов', icon: Rule },
      { to: '/profiles', label: 'Профили разметки', icon: Tune },
      { to: '/users', label: 'Пользователи', icon: Users },
      { to: '/audit', label: 'Журнал действий', icon: History },
    ],
  },
];

/**
 * Каркас: боковое меню на десктопе, шапка на узком экране. Инженер ПТО работает за
 * компьютером с широкими таблицами, поэтому основной вид — десктоп.
 */
export function AppLayout() {
  const user = useCurrentUser();
  const [menuOpen, setMenuOpen] = useState(false);
  // Компактное меню — только иконки: больше места широким таблицам и предпросмотру акта
  const [compact, setCompact] = useState(() => localStorage.getItem(COMPACT_KEY) === '1');
  const toggleCompact = () =>
    setCompact((value) => {
      localStorage.setItem(COMPACT_KEY, value ? '0' : '1');
      return !value;
    });

  // Прокручивается только блок контента: при смене страницы возвращаем его наверх
  const mainRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: реагируем только на смену пути
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  // Пока стоит mustChangePassword, доступ к приложению закрыт: сначала смена пароля
  if (user.mustChangePassword) return <Navigate to="/force-password" replace />;

  return (
    // Оболочка ровно в высоту экрана: меню неподвижно, прокручивается только <main>
    <div className="flex h-dvh overflow-hidden bg-background">
      {/* Меню — белый лист слева от серого полотна (в тёмной теме — тёмный) */}
      <div className="relative hidden shrink-0 md:flex">
        <aside
          className={cn(
            'flex flex-col overflow-x-hidden overflow-y-auto border-r border-sidebar-border bg-sidebar transition-[width] duration-200',
            compact ? 'w-[76px]' : 'w-64',
          )}
        >
          <Link
            to="/"
            aria-label="На главную"
            className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {compact ? (
              <LogoMark className="mx-auto mt-5 mb-4 size-9" />
            ) : (
              <Logo className="px-5 pt-5 pb-4" />
            )}
          </Link>
          <TooltipProvider delayDuration={200}>
            <NavGroups className="px-3 pb-4" compact={compact} />
          </TooltipProvider>
          <div
            className={cn(
              'mx-3 mt-auto mb-3 flex items-center gap-1 rounded-xl bg-muted/70 p-2',
              compact && 'flex-col',
            )}
          >
            <Link
              to="/account"
              title={compact ? `${user.fullName}\n${user.email}` : 'Профиль'}
              className="flex min-w-0 items-center gap-1 rounded-lg p-0.5 transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
              onClick={(e) => {
                if (compact) e.stopPropagation();
              }}
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-sm font-bold text-info shadow-raised">
                {initials(user.fullName)}
              </div>
              {!compact && (
                <div className="min-w-0 flex-1 px-1.5">
                  <div className="truncate text-sm font-semibold">{user.fullName}</div>
                  <div className="truncate text-xs text-muted-foreground">{user.email}</div>
                </div>
              )}
            </Link>
            <ThemeToggle />
          </div>
        </aside>
        {/* Кнопка на кромке меню: свернуть до иконок и обратно */}
        <button
          type="button"
          onClick={toggleCompact}
          aria-label={compact ? 'Развернуть меню' : 'Свернуть меню'}
          title={compact ? 'Развернуть меню' : 'Свернуть меню'}
          aria-pressed={compact}
          className="absolute top-7 -right-3.5 z-20 flex size-7 items-center justify-center rounded-full border border-sidebar-border bg-card text-muted-foreground shadow-raised transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {compact ? <SidebarExpand className="size-4" /> : <SidebarCollapse className="size-4" />}
        </button>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-1 border-b bg-sidebar px-4 py-2 md:hidden">
          <Link to="/" aria-label="На главную" className="mr-auto rounded-md">
            <Logo subtitle={false} className="[&_svg]:size-7" />
          </Link>
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Меню"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu className="size-6" />
          </Button>
        </header>
        {/* На телефоне меню открывается шторкой снизу (Dialog сам становится шторкой) */}
        <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
          <DialogContent className="md:hidden">
            <DialogTitle className="sr-only">Меню</DialogTitle>
            <DialogDescription className="sr-only">Разделы приложения</DialogDescription>
            <NavGroups onNavigate={() => setMenuOpen(false)} />
            <Link
              to="/account"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-3 rounded-xl bg-muted/70 p-2 transition-colors hover:bg-accent"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-sm font-bold text-info shadow-raised">
                {initials(user.fullName)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{user.fullName}</div>
                <div className="truncate text-xs text-muted-foreground">{user.email}</div>
              </div>
            </Link>
          </DialogContent>
        </Dialog>
        <main
          ref={mainRef}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 [scrollbar-gutter:stable] md:px-10 md:py-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}

const COMPACT_KEY = 'idmaster.sidebar-compact';

/** Разделы меню по группам: в боковом меню и в шторке на телефоне. */
function NavGroups({
  className,
  onNavigate,
  compact = false,
}: {
  className?: string;
  onNavigate?: () => void;
  /** Только иконки; подпись — во всплывающей подсказке */
  compact?: boolean;
}) {
  const { pathname } = useLocation();
  return (
    <nav className={cn('flex flex-col gap-4', compact && 'gap-2', className)}>
      {NAV.map((group) => (
        <div key={group.title} className="flex flex-col gap-0.5">
          {compact ? (
            <div className="mx-3 my-1.5 border-t border-sidebar-border" aria-hidden="true" />
          ) : (
            <div className="px-3 pt-2 pb-1 text-[11px] font-bold tracking-wider text-muted-foreground/70 uppercase">
              {group.title}
            </div>
          )}
          {group.items.map(({ to, label, icon: Icon }) => {
            // «Импорты» активен и внутри импорта, и на странице акта
            const isActive =
              to === '/'
                ? pathname === '/' || pathname.startsWith('/imports/')
                : pathname === to || pathname.startsWith(`${to}/`);
            const link = (
              <Link
                key={to}
                to={to}
                onClick={onNavigate}
                aria-label={compact ? label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'group/nav flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-accent hover:text-foreground',
                  compact && 'justify-center px-0',
                  isActive &&
                    'bg-sidebar-accent font-semibold text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                )}
              >
                {/* Активный пункт выделен цветом иконки, а не заливкой строки */}
                <Icon
                  className={cn('size-6 shrink-0', isActive && 'text-primary')}
                  weight={isActive ? 'fill' : 'regular'}
                />
                {!compact && label}
              </Link>
            );
            return compact ? (
              <Tooltip key={to}>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{label}</TooltipContent>
              </Tooltip>
            ) : (
              link
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Инициалы для кружка пользователя: «Раиль Хасанов» → «РХ». */
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}
