import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useSession } from '@/entities/session';
import { PageLoader } from '@/shared/ui/page-loader';

/** Пускает только вошедших. Ролей нет (ТЗ). */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const session = useSession();
  const location = useLocation();

  if (session.isPending) {
    return (
      <div className="flex min-h-dvh">
        <PageLoader />
      </div>
    );
  }
  if (session.isError) {
    return <p className="p-6 text-destructive">Сервер недоступен. Обновите страницу позже.</p>;
  }
  if (!session.data) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  // children — каркас приложения; без него выводим вложенный маршрут напрямую (см. /force-password)
  return children ?? <Outlet />;
}
