import { type ComponentType, lazy, type ReactNode, Suspense } from 'react';
import { createBrowserRouter } from 'react-router';
import { ErrorPage } from '@/pages/error';
import { LoginPage } from '@/pages/login';
import { NotFoundPage } from '@/pages/not-found';
import { PageLoader } from '@/shared/ui/page-loader';
import { AppLayout } from './layout/app-layout';
import { RequireAuth } from './layout/require-auth';

/** Страницы грузятся по требованию. */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy<ComponentType>(() => load().then((m) => ({ default: m[name] })));
}

const ObjectsPage = page(() => import('@/pages/objects'), 'ObjectsPage');

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage />, errorElement: <ErrorPage /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    errorElement: <ErrorPage />,
    children: [
      {
        // Ошибка внутри страницы не роняет меню: показываем её в области контента
        errorElement: <ErrorPage />,
        children: [
          {
            index: true,
            element: (
              <Lazy>
                <ObjectsPage />
              </Lazy>
            ),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
