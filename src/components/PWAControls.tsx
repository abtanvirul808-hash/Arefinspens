import React, { useState } from 'react';
import { Download, RefreshCw, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-accent dark:text-accent-bright shrink-0" />
          <p className="text-xs font-bold text-[var(--text-main)]">Install Arefin Mart App</p>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Add Arefin Mart to your home screen for fast app-style browsing and offline resilience.
        </p>
        <button
          type="button"
          onClick={() => void install()}
          className="w-full min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold text-[var(--accent-cta-text)] cta-glow-red inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Install Web App</span>
        </button>
      </div>
    );
  }

  if (isIOS) {
    return (
      <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-accent dark:text-accent-bright shrink-0" />
          <p className="text-xs font-bold text-[var(--text-main)]">Install on iPhone / iPad</p>
        </div>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full min-h-[42px] py-2 px-3 rounded-xl border border-accent/55 bg-accent/10 hover:bg-accent/20 text-xs font-semibold text-accent dark:text-accent-bright inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>How to Add to Home Screen</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install Arefin Mart on iOS"
          >
            <div className="w-full max-w-sm rounded-2xl border border-accent/45 bg-white dark:bg-[#0e0809] p-5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[var(--text-main)]">
                  Install Arefin Mart on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-8 h-8 rounded-full border border-[var(--border-subtle)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                  aria-label="Close instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed list-decimal list-inside">
                <li>
                  Tap the <strong className="text-[var(--text-main)]">Share</strong> icon in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and select{' '}
                  <strong className="text-[var(--text-main)]">Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[40px] rounded-xl text-xs font-semibold cta-glow-red"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 sm:left-4 sm:right-auto sm:max-w-sm z-50 flex items-center justify-between gap-3 rounded-2xl border border-amber-500/45 bg-[#120b05]/95 backdrop-blur-xl px-4 py-2.5 text-xs font-medium text-amber-100 shadow-2xl"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
        <span className="truncate">Offline — Cached catalog shown</span>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors"
      >
        <RefreshCw className="w-3 h-3" />
        <span>Retry</span>
      </button>
    </div>
  );
};
