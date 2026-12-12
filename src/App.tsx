import { retryImport } from '@/lib/chunkReload';
import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, createHashRouter, Navigate, RouterProvider } from 'react-router-dom';
import { AppProvider, useApp } from './app/AppContext';
import { Layout } from './app/Layout';
import { Spinner, UiProvider } from './components/ui';
import { config, cloudEnabled } from './lib/config';
import Home from './pages/Home';

const RidesList = lazy(retryImport(() => import('./pages/rides/RidesList')));
const RideNew = lazy(retryImport(() => import('./pages/rides/RideNew')));
const RideEdit = lazy(retryImport(() => import('./pages/rides/RideEdit')));
const RideDetail = lazy(retryImport(() => import('./pages/rides/RideDetail')));
const GpxImport = lazy(retryImport(() => import('./pages/rides/GpxImport')));
const Journal = lazy(retryImport(() => import('./pages/Journal')));
const Routes = lazy(retryImport(() => import('./pages/Routes')));
const Statistics = lazy(retryImport(() => import('./pages/Statistics')));
const Achievements = lazy(retryImport(() => import('./pages/Achievements')));
const Settings = lazy(retryImport(() => import('./pages/Settings')));
const SharePage = lazy(retryImport(() => import('./pages/SharePage')));
const Login = lazy(retryImport(() => import('./pages/Login')));

const S = (el: ReactNode) => <Suspense fallback={<Spinner />}>{el}</Suspense>;

/** 雲端模式需要登入；本機模式直接使用 */
function RequireAuth({ children }: { children: ReactNode }) {
  const { authReady, session } = useApp();
  if (!cloudEnabled()) return <>{children}</>;
  if (!authReady) return <div className="grid min-h-screen place-items-center"><Spinner /></div>;
  if (!session) return S(<Login />);
  return <>{children}</>;
}

const routes = [
  { path: '/share/:token', element: S(<SharePage />) },
  {
    path: '/',
    element: <RequireAuth><Layout /></RequireAuth>,
    children: [
      { index: true, element: <Home /> },
      { path: 'rides', element: S(<RidesList />) },
      { path: 'rides/new', element: S(<RideNew />) },
      { path: 'rides/import', element: S(<GpxImport />) },
      { path: 'rides/:id', element: S(<RideDetail />) },
      { path: 'rides/:id/edit', element: S(<RideEdit />) },
      { path: 'journal', element: S(<Journal />) },
      { path: 'routes', element: S(<Routes />) },
      { path: 'stats', element: S(<Statistics />) },
      { path: 'achievements', element: S(<Achievements />) },
      { path: 'settings', element: S(<Settings />) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];

const router = config.router === 'hash' ? createHashRouter(routes) : createBrowserRouter(routes, { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });

export default function App() {
  return (
    <AppProvider>
      <UiProvider>
        <RouterProvider router={router} />
      </UiProvider>
    </AppProvider>
  );
}
