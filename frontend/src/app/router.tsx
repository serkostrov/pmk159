import { type ComponentType, lazy, type ReactNode, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { useCurrentUser } from '@/entities/session';
import { ErrorPage } from '@/pages/error';
import { ForgotPasswordPage, LoginPage, ResetPasswordPage } from '@/pages/login';
import { NotFoundPage } from '@/pages/not-found';
import { PageLoader } from '@/shared/ui/page-loader';
import { AppLayout } from './layout/app-layout';
import { RequireAuth } from './layout/require-auth';

/** Страницы грузятся по требованию. */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy<ComponentType>(() => load().then((m) => ({ default: m[name] })));
}

const ImportsPage = page(() => import('@/pages/imports'), 'ImportsPage');
const ImportNewPage = page(() => import('@/pages/import-new'), 'ImportNewPage');
const ImportDetailsPage = page(() => import('@/pages/import-details'), 'ImportDetailsPage');
const ActPage = page(() => import('@/pages/act'), 'ActPage');
const ProfilesPage = page(() => import('@/pages/profiles'), 'ProfilesPage');
const RulesPage = page(() => import('@/pages/rules'), 'RulesPage');
const ObjectsPage = page(() => import('@/pages/objects'), 'ObjectsPage');
const ObjectPage = page(() => import('@/pages/objects'), 'ObjectPage');
const ObjectsImportPage = page(() => import('@/pages/objects'), 'ObjectsImportPage');
const OrganizationsPage = page(() => import('@/pages/organizations'), 'OrganizationsPage');
const OrganizationsImportPage = page(
  () => import('@/pages/organizations'),
  'OrganizationsImportPage',
);
const RepresentativesPage = page(() => import('@/pages/representatives'), 'RepresentativesPage');
const QualityPage = page(() => import('@/pages/quality'), 'QualityPage');
const ReferencePage = page(() => import('@/pages/reference'), 'ReferencePage');
const ReferenceImportPage = page(() => import('@/pages/reference'), 'ReferenceImportPage');
const AccountPage = page(() => import('@/pages/account'), 'AccountPage');
const UsersPage = page(() => import('@/pages/users'), 'UsersPage');
const AuditPage = page(() => import('@/pages/audit'), 'AuditPage');
const ForcePasswordPage = page(() => import('@/pages/force-password'), 'ForcePasswordPage');

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

/** Страница смены пароля без каркаса: если пароль уже сменён — уводим на главную. */
function ForcePasswordLayout() {
  const user = useCurrentUser();
  if (!user.mustChangePassword) return <Navigate to="/" replace />;
  return (
    <Lazy>
      <ForcePasswordPage />
    </Lazy>
  );
}

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage />, errorElement: <ErrorPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage />, errorElement: <ErrorPage /> },
  { path: '/reset-password', element: <ResetPasswordPage />, errorElement: <ErrorPage /> },
  {
    element: <RequireAuth>{null}</RequireAuth>,
    errorElement: <ErrorPage />,
    children: [{ path: '/force-password', element: <ForcePasswordLayout /> }],
  },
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
          // Главная — объекты: с них начинается работа (шапка, участники, загрузка КС-2)
          { index: true, element: <Navigate to="/objects" replace /> },
          {
            path: 'imports',
            element: (
              <Lazy>
                <ImportsPage />
              </Lazy>
            ),
          },
          {
            path: 'imports/new',
            element: (
              <Lazy>
                <ImportNewPage />
              </Lazy>
            ),
          },
          {
            path: 'imports/:id',
            element: (
              <Lazy>
                <ImportDetailsPage />
              </Lazy>
            ),
          },
          {
            path: 'imports/:importId/acts/:actId',
            element: (
              <Lazy>
                <ActPage />
              </Lazy>
            ),
          },
          {
            path: 'rules',
            element: (
              <Lazy>
                <RulesPage />
              </Lazy>
            ),
          },
          {
            path: 'profiles',
            element: (
              <Lazy>
                <ProfilesPage />
              </Lazy>
            ),
          },
          {
            path: 'objects',
            element: (
              <Lazy>
                <ObjectsPage />
              </Lazy>
            ),
          },
          {
            path: 'objects/import',
            element: (
              <Lazy>
                <ObjectsImportPage />
              </Lazy>
            ),
          },
          {
            path: 'objects/:id',
            element: (
              <Lazy>
                <ObjectPage />
              </Lazy>
            ),
          },
          {
            path: 'organizations',
            element: (
              <Lazy>
                <OrganizationsPage />
              </Lazy>
            ),
          },
          {
            path: 'organizations/import',
            element: (
              <Lazy>
                <OrganizationsImportPage />
              </Lazy>
            ),
          },
          {
            path: 'reference',
            element: (
              <Lazy>
                <ReferencePage />
              </Lazy>
            ),
          },
          {
            path: 'reference/import',
            element: (
              <Lazy>
                <ReferenceImportPage />
              </Lazy>
            ),
          },
          {
            path: 'quality',
            element: (
              <Lazy>
                <QualityPage />
              </Lazy>
            ),
          },
          {
            path: 'representatives',
            element: (
              <Lazy>
                <RepresentativesPage />
              </Lazy>
            ),
          },
          {
            path: 'account',
            element: (
              <Lazy>
                <AccountPage />
              </Lazy>
            ),
          },
          {
            path: 'users',
            element: (
              <Lazy>
                <UsersPage />
              </Lazy>
            ),
          },
          {
            path: 'audit',
            element: (
              <Lazy>
                <AuditPage />
              </Lazy>
            ),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
