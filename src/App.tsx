import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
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
  const { authReady, firebaseUser, workspace, isSuperAdmin } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => parseLocation());

  const navigate = (next: AppRoute, urlPath: string) => {
    window.history.pushState({}, '', urlPath);
    setRoute(next);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const onPop = () => setRoute(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 mx-auto border-2 border-[#0D4A35] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium text-[#4A5D54]">Memuat SOULERA...</p>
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
      if (isSuperAdmin) {
        return (
          <AdminLayout
            initialTab="overview"
            onGoHome={() => navigate({ view: 'landing' }, '/')}
            onGoMerchant={() =>
              workspace
                ? navigate({ view: 'dashboard' }, '/dashboard')
                : navigate({ view: 'onboarding' }, '/onboarding')
            }
          />
        );
      }
      if (!workspace) {
        return (
          <OnboardingPage
            onComplete={() => navigate({ view: 'dashboard' }, '/dashboard')}
          />
        );
      }
      return (
        <MerchantLayout
          onGoHome={() => navigate({ view: 'landing' }, '/')}
          onGoAdmin={() => navigate({ view: 'admin', tab: 'overview' }, '/admin')}
          onOpenStorefront={(slug) => navigate({ view: 'storefront', slug }, `/s/${slug}`)}
        />
      );
    }
    return (
      <AuthPage
        initialMode={route.mode}
        onBack={() => navigate({ view: 'landing' }, '/')}
        onSuccess={() => {
          navigate({ view: 'auth', mode: route.mode }, '/login');
        }}
      />
    );
  }

  if (route.view === 'admin') {
    if (!firebaseUser) {
      return (
        <AuthPage
          initialMode="login"
          onBack={() => navigate({ view: 'landing' }, '/')}
          onSuccess={() => navigate({ view: 'admin', tab: route.tab }, route.tab === 'packages' ? '/admin/packages' : '/admin')}
        />
      );
    }
    return (
      <AdminLayout
        initialTab={route.tab}
        onGoHome={() => navigate({ view: 'landing' }, '/')}
        onGoMerchant={() =>
          workspace
            ? navigate({ view: 'dashboard' }, '/dashboard')
            : navigate({ view: 'onboarding' }, '/onboarding')
        }
      />
    );
  }

  if (route.view === 'onboarding') {
    if (!firebaseUser) {
      return (
        <AuthPage
          initialMode="register"
          onBack={() => navigate({ view: 'landing' }, '/')}
          onSuccess={() => navigate({ view: 'onboarding' }, '/onboarding')}
        />
      );
    }
    return (
      <OnboardingPage
        onComplete={() => navigate({ view: 'dashboard' }, '/dashboard')}
      />
    );
  }

  if (route.view === 'dashboard') {
    if (!firebaseUser) {
      return (
        <AuthPage
          initialMode="login"
          onBack={() => navigate({ view: 'landing' }, '/')}
          onSuccess={() => navigate({ view: 'dashboard' }, '/dashboard')}
        />
      );
    }
    if (isSuperAdmin && !workspace) {
      return (
        <AdminLayout
          initialTab="overview"
          onGoHome={() => navigate({ view: 'landing' }, '/')}
          onGoMerchant={() => navigate({ view: 'onboarding' }, '/onboarding')}
        />
      );
    }
    if (!workspace) {
      return (
        <OnboardingPage
          onComplete={() => navigate({ view: 'dashboard' }, '/dashboard')}
        />
      );
    }
    return (
      <MerchantLayout
        initialTab={route.tab || 'overview'}
        onGoHome={() => navigate({ view: 'landing' }, '/')}
        onGoAdmin={() => navigate({ view: 'admin', tab: 'overview' }, '/admin')}
        onOpenStorefront={(slug) => navigate({ view: 'storefront', slug }, `/s/${slug}`)}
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
