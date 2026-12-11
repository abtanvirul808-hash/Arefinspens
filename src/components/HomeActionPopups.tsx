import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, LayoutGrid, PenTool, Sparkles, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  formatFeaturedRemainingTime,
  HOMEPAGE_CATEGORIES,
  isOtherProduct,
  isProductCurrentlyFeatured,
  PEN_CATEGORIES,
  PEN_CATEGORY_IDS,
} from '../data/products';
import { CategoryId } from '../types';
import { CategoryVectorIcon } from './BrandIcons';
import { ProductCard } from './ProductCard';

interface PopupProps {
  isOpen: boolean;
  onClose: () => void;
}

interface CategoriesPopupProps extends PopupProps {
  onScrollToSection?: () => void;
}

type PopupPenFilter = 'all-pens' | (typeof PEN_CATEGORY_IDS)[number];

const POPOUT_EXIT_MS = 220;

function useAnimatedPopupState(isOpen: boolean, onClose: () => void) {
  const [isRendered, setIsRendered] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const isRenderedRef = useRef(isRendered);
  const isClosingRef = useRef(isClosing);
  isRenderedRef.current = isRendered;
  isClosingRef.current = isClosing;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      clearTimer();
      setIsClosing(false);
      setIsRendered(true);
    } else if (isRenderedRef.current && !isClosingRef.current) {
      setIsClosing(true);
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setIsClosing(false);
        setIsRendered(false);
      }, POPOUT_EXIT_MS);
    }
  }, [isOpen, clearTimer]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const requestAnimatedClose = useCallback(
    (afterClose?: () => void) => {
      if (isClosingRef.current) return;
      const reducedMotion =
        typeof document !== 'undefined' &&
        (document.documentElement.getAttribute('data-reduced-motion') === 'true' ||
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      if (reducedMotion) {
        clearTimer();
        setIsClosing(false);
        setIsRendered(false);
        onCloseRef.current();
        afterClose?.();
        return;
      }
      setIsClosing(true);
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setIsClosing(false);
        setIsRendered(false);
        onCloseRef.current();
        afterClose?.();
      }, POPOUT_EXIT_MS);
    },
    [clearTimer]
  );

  return { isRendered, isClosing, requestAnimatedClose };
}

export const ShopAllPensPopup: React.FC<PopupProps> = ({ isOpen, onClose }) => {
  const { products, navigate, isCatalogLoading } = useStore();
  const [selectedTab, setSelectedTab] = useState<PopupPenFilter>('all-pens');
  const [nowMs] = useState(() => Date.now());
  const { isRendered, isClosing, requestAnimatedClose } = useAnimatedPopupState(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setSelectedTab('all-pens');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isRendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        requestAnimatedClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isRendered, requestAnimatedClose]);

  const penProducts = useMemo(
    () =>
      products.filter((p) =>
        PEN_CATEGORY_IDS.includes(p.category as (typeof PEN_CATEGORY_IDS)[number])
      ),
    [products]
  );

  const visiblePens = useMemo(() => {
    if (selectedTab === 'all-pens') return penProducts;
    return penProducts.filter((p) => p.category === selectedTab);
  }, [penProducts, selectedTab]);

  if (!isRendered || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 ${
        isClosing ? 'pointer-events-none' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Shop All Pens"
    >
      <div
        className={`${
          isClosing ? 'animate-backdrop-out' : 'animate-backdrop-in'
        } fixed inset-0 bg-black/75 backdrop-blur-sm`}
        onClick={() => requestAnimatedClose()}
      />

      <div
        className={`${
          isClosing ? 'animate-modal-pop-out' : 'animate-modal-pop'
        } relative z-10 w-full sm:max-w-5xl h-[90dvh] sm:h-auto sm:max-h-[88dvh] rounded-t-3xl sm:rounded-3xl border border-accent/45 bg-[var(--bg-secondary)] shadow-[0_28px_72px_-14px_rgba(var(--accent-rgb),0.4)] flex flex-col overflow-hidden`}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl border border-accent/50 bg-accent/15 text-accent dark:text-accent-bright flex items-center justify-center shrink-0">
              <PenTool className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-main)] truncate">
                  Shop All <span className="text-accent">Pens</span>
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-accent/15 border border-accent/40 text-[11px] font-mono-num font-bold text-accent dark:text-accent-bright shrink-0">
                  {visiblePens.length}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                Tap any pen to inspect ink &amp; colours or add directly to cart.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('shop', {
                  category: selectedTab === 'all-pens' ? 'all-pens' : (selectedTab as CategoryId),
                });
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-accent/50 bg-accent/10 text-xs font-semibold text-accent dark:text-accent-bright hover:bg-accent/20 transition-colors"
            >
              <span>Full Catalogue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => requestAnimatedClose()}
              aria-label="Close Shop All Pens popup"
              className="w-10 h-10 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:border-accent inline-flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/60 flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setSelectedTab('all-pens')}
            className={`shrink-0 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-all active:scale-95 whitespace-nowrap ${
              selectedTab === 'all-pens'
                ? 'border-accent bg-accent text-[var(--accent-cta-text)] shadow-[0_4px_14px_-4px_rgba(var(--accent-rgb),0.55)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-accent/60 hover:text-[var(--text-main)]'
            }`}
          >
            All Pens ({penProducts.length})
          </button>
          {PEN_CATEGORIES.map((cat) => {
            const count = penProducts.filter((p) => p.category === cat.id).length;
            const active = selectedTab === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedTab(cat.id)}
                className={`shrink-0 px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap ${
                  active
                    ? 'border-accent bg-accent text-[var(--accent-cta-text)] shadow-[0_4px_14px_-4px_rgba(var(--accent-rgb),0.55)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-accent/60 hover:text-[var(--text-main)]'
                }`}
              >
                <CategoryVectorIcon category={cat.id} className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {cat.label} ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Pens Grid */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {isCatalogLoading && products.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="product-card-surface rounded-2xl border border-[var(--border-subtle)] overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/3] w-full bg-[var(--bg-card-elevated)]" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-4 w-3/4 rounded bg-[var(--bg-card-elevated)]" />
                    <div className="h-3.5 w-1/2 rounded bg-[var(--bg-card-elevated)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : visiblePens.length === 0 ? (
            <div className="py-12 text-center space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
              <p className="font-display text-base font-semibold text-[var(--text-main)]">
                No pens listed in this category yet
              </p>
              <button
                type="button"
                onClick={() => setSelectedTab('all-pens')}
                className="px-5 py-2 rounded-xl text-xs font-semibold cta-glow-red"
              >
                Show All Pens
              </button>
            </div>
          ) : (
            <div
              key={selectedTab}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
            >
              {visiblePens.map((product, idx) => (
                <div
                  key={product.id}
                  className="animate-card-pop flex [&>*]:w-full"
                  style={{ animationDelay: `${Math.min(idx, 9) * 40}ms` }}
                >
                  <ProductCard
                    product={product}
                    priority={idx < 3}
                    featuredTimeLeft={
                      isProductCurrentlyFeatured(product, nowMs) &&
                      typeof product.featuredUntilMs === 'number' &&
                      Number.isFinite(product.featuredUntilMs) &&
                      product.featuredUntilMs > nowMs
                        ? formatFeaturedRemainingTime(product.featuredUntilMs, nowMs)
                        : undefined
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[var(--border-subtle)] bg-[var(--bg-card)] flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-[var(--text-secondary)]">
            Want price &amp; ink filters? Open the full catalogue view.
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('shop', {
                category: selectedTab === 'all-pens' ? 'all-pens' : (selectedTab as CategoryId),
              });
            }}
            className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold cta-glow-red inline-flex items-center gap-1.5 shrink-0"
          >
            <span>Open Full Catalogue</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const ExploreCategoriesPopup: React.FC<CategoriesPopupProps> = ({
  isOpen,
  onClose,
  onScrollToSection,
}) => {
  const { products, navigate } = useStore();
  const { isRendered, isClosing, requestAnimatedClose } = useAnimatedPopupState(isOpen, onClose);

  useEffect(() => {
    if (!isRendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        requestAnimatedClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isRendered, requestAnimatedClose]);

  if (!isRendered || typeof document === 'undefined') return null;

  const totalPensCount = products.filter((p) =>
    PEN_CATEGORY_IDS.includes(p.category as (typeof PEN_CATEGORY_IDS)[number])
  ).length;
  const otherCount = products.filter((p) => isOtherProduct(p)).length;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 ${
        isClosing ? 'pointer-events-none' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Explore Categories"
    >
      <div
        className={`${
          isClosing ? 'animate-backdrop-out' : 'animate-backdrop-in'
        } fixed inset-0 bg-black/75 backdrop-blur-sm`}
        onClick={() => requestAnimatedClose()}
      />

      <div
        className={`${
          isClosing ? 'animate-modal-pop-out' : 'animate-modal-pop'
        } relative z-10 w-full sm:max-w-3xl max-h-[90dvh] rounded-t-3xl sm:rounded-3xl border border-accent/45 bg-[var(--bg-secondary)] shadow-[0_28px_72px_-14px_rgba(var(--accent-rgb),0.4)] flex flex-col overflow-hidden`}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl border border-accent/50 bg-accent/15 text-accent dark:text-accent-bright flex items-center justify-center shrink-0">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-main)] truncate">
                Explore <span className="text-accent">Categories</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                Choose a pen style or collection to start browsing immediately.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => requestAnimatedClose()}
            aria-label="Close Explore Categories popup"
            className="w-10 h-10 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:border-accent inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Cards Grid */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            {HOMEPAGE_CATEGORIES.map((cat, idx) => {
              const count =
                cat.id === 'other-products'
                  ? otherCount
                  : products.filter((p) => p.category === cat.id).length;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('shop', { category: cat.id });
                  }}
                  style={{ animationDelay: `${idx * 45}ms` }}
                  className="animate-card-pop group category-card-surface w-full rounded-2xl border border-accent/45 hover:border-accent-bright p-4 flex items-center justify-between gap-3 text-left hover:-translate-y-1 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-full border border-accent/55 bg-accent/10 dark:bg-accent/20 flex items-center justify-center text-accent dark:text-accent-bright shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:shadow-[0_0_18px_rgba(var(--accent-rgb),0.4)]">
                      <CategoryVectorIcon category={cat.id} className="w-6 h-6" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text-main)] truncate">
                          {cat.title}
                        </h3>
                        <span className="px-1.5 py-0.5 rounded bg-accent/15 border border-accent/35 text-[10px] font-mono-num font-bold text-accent dark:text-accent-bright shrink-0">
                          {cat.id === 'other-products' && count === 0 ? 'Soon' : count}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                        {cat.description}
                      </p>
                    </div>
                  </div>
                  <span className="w-8 h-8 rounded-full border border-[var(--border-subtle)] group-hover:border-accent-bright bg-black/5 dark:bg-black/40 flex items-center justify-center text-[var(--text-main)] group-hover:text-accent-bright shrink-0 transition-transform duration-200 group-hover:translate-x-1">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {onScrollToSection ? (
            <button
              type="button"
              onClick={() => requestAnimatedClose(onScrollToSection)}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-accent dark:hover:text-accent-bright transition-colors"
            >
              View Categories on Page
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('shop', { category: 'all-pens' });
              }}
              className="px-4 py-2 rounded-full border border-accent/55 text-xs font-semibold text-[var(--text-main)] hover:bg-accent/10 inline-flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>All Pens ({totalPensCount})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('shop', { category: 'all' });
              }}
              className="px-5 py-2 rounded-full text-xs sm:text-sm font-semibold cta-glow-red inline-flex items-center gap-1.5"
            >
              <span>Browse Everything</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
