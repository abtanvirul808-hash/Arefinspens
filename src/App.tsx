/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useEffect, useRef } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { BackgroundCurves } from './components/BackgroundCurves';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { ToastBanner } from './components/ToastBanner';
import { FloatingChatButton } from './components/FloatingChatButton';
import { OfflineIndicator } from './components/PWAControls';
import {
  hideNativeSplashScreen,
  isCapacitorNative,
  syncNativeStatusBar,
} from './utils/capacitorBridge';
import { HomePage } from './pages/HomePage';

const loadCataloguePage = () =>
  import('./pages/CataloguePage').then((m) => ({ default: m.CataloguePage }));
const loadProductDetailsPage = () =>
  import('./pages/ProductDetailsPage').then((m) => ({ default: m.ProductDetailsPage }));

const CataloguePage = lazy(loadCataloguePage);
const ProductDetailsPage = lazy(loadProductDetailsPage);
const CartPage = lazy(() => import('./pages/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage').then((m) => ({ default: m.TrackOrderPage }))
);
const AboutPage = lazy(() =>
  import('./pages/SecondaryPages').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/SecondaryPages').then((m) => ({ default: m.ContactPage }))
);
const InfoPage = lazy(() =>
  import('./pages/SecondaryPages').then((m) => ({ default: m.InfoPage }))
);

const SearchOverlay = lazy(() =>
  import('./components/SearchOverlay').then((m) => ({ default: m.SearchOverlay }))
);
const CartDrawer = lazy(() =>
  import('./components/StoreOverlays').then((m) => ({ default: m.CartDrawer }))
);
const SettingsPanel = lazy(() =>
  import('./components/StoreOverlays').then((m) => ({ default: m.SettingsPanel }))
);
const AuthModal = lazy(() =>
  import('./components/StoreOverlays').then((m) => ({ default: m.AuthModal }))
);
const AdminModal = lazy(() =>
  import('./components/AdminModal').then((m) => ({ default: m.AdminModal }))
);
const AuthActionScreen = lazy(() =>
  import('./components/AuthActionScreen').then((m) => ({
    default: m.AuthActionScreen,
  }))
);
const EmailVerificationGate = lazy(() =>
  import('./components/EmailVerificationGate').then((m) => ({
    default: m.EmailVerificationGate,
  }))
);

const RouteFallback: React.FC = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 animate-pulse">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="product-card-surface rounded-2xl border border-[var(--border-subtle)] overflow-hidden"
        >
          <div className="aspect-[4/3] w-full bg-[var(--bg-card-elevated)]" />
          <div className="p-4 space-y-3">
            <div className="h-4 w-3/4 rounded bg-[var(--bg-card-elevated)]" />
            <div className="h-3.5 w-1/2 rounded bg-[var(--bg-card-elevated)]" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

const StorefrontShell: React.FC = () => {
  const {
    route,
    navigate,
    selectedProductSlug,
    isCartDrawerOpen,
    setIsCartDrawerOpen,
    isSettingsOpen,
    setIsSettingsOpen,
    isAuthModalOpen,
    setIsAuthModalOpen,
    isAdminModalOpen,
    setIsAdminModalOpen,
    isSearchOpen,
    setIsSearchOpen,
    activeAuthAction,
    requiresEmailVerification,
    preferences,
    showToast,
  } = useStore();

  const lastBackPressMsRef = useRef<number>(0);
  const navStateRef = useRef({
    route,
    isSearchOpen,
    isCartDrawerOpen,
    isSettingsOpen,
    isAuthModalOpen,
    isAdminModalOpen,
  });
  navStateRef.current = {
    route,
    isSearchOpen,
    isCartDrawerOpen,
    isSettingsOpen,
    isAuthModalOpen,
    isAdminModalOpen,
  };

  useEffect(() => {
    void hideNativeSplashScreen();
  }, []);

  useEffect(() => {
    void syncNativeStatusBar(preferences.theme);
  }, [preferences.theme]);

  useEffect(() => {
    if (!isCapacitorNative()) return;

    let cancelled = false;
    let removeBackListener: (() => Promise<void>) | undefined;

    void import('@capacitor/app')
      .then(async ({ App: CapApp }) => {
        if (cancelled) return;
        const handle = await CapApp.addListener('backButton', ({ canGoBack }) => {
          const state = navStateRef.current;

          if (state.isSearchOpen) {
            setIsSearchOpen(false);
            return;
          }
          if (state.isCartDrawerOpen) {
            setIsCartDrawerOpen(false);
            return;
          }
          if (state.isSettingsOpen) {
            setIsSettingsOpen(false);
            return;
          }
          if (state.isAuthModalOpen) {
            setIsAuthModalOpen(false);
            return;
          }
          if (state.isAdminModalOpen) {
            setIsAdminModalOpen(false);
            return;
          }

          if (canGoBack && window.location.hash && window.location.hash !== '#/') {
            window.history.back();
            return;
          }

          if (state.route !== 'home') {
            navigate('home', { scrollToTop: true });
            return;
          }

          const now = Date.now();
          if (now - lastBackPressMsRef.current < 2000) {
            void CapApp.exitApp();
          } else {
            lastBackPressMsRef.current = now;
            showToast('Press back again to exit Arefin Mart');
          }
        });
        removeBackListener = () => handle.remove();
      })
      .catch(() => {
        // Non-blocking outside Capacitor native shell
      });

    return () => {
      cancelled = true;
      if (removeBackListener) {
        void removeBackListener();
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === 'k') {
        e.preventDefault();
        setIsSearchOpen(!isSearchOpen);
        return;
      }
      if (e.key === '/' && !isSearchOpen) {
        if (isAuthModalOpen || isAdminModalOpen || isCartDrawerOpen || isSettingsOpen) {
          return;
        }
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isSearchOpen,
    setIsSearchOpen,
    isAuthModalOpen,
    isAdminModalOpen,
    isCartDrawerOpen,
    isSettingsOpen,
  ]);

  useEffect(() => {
    const prefetch = () => {
      void loadCataloguePage();
      void loadProductDetailsPage();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(prefetch, { timeout: 1800 });
      return () => w.cancelIdleCallback?.(idleId);
    }
    const timer = window.setTimeout(prefetch, 1000);
    return () => window.clearTimeout(timer);
  }, []);

  const renderPage = () => {
    switch (route) {
      case 'shop':
        return <CataloguePage />;
      case 'product':
        return <ProductDetailsPage />;
      case 'cart':
        return <CartPage />;
      case 'checkout':
        return <CheckoutPage />;
      case 'track-order':
        return <TrackOrderPage />;
      case 'about':
        return <AboutPage />;
      case 'contact':
        return <ContactPage />;
      case 'info':
        return <InfoPage />;
      case 'home':
      default:
        return <HomePage />;
    }
  };

  const pageTransitionKey = route === 'product' ? `product-${selectedProductSlug}` : route;

  if (activeAuthAction) {
    return (
      <div className="dark min-h-screen flex flex-col bg-[#050505] text-white relative overflow-x-clip">
        <BackgroundCurves />
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center relative z-10 text-sm text-zinc-400">
              Loading account security...
            </div>
          }
        >
          <AuthActionScreen />
        </Suspense>
        <ToastBanner />
      </div>
    );
  }

  if (requiresEmailVerification) {
    return (
      <div className="dark min-h-screen flex flex-col bg-[#050505] text-white relative overflow-x-clip">
        <BackgroundCurves />
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center relative z-10 text-sm text-zinc-400">
              Loading email verification...
            </div>
          }
        >
          <EmailVerificationGate />
        </Suspense>
        <ToastBanner />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-[var(--text-main)] relative overflow-x-clip transition-colors duration-200">
      <BackgroundCurves />
      <Header />
      <main className="flex-1 relative z-10">
        <div key={pageTransitionKey} className="animate-page-enter">
          {route === 'home' ? (
            <HomePage />
          ) : (
            <Suspense fallback={<RouteFallback />}>{renderPage()}</Suspense>
          )}
        </div>
      </main>
      <Footer />
      <FloatingChatButton />
      <Suspense fallback={null}>
        {isCartDrawerOpen && <CartDrawer />}
        {isSettingsOpen && <SettingsPanel />}
        {isAuthModalOpen && <AuthModal />}
        {isAdminModalOpen && <AdminModal />}
        {isSearchOpen && <SearchOverlay />}
      </Suspense>
      <ToastBanner />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <StoreProvider>
      <StorefrontShell />
    </StoreProvider>
  );
}
