// SPDX-License-Identifier: GPL-3.0-or-later
import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import type { MeDto } from '@teacher/shared';
import { api, ApiError, setCsrf, setUnauthorizedHandler } from './lib/api.ts';
import { useApp } from './lib/store.ts';
import { t } from './lib/i18n.ts';
import { Layout } from './components/Layout.tsx';
import { Loading } from './components/ui.tsx';
import { Toasts } from './components/Toasts.tsx';
import { LoginPage } from './pages/Login.tsx';
import { SetupPage } from './pages/Setup.tsx';
import { OnboardingProvider } from './onboarding/index.ts';

const Dashboard = lazy(() => import('./pages/Dashboard.tsx'));
const LessonHub = lazy(() => import('./pages/LessonHub.tsx'));
const Plans = lazy(() => import('./pages/Plans.tsx'));
const PlanEditor = lazy(() => import('./pages/PlanEditor.tsx'));
const Questions = lazy(() => import('./pages/Questions.tsx'));
const Exams = lazy(() => import('./pages/Exams.tsx'));
const ExamEditor = lazy(() => import('./pages/ExamEditor.tsx'));
const Worksheets = lazy(() => import('./pages/Worksheets.tsx'));
const WorksheetEditor = lazy(() => import('./pages/WorksheetEditor.tsx'));
const Slides = lazy(() => import('./pages/Slides.tsx'));
const SlideEditor = lazy(() => import('./pages/SlideEditor.tsx'));
const LibraryPage = lazy(() => import('./pages/Library.tsx'));
const Classes = lazy(() => import('./pages/Classes.tsx'));
const ClassDetail = lazy(() => import('./pages/ClassDetail.tsx'));
const CallBoard = lazy(() => import('./pages/CallBoard.tsx'));
const Catalog = lazy(() => import('./pages/Catalog.tsx'));
const Settings = lazy(() => import('./pages/Settings.tsx'));
const PrintPage = lazy(() => import('./pages/Print.tsx'));
const Guide = lazy(() => import('./onboarding/components.tsx'));

type Boot = 'loading' | 'setup' | 'login' | 'ready' | 'offline';

export function App() {
  const [boot, setBoot] = useState<Boot>('loading');
  const [needsToken, setNeedsToken] = useState(false);
  const setMe = useApp((s) => s.setMe);
  const setMode = useApp((s) => s.setMode);
  const setVersion = useApp((s) => s.setVersion);
  const me = useApp((s) => s.me);
  const loc = useLocation();

  const load = async () => {
    try {
      const st = await api.get<{ setup: boolean; mode: 'desktop' | 'server'; needsToken: boolean; version: string }>('/setup/status');
      setMode(st.mode);
      setVersion(st.version);
      setNeedsToken(st.needsToken);
      if (!st.setup) return setBoot('setup');
      try {
        const m = await api.get<MeDto>('/auth/me');
        setCsrf(m.csrfToken);
        setMe(m);
        setBoot('ready');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) setBoot('login');
        else throw e;
      }
    } catch {
      setBoot('offline');
    }
  };

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setMe(null);
      setBoot('login');
    });
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (boot === 'loading') return <Loading />;
  if (boot === 'offline')
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div>
          <div className="text-lg font-semibold">{t('Không kết nối được máy chủ HOLO Teacher')}</div>
          <button className="mt-4 rounded bg-brand-600 px-4 py-2 text-white" onClick={() => void load()}>
            {t('Thử lại')}
          </button>
        </div>
      </div>
    );
  if (boot === 'setup')
    return (
      <>
        <SetupPage needsToken={needsToken} onDone={() => setBoot('login')} />
        <Toasts />
      </>
    );
  if (boot === 'login' || !me)
    return (
      <>
        <LoginPage onLogin={() => void load()} />
        <Toasts />
      </>
    );

  // Trang in A4: không có menu
  if (loc.pathname.startsWith('/print/'))
    return (
      <OnboardingProvider>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/print/:kind/:id" element={<PrintPage />} />
          </Routes>
        </Suspense>
      </OnboardingProvider>
    );

  // Hướng dẫn / product tour (module độc lập, xem docs/onboarding.md)
  return (
    <OnboardingProvider>
      <Layout>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/lesson" element={<LessonHub />} />
            <Route path="/lesson/:id" element={<LessonHub />} />
            <Route path="/plans" element={<Plans />} />
            <Route path="/plans/:id" element={<PlanEditor />} />
            <Route path="/slides" element={<Slides />} />
            <Route path="/slides/:id" element={<SlideEditor />} />
            <Route path="/questions" element={<Questions />} />
            <Route path="/exams" element={<Exams />} />
            <Route path="/exams/:id" element={<ExamEditor />} />
            <Route path="/worksheets" element={<Worksheets />} />
            <Route path="/worksheets/:id" element={<WorksheetEditor />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/classes" element={<Classes />} />
            <Route path="/classes/:id" element={<ClassDetail />} />
            <Route path="/classes/:id/call" element={<CallBoard />} />
            <Route path="/catalog" element={<Catalog />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
      <Toasts />
    </OnboardingProvider>
  );
}
