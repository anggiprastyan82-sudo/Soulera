import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, LogOut, RefreshCw } from 'lucide-react';
import { AuthProvider, useAuth, UserContextResult } from './context/AuthContext';
import { auth } from './lib/firebase';
import { readPendingWebsiteDraft } from './lib/draftStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/Toast';
import { OfflineIndicator } from './components/PWAInstall';
import { LandingPage } from './components/LandingPage';
import { AuthPage } from './components/AuthPage';
import { OnboardingPage } from './components/OnboardingPage';
import { MerchantLayout } from './components/dashboard/MerchantLayout';
import { AdminLayout } from './components/admin/AdminLayout';
import { PublicStorefront } from './components/PublicStorefront';

type AppRoute =
  | { view: 'landing' }
  | { view: 'auth'; mode: 'login' | 'register' }
  | { view: 'onboarding' }
  | { view: 'dashboard'; tab?: 'overview' | 'website' }
  | { view: 'admin'; tab: 'overview' | 'packages' }
  | { view: 'storefront'; slug: string };

function isProtectedView(v: AppRoute['view']): boolean {
  return v === 'dashboard' || v === 'onboarding' || v === 'admin';
}

function parseLocation(): AppRoute {
  const path = window.location.pathname;
  if (path.startsWith('/s/')) {
    const slug = path.replace('/s/', '').split('/')[0];
    if (slug) return { view: 'storefront', slug };
  }
  if (path === '/admin/packages') return { view: 'admin', tab: 'packages' };
  if (path.startsWith('/admin')) return { view: 'admin', tab: 'overview' };
  if (path === '/login') return { view: 'auth', mode: 'login' };
  if (path === '/register') return { view: 'auth', mode: 'register' };
  if (path === '/onboarding') return { view: 'onboarding' };
  if (path === '/dashboard/website') return { view: 'dashboard', tab: 'website' };
  if (path.startsWith('/dashboard')) return { view: 'dashboard', tab: 'overview' };
  return { view: 'landing' };
}

function AppRouter() {
  const {
    authReady,
    profileLoading,
    authError,
    firebaseUser,
    workspace,
    isSuperAdmin,
    refreshUserData,
    logout,
  } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => parseLocation());
  const [retrying, setRetrying] = useState(false);

  const navigate = useCallback((next: AppRoute, urlPath: string, replace = false) => {
    if (replace) {
      window.history.replaceState({}, '', urlPath);
    } else if (window.location.pathname !== urlPath) {
      window.history.pushState({}, '', urlPath);
    }
    setRoute(next);
    window.scrollTo(0, 0);
  }, []);

  const handleAfterLogout = useCallback(() => {
    window.history.replaceState({ loggedOut: true }, '', '/');
    setRoute({ view: 'landing' });
    window.scrollTo(0, 0);
  }, []);

  const routeAfterAuth = useCallback(
    (res: UserContextResult, requested?: AppRoute) => {
      if (res.suspended) {
        navigate({ view: 'auth', mode: 'login' }, '/login', true);
        return;
      }
      if (requested?.view === 'admin' && res.isSuperAdmin) {
        navigate(requested, requested.tab === 'packages' ? '/admin/packages' : '/admin', true);
        return;
      }
      if (res.isSuperAdmin && !res.workspace) {
        navigate({ view: 'admin', tab: 'overview' }, '/admin', true);
        return;
      }
      if (res.isSuperAdmin && requested?.view !== 'dashboard') {
        navigate({ view: 'admin', tab: 'overview' }, '/admin', true);
        return;
      }
      if (!res.workspace) {
        navigate({ view: 'onboarding' }, '/onboarding', true);
        return;
      }
      const wantsWebsite =
        (requested?.view === 'dashboard' && requested.tab === 'website') || Boolean(readPendingWebsiteDraft());
      if (wantsWebsite) {
        navigate({ view: 'dashboard', tab: 'website' }, '/dashboard/website', true);
      } else {
        navigate({ view: 'dashboard', tab: 'overview' }, '/dashboard', true);
      }
    },
    [navigate]
  );

  // Sync URL cleanly on back/forward and prevent accessing protected routes after logout (including bfcache)
  useEffect(() => {
    const syncAndGuard = () => {
      const next = parseLocation();
      if (!auth.currentUser && isProtectedView(next.view)) {
        window.history.replaceState({ loggedOut: true }, '', '/login');
        setRoute({ view: 'auth', mode: 'login' });
        return;
      }
      setRoute(next);
    };

    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        syncAndGuard();
      }
    };

    window.addEventListener('popstate', syncAndGuard);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('popstate', syncAndGuard);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  // Keep browser URL synchronized when auth guard redirects a logged-in user out of /login or /register
  useEffect(() => {
    if (!authReady || profileLoading || !firebaseUser) return;
    if (route.view === 'auth') {
      routeAfterAuth({ profile: null, workspace, isSuperAdmin, suspended: false });
    } else if (route.view === 'admin' && !isSuperAdmin) {
      if (workspace) {
        navigate({ view: 'dashboard', tab: 'overview' }, '/dashboard', true);
      } else {
        navigate({ view: 'onboarding' }, '/onboarding', true);
      }
    } else if (route.view === 'onboarding' && workspace) {
      navigate({ view: 'dashboard', tab: 'overview' }, '/dashboard', true);
    } else if (route.view === 'dashboard' && !workspace && !isSuperAdmin) {
      navigate({ view: 'onboarding' }, '/onboarding', true);
    }
  }, [authReady, profileLoading, firebaseUser, workspace, isSuperAdmin, route.view, navigate, routeAfterAuth]);

  const handleRetryProfile = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await refreshUserData();
    } catch {
      // authError stays displayed for user
    } finally {
      setRetrying(false);
    }
  };

  if (!authReady || (firebaseUser && profileLoading && isProtectedView(route.view) && !workspace && !isSuperAdmin)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 mx-auto border-2 border-[#0D4A35] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium text-[#4A5D54]">Memuat SOULERA...</p>
        </div>
      </div>
    );
  }

  // Error recovery screen instead of infinite spinner when profile failed to load
  if (firebaseUser && authError && !workspace && !isSuperAdmin && route.view !== 'landing' && route.view !== 'storefront') {
    return (
      <div className="min-h-screen bg-[#F6F8F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DCE3DF] rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[#0B2B20]">Gagal Memuat Akun</h1>
            <p className="text-xs text-[#4A5D54] leading-relaxed">{authError}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={retrying}
              onClick={handleRetryProfile}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
              {retrying ? 'Memuat...' : 'Coba Lagi'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                handleAfterLogout();
              }}
              className="flex-1 py-2.5 px-4 rounded-xl border border-[#DCE3DF] text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (route.view === 'storefront') {
    return (
      <PublicStorefront
        slug={route.slug}
        onBackHome={() => navigate({ view: 'landing' }, '/')}
      />
    );
  }

  if (route.view === 'auth') {
    if (firebaseUser) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-white">
          <div className="text-center space-y-3">
            <div className="w-9 h-9 mx-auto border-2 border-[#0D4A35] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium text-[#4A5D54]">Mengalihkan ke dashboard...</p>
          </div>
        </div>
      );
    }
    return (
      <AuthPage
        initialMode={route.mode}
        onBack={() => navigate({ view: 'landing' }, '/')}
        onSuccess={(res) => routeAfterAuth(res)}
      />
    );
  }

  if (route.view === 'admin') {
    if (!firebaseUser) {
      return (
        <AuthPage
          initialMode="login"
          onBack={() => navigate({ view: 'landing' }, '/')}
          onSuccess={(res) => routeAfterAuth(res, route)}
        />
      );
    }
    return (
      <AdminLayout
        initialTab={route.tab}
        onGoHome={() => navigate({ view: 'landing' }, '/')}
        onGoMerchant={() =>
          workspace
            ? navigate({ view: 'dashboard', tab: 'overview' }, '/dashboard')
            : navigate({ view: 'onboarding' }, '/onboarding')
        }
        onAfterLogout={handleAfterLogout}
      />
    );
  }

  if (route.view === 'onboarding') {
    if (!firebaseUser) {
      return (
        <AuthPage
          initialMode="register"
          onBack={() => navigate({ view: 'landing' }, '/')}
          onSuccess={(res) => routeAfterAuth(res, { view: 'onboarding' })}
        />
      );
    }
    return (
      <OnboardingPage
        onComplete={() => {
          const wantsWebsite = Boolean(readPendingWebsiteDraft());
          navigate(
            { view: 'dashboard', tab: wantsWebsite ? 'website' : 'overview' },
            wantsWebsite ? '/dashboard/website' : '/dashboard',
            true
          );
        }}
        onAfterLogout={handleAfterLogout}
      />
    );
  }

  if (route.view === 'dashboard') {
    if (!firebaseUser) {
      return (
        <AuthPage
          initialMode="login"
          onBack={() => navigate({ view: 'landing' }, '/')}
          onSuccess={(res) => routeAfterAuth(res, route)}
        />
      );
    }
    if (isSuperAdmin && !workspace) {
      return (
        <AdminLayout
          initialTab="overview"
          onGoHome={() => navigate({ view: 'landing' }, '/')}
          onGoMerchant={() => navigate({ view: 'onboarding' }, '/onboarding')}
          onAfterLogout={handleAfterLogout}
        />
      );
    }
    if (!workspace) {
      return (
        <OnboardingPage
          onComplete={() => navigate({ view: 'dashboard', tab: 'overview' }, '/dashboard', true)}
          onAfterLogout={handleAfterLogout}
        />
      );
    }
    return (
      <MerchantLayout
        initialTab={route.tab || 'overview'}
        onGoHome={() => navigate({ view: 'landing' }, '/')}
        onGoAdmin={() => navigate({ view: 'admin', tab: 'overview' }, '/admin')}
        onOpenStorefront={(slug) => navigate({ view: 'storefront', slug }, `/s/${slug}`)}
        onAfterLogout={handleAfterLogout}
      />
    );
  }

  return (
    <LandingPage
      onOpenAuth={(mode) => navigate({ view: 'auth', mode }, mode === 'login' ? '/login' : '/register')}
      onGoDashboard={(tab) =>
        tab === 'website'
          ? navigate({ view: 'dashboard', tab: 'website' }, '/dashboard/website')
          : navigate({ view: 'dashboard', tab: 'overview' }, '/dashboard')
      }
      onGoAdmin={() => navigate({ view: 'admin', tab: 'overview' }, '/admin')}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppRouter />
          <OfflineIndicator />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
