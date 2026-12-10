import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getColorAvailableCount, isOtherProduct } from '../data/products';
import { AccentThemeColor, StudentClassLevel } from '../types';
import { CartItemVariantEditor } from './CartItemVariantEditor';
import { SafeImage } from './SafeImage';

export const CartDrawer: React.FC = () => {
  const {
    isCartDrawerOpen,
    setIsCartDrawerOpen,
    cart,
    cartSubtotal,
    updateCartQuantity,
    updateCartItemVariant,
    removeFromCart,
    navigate,
    products,
  } = useStore();

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [previewColorByKey, setPreviewColorByKey] = useState<Record<string, string>>({});

  if (!isCartDrawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Cart">
      <div
        className="animate-backdrop-in fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={() => setIsCartDrawerOpen(false)}
      />

      <div className="animate-drawer-right-in relative z-10 w-[min(100vw,26rem)] h-[100dvh] bg-white dark:bg-[var(--bg-secondary)] border-l border-accent/40 shadow-2xl flex flex-col">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-accent" />
            <h2 className="font-display text-lg font-bold text-[var(--text-main)]">
              Your Shopping Cart
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(false)}
            className="w-9 h-9 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:border-accent inline-flex items-center justify-center"
            aria-label="Close cart drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {cart.length === 0 ? (
          <>
            <div className="flex-1 overflow-y-auto p-5 flex flex-col items-center justify-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full border border-accent/40 bg-accent/10 flex items-center justify-center text-accent-bright">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
                  Your cart is empty
                </h3>
                <p className="text-sm text-[var(--text-secondary)] max-w-xs">
                  Explore our curated pens and everyday essentials to get started.
                </p>
              </div>
              <div className="flex flex-col gap-2 w-full max-w-[210px]">
                <button
                  type="button"
                  onClick={() => {
                    setIsCartDrawerOpen(false);
                    navigate('shop', { category: 'all' });
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold text-[var(--accent-cta-text)] cta-glow-red"
                >
                  Start Shopping
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCartDrawerOpen(false);
                    navigate('checkout');
                  }}
                  className="px-5 py-2.5 rounded-xl border border-accent/55 text-xs font-semibold text-[var(--text-main)] hover:bg-accent/10"
                >
                  Create Order (Checkout)
                </button>
              </div>
            </div>

            <div className="px-5 pt-4 pb-5 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] space-y-2.5 shrink-0">
              <h3 className="font-display text-xs font-bold tracking-wide text-[var(--text-main)]">
                How to Order — Step by Step
              </h3>
              <ol className="space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-mono-num font-bold text-accent shrink-0">01.</span>
                  <span>Choose a product, select your colour &amp; quantity, and click Add to Cart.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono-num font-bold text-accent shrink-0">02.</span>
                  <span>Open your cart and click Checkout (or Order More to keep adding items).</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono-num font-bold text-accent shrink-0">03.</span>
                  <span>Enter your name, phone number, and select Al Amanah Academy or Sylhet Uposhahr Home Delivery.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono-num font-bold text-accent shrink-0">04.</span>
                  <span>Click Place Order to get your Order ID (#1, #2…) — pay Cash on Delivery.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono-num font-bold text-accent shrink-0">05.</span>
                  <span className="font-medium text-[var(--text-main)]">
                    After ordering, please message us with your Order ID to confirm.
                  </span>
                </li>
              </ol>
            </div>
          </>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cart.map((item) => {
                const product = products.find((p) => p.id === item.productId);
                if (!product) return null;
                const otherItem = isOtherProduct(product);
                const isEditing = editingKey === item.key;
                const activePreviewColorId =
                  (isEditing ? previewColorByKey[item.key] : undefined) || item.colorId;
                const variant = product.colors.find((c) => c.id === activePreviewColorId);
                const cartColorVariant = product.colors.find((c) => c.id === item.colorId);
                const colorAvailable = getColorAvailableCount(product, cartColorVariant);
                const otherUsedInColor = cart.reduce((sum, other) => {
                  if (
                    other.key === item.key ||
                    other.productId !== item.productId ||
                    other.colorId !== item.colorId
                  ) {
                    return sum;
                  }
                  return sum + other.quantity;
                }, 0);
                const maxQtyForItem = Math.max(0, colorAvailable - otherUsedInColor);
                const atColorMax = item.quantity >= maxQtyForItem;
                const thumb = variant?.image || product.images[0];

                return (
                  <div
                    key={item.key}
                    className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-2"
                  >
                    <div className="flex gap-3.5">
                      <div className="w-20 h-16 rounded-lg overflow-hidden shrink-0 bg-[#050505]">
                        <SafeImage src={thumb} alt={product.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setIsCartDrawerOpen(false);
                              navigate('product', { productSlug: product.slug });
                            }}
                            className="text-sm font-semibold text-[var(--text-main)] hover:text-accent-bright text-left line-clamp-1"
                          >
                            {product.name}
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingKey(null);
                                  setPreviewColorByKey((prev) => {
                                    const next = { ...prev };
                                    delete next[item.key];
                                    return next;
                                  });
                                } else {
                                  setEditingKey(item.key);
                                  setPreviewColorByKey((prev) => ({
                                    ...prev,
                                    [item.key]: item.colorId,
                                  }));
                                }
                              }}
                              aria-expanded={isEditing}
                              aria-label={otherItem ? `Edit ${product.name} colour` : `Edit ${product.name} colour or ink`}
                              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                                isEditing
                                  ? 'border-accent bg-accent/15 text-accent dark:text-accent-bright'
                                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-accent hover:text-[var(--text-main)]'
                              }`}
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{isEditing ? 'Close' : 'Edit'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) setEditingKey(null);
                                removeFromCart(item.key);
                              }}
                              className="text-[var(--text-muted)] hover:text-accent-bright p-1.5"
                              aria-label={`Remove ${product.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="w-3 h-3 rounded-full border border-white/25 inline-block"
                              style={{ backgroundColor: item.colorHex }}
                            />
                            <span>{item.colorName}</span>
                          </span>
                          {!otherItem && item.inkColorName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/20 dark:border-white/25 inline-block"
                                  style={{ backgroundColor: item.inkColorHex || '#111827' }}
                                />
                                <span>{item.inkColorName} Ink</span>
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center gap-2">
                            <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)]">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item.key, item.quantity - 1)}
                                className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-2.5 text-xs font-mono-num font-semibold text-[var(--text-main)]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={atColorMax}
                                onClick={() => updateCartQuantity(item.key, item.quantity + 1)}
                                className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-main)] disabled:opacity-35 disabled:cursor-not-allowed"
                                aria-label="Increase quantity"
                                title={
                                  atColorMax
                                    ? `Maximum available reached (${colorAvailable} ${item.colorName} in stock)`
                                    : 'Increase quantity'
                                }
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {colorAvailable <= 0 ? (
                              <span className="text-[10px] font-semibold text-rose-500">
                                Out of stock
                              </span>
                            ) : atColorMax ? (
                              <span className="text-[10px] font-mono-num text-[var(--text-muted)]">
                                Max {colorAvailable}
                              </span>
                            ) : null}
                          </div>
                          <span className="text-sm font-bold font-mono-num text-[var(--text-main)]">
                            ৳{(product.priceBdt * item.quantity).toLocaleString('en-US')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isEditing && (
                      <CartItemVariantEditor
                        compact
                        product={product}
                        currentColorId={item.colorId}
                        currentInkColorId={item.inkColorId}
                        onPreviewColorChange={(nextColorId) =>
                          setPreviewColorByKey((prev) => ({
                            ...prev,
                            [item.key]: nextColorId,
                          }))
                        }
                        onSave={(nextColorId, nextInkColorId) => {
                          updateCartItemVariant(item.key, nextColorId, nextInkColorId);
                          setEditingKey(null);
                          setPreviewColorByKey((prev) => {
                            const next = { ...prev };
                            delete next[item.key];
                            return next;
                          });
                        }}
                        onCancel={() => {
                          setEditingKey(null);
                          setPreviewColorByKey((prev) => {
                            const next = { ...prev };
                            delete next[item.key];
                            return next;
                          });
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="px-4 sm:px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] space-y-3.5 sm:space-y-4 shrink-0">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[var(--text-secondary)]">Subtotal</span>
                  <span className="text-lg font-bold font-mono-num text-[var(--text-main)]">
                    ৳{cartSubtotal.toLocaleString('en-US')}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Cash on Delivery available in Sylhet Uposhahr only · Zero extra delivery fee.
                </p>
              </div>

              {/* Elevated Action Buttons positioned mid-lower for comfortable reach */}
              <div className="grid grid-cols-2 gap-2.5 pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsCartDrawerOpen(false);
                    navigate('shop', { category: 'all' });
                  }}
                  className="py-2.5 px-4 rounded-xl border border-[var(--border-strong)] text-sm font-semibold text-[var(--text-main)] hover:bg-accent/10 transition-colors whitespace-nowrap"
                >
                  Order More
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCartDrawerOpen(false);
                    navigate('checkout');
                  }}
                  className="py-2.5 px-4 rounded-xl text-sm font-semibold text-[var(--accent-cta-text)] cta-glow-red inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <span>Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Step-by-Step How to Order Guide below action buttons */}
              <div className="pt-3.5 border-t border-[var(--border-subtle)] space-y-2">
                <h3 className="font-display text-xs font-bold tracking-wide text-[var(--text-main)]">
                  How to Order — Step by Step
                </h3>
                <ol className="space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num font-bold text-accent shrink-0">01.</span>
                    <span>Review your items, tap Edit to change your variant, or tap Order More to add more.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num font-bold text-accent shrink-0">02.</span>
                    <span>Tap Checkout above to go to the order form.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num font-bold text-accent shrink-0">03.</span>
                    <span>Fill in your name, phone, and pick Al Amanah Academy or Sylhet Uposhahr Home Delivery.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num font-bold text-accent shrink-0">04.</span>
                    <span>Tap Place Order to receive your Order ID (#1, #2…) — pay Cash on Delivery.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num font-bold text-accent shrink-0">05.</span>
                    <span className="font-medium text-[var(--text-main)]">
                      After ordering, please message us with your Order ID to confirm.
                    </span>
                  </li>
                </ol>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const THEME_COLOR_OPTIONS: {
  id: AccentThemeColor;
  label: string;
  swatch: string;
}[] = [
  { id: 'red', label: 'Red (Default)', swatch: '#FF1428' },
  { id: 'purple', label: 'Purple', swatch: '#A855F7' },
  { id: 'yellow', label: 'Yellow', swatch: '#FACC15' },
  { id: 'green', label: 'Green', swatch: '#10B981' },
  { id: 'sky-blue', label: 'Sky Blue', swatch: '#38BDF8' },
  {
    id: 'monochrome',
    label: 'White / Black',
    swatch: 'linear-gradient(135deg, #ffffff 50%, #09090b 50%)',
  },
];

export const SettingsPanel: React.FC = () => {
  const { isSettingsOpen, setIsSettingsOpen, preferences, updatePreferences } = useStore();

  if (!isSettingsOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-start justify-center sm:justify-end p-0 sm:p-6 sm:pt-20" role="dialog" aria-modal="true" aria-label="Display Settings">
      <div
        className="animate-backdrop-in fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={() => setIsSettingsOpen(false)}
      />

      <div className="animate-modal-in relative z-10 w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-accent/45 bg-white dark:bg-[var(--bg-input)] p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl space-y-5 max-h-[88dvh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
          <h2 className="font-display text-base font-bold text-[var(--text-main)]">
            Display &amp; Accessibility Settings
          </h2>
          <button
            type="button"
            onClick={() => setIsSettingsOpen(false)}
            className="w-10 h-10 sm:w-8 sm:h-8 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)] inline-flex items-center justify-center"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Theme Preference */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">Theme Mode</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updatePreferences({ theme: 'dark' })}
              className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                preferences.theme === 'dark'
                  ? 'border-accent bg-accent/15 text-accent-bright'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)]'
              }`}
            >
              Dark Mode
            </button>
            <button
              type="button"
              onClick={() => updatePreferences({ theme: 'light' })}
              className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                preferences.theme === 'light'
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)]'
              }`}
            >
              Light Studio
            </button>
          </div>
        </div>

        {/* Theme Colour */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">Theme Colour</p>
          <div className="grid grid-cols-2 gap-2">
            {THEME_COLOR_OPTIONS.map((opt) => {
              const active = (preferences.accentColor || 'red') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePreferences({ accentColor: opt.id })}
                  aria-pressed={active}
                  className={`min-h-[44px] sm:min-h-0 py-2 px-2.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 transition-all ${
                    active
                      ? 'border-accent bg-accent/15 text-[var(--text-main)] shadow-[0_0_12px_rgba(var(--accent-rgb),0.25)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:border-accent/50'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/25 dark:border-white/35 shrink-0"
                    style={{ background: opt.swatch }}
                  />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Text Size */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">Text Size</p>
          <div className="grid grid-cols-3 gap-2">
            {(['compact', 'standard', 'comfortable'] as const).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => updatePreferences({ textSize: size })}
                className={`min-h-[44px] sm:min-h-0 py-2 px-2 rounded-xl text-xs font-semibold capitalize border transition-colors ${
                  preferences.textSize === size
                    ? 'border-accent bg-accent/15 text-accent-bright'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                {size}
              </button>
            ))}
          </div>
        </div>

        {/* Reduced Motion */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div>
            <p className="text-sm font-medium text-[var(--text-main)]">Reduce Motion</p>
            <p className="text-xs text-[var(--text-muted)]">
              Minimizes hover and page transition effects.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.reducedMotion}
            onClick={() =>
              updatePreferences({ reducedMotion: !preferences.reducedMotion })
            }
            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
              preferences.reducedMotion ? 'bg-accent' : 'bg-zinc-600/50'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full transition-transform ${
                preferences.reducedMotion
                  ? 'translate-x-5 bg-[var(--accent-cta-text)]'
                  : 'translate-x-0 bg-white'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
};

const CLASS_OPTIONS: StudentClassLevel[] = ['5', '6', '7', '8'];

const GoogleMark: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    demoUser,
    isCustomerSignedIn,
    registerCustomerWithEmail,
    loginCustomerWithCredentials,
    checkUsernameAvailability,
    loginCustomerWithGoogle,
    updateCustomerProfile,
    hasPasswordAuth,
    isGoogleAuthUser,
    addPasswordToGoogleAccount,
    logoutDemoUser,
    isAdmin,
    claimAdminAccessWithCode,
    pendingGoogleAdminPrompt,
    completeGoogleAdminPrompt,
    setIsAdminModalOpen,
    is2faEnabled,
    isEmailOtpVerified,
    pendingEmailVerification,
    emailOtpCooldownUntilMs,
    emailOtpServiceConfigured,
    sendEmailVerificationCode,
    verifyEmailCode,
    enableEmail2fa,
    disableEmail2fa,
    skipUnavailableEmail2fa,
    cancelEmailVerification,
    wishlist,
    orders,
    navigate,
  } = useStore();

  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Create Account form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [studentClass, setStudentClass] = useState<StudentClassLevel>('5');
  const [registerPassword, setRegisterPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isAdminSignupChecked, setIsAdminSignupChecked] = useState(false);
  const [adminCode, setAdminCode] = useState('');
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Post-Google Create Account "You Are Admin?" step state
  const [googleAdminStep, setGoogleAdminStep] = useState<'ask' | 'code'>('ask');
  const [postGoogleAdminCode, setPostGoogleAdminCode] = useState('');
  const [postGoogleAdminError, setPostGoogleAdminError] = useState('');
  const [postGoogleAdminLoading, setPostGoogleAdminLoading] = useState(false);

  // Gmail 6-digit code verification & Email 2FA state
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [sendingCode, setSendingCode] = useState(false);
  const [cooldownSecondsLeft, setCooldownSecondsLeft] = useState(0);
  const [emailSendNotice, setEmailSendNotice] = useState<string | null>(null);
  const [mfaDisableMode, setMfaDisableMode] = useState(false);
  const [mfaDisableCode, setMfaDisableCode] = useState('');

  const [usernameExistsNotice, setUsernameExistsNotice] = useState<string | null>(null);
  const [accountConflict, setAccountConflict] = useState<'username' | 'email' | 'both' | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [googleError, setGoogleError] = useState('');

  // Customer Account category tabs & profile editing state
  const [accountTab, setAccountTab] = useState<'info' | 'edit' | '2fa' | 'admin'>('info');
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editStudentClass, setEditStudentClass] = useState<StudentClassLevel>('5');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileEditError, setProfileEditError] = useState('');
  const [claimAdminCodeInput, setClaimAdminCodeInput] = useState('');
  const [claimingAdmin, setClaimingAdmin] = useState(false);
  const [claimAdminError, setClaimAdminError] = useState('');
  const [showAddPasswordForm, setShowAddPasswordForm] = useState(false);
  const [googleNewPassword, setGoogleNewPassword] = useState('');
  const [googleConfirmPassword, setGoogleConfirmPassword] = useState('');
  const [showGoogleNewPassword, setShowGoogleNewPassword] = useState(false);
  const [savingGooglePassword, setSavingGooglePassword] = useState(false);
  const [addPasswordError, setAddPasswordError] = useState('');

  useEffect(() => {
    const syncRemaining = () => {
      const remaining = Math.max(0, Math.ceil((emailOtpCooldownUntilMs - Date.now()) / 1000));
      setCooldownSecondsLeft(remaining);
    };
    syncRemaining();
    if (emailOtpCooldownUntilMs <= Date.now()) return;
    const timer = window.setInterval(syncRemaining, 500);
    return () => window.clearInterval(timer);
  }, [emailOtpCooldownUntilMs]);

  if (!isAuthModalOpen) return null;

  const handleCloseModal = () => {
    if (pendingEmailVerification) {
      setEmailOtpCode('');
      setEmailSendNotice(null);
      void cancelEmailVerification();
      return;
    }
    if (pendingGoogleAdminPrompt) {
      setGoogleAdminStep('ask');
      setPostGoogleAdminCode('');
      setPostGoogleAdminError('');
      completeGoogleAdminPrompt('customer');
      return;
    }
    setMfaDisableMode(false);
    setMfaDisableCode('');
    setAccountTab('info');
    setProfileEditError('');
    setClaimAdminCodeInput('');
    setClaimAdminError('');
    setShowAddPasswordForm(false);
    setGoogleNewPassword('');
    setGoogleConfirmPassword('');
    setShowGoogleNewPassword(false);
    setAddPasswordError('');
    setEmailSendNotice(null);
    setError('');
    setGoogleError('');
    setIsAuthModalOpen(false);
  };

  const handleUsernameBlur = async () => {
    const cleaned = username.trim().replace(/^@+/, '').toLowerCase();
    if (cleaned.length < 3 || !/^[a-z0-9_]{3,24}$/.test(cleaned)) {
      setUsernameExistsNotice(null);
      return;
    }
    const check = await checkUsernameAvailability(cleaned);
    if (!check.available) {
      setUsernameExistsNotice(
        `An account with username "@${check.normalized}" already exists. Please sign in or pick a different username.`
      );
      setAccountConflict('username');
    } else {
      setUsernameExistsNotice(null);
      if (accountConflict === 'username') {
        setAccountConflict(null);
        setError('');
      }
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || googleLoading) return;
    setError('');
    setEmailSendNotice(null);
    setAccountConflict(null);
    setLoading(true);
    try {
      const res = await loginCustomerWithCredentials(identifier, loginPassword);
      if (!res.ok) {
        setError(res.error || 'Could not sign in right now.');
      } else {
        setLoginPassword('');
        setEmailOtpCode('');
        if (res.requiresEmailCode) {
          if (res.emailSent) {
            setEmailSendNotice(
              'A 6-digit verification code was sent to your Gmail. Copy it from your inbox and paste it below.'
            );
          } else if (res.error) {
            setError(res.error);
          }
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || googleLoading) return;
    setError('');
    setEmailSendNotice(null);
    setAccountConflict(null);

    if (registerPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter the same password.');
      return;
    }

    const cleanAdminCode = isAdminSignupChecked ? adminCode.trim() : '';
    if (cleanAdminCode.length > 0 && !/^\d{6}$/.test(cleanAdminCode)) {
      setError('Admin access code must be 6 digits (or uncheck You Are Admin?).');
      return;
    }

    setLoading(true);
    try {
      const res = await registerCustomerWithEmail({
        firstName,
        lastName,
        username,
        email,
        phone,
        studentClass,
        password: registerPassword,
        adminCode: cleanAdminCode || undefined,
      });
      if (!res.ok) {
        setError(res.error || 'Could not create your account right now.');
        if (
          res.conflictType === 'username' ||
          res.conflictType === 'email' ||
          res.conflictType === 'both'
        ) {
          setAccountConflict(res.conflictType);
        }
      } else {
        setRegisterPassword('');
        setConfirmPassword('');
        setIsAdminSignupChecked(false);
        setAdminCode('');
        setUsernameExistsNotice(null);
        setEmailOtpCode('');
        if (res.emailSent) {
          setEmailSendNotice(
            'Account created! A 6-digit code was sent to your Gmail. Copy it from Gmail and paste it below.'
          );
        } else if (res.error) {
          setError(res.error);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    if (loading || googleLoading) return;
    setError('');
    setGoogleError('');
    setEmailSendNotice(null);
    setAccountConflict(null);
    setGoogleAdminStep('ask');
    setPostGoogleAdminCode('');
    setPostGoogleAdminError('');

    setGoogleLoading(true);
    try {
      const res = await loginCustomerWithGoogle(phone, {
        isSignUp: mode === 'register',
      });
      if (!res.ok) {
        const msg = res.error || 'Could not sign in with Google.';
        if (mode === 'register') {
          setGoogleError(msg);
        } else {
          setError(msg);
        }
      } else {
        setEmailOtpCode('');
        if (mode === 'register') {
          setIsAdminSignupChecked(false);
          setAdminCode('');
        }
        if (res.requiresEmailCode) {
          if (res.emailSent) {
            setEmailSendNotice(
              'A 6-digit 2FA verification code was sent to your Gmail. Copy and paste it below.'
            );
          } else if (res.error) {
            setError(res.error);
          }
        }
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSendOrResendCode = async () => {
    if (sendingCode || cooldownSecondsLeft > 0) return;
    setError('');
    setEmailSendNotice(null);
    setSendingCode(true);
    try {
      const res = await sendEmailVerificationCode();
      if (!res.ok) {
        setError(res.error || 'Could not send verification email right now.');
      } else {
        setEmailSendNotice(
          'Verification code sent! Check your Gmail inbox (and Spam folder), copy the 6-digit code, and paste it below.'
        );
      }
    } finally {
      setSendingCode(false);
    }
  };

  const handleVerifyEmailCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await verifyEmailCode(emailOtpCode);
      if (!res.ok) {
        setError(res.error || 'Invalid verification code.');
      } else {
        setEmailOtpCode('');
        setEmailSendNotice(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAddPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingGooglePassword) return;
    setAddPasswordError('');
    if (googleNewPassword.length < 6) {
      setAddPasswordError('Password must be at least 6 characters long.');
      return;
    }
    if (googleNewPassword !== googleConfirmPassword) {
      setAddPasswordError('Passwords do not match. Please re-enter the same password.');
      return;
    }
    setSavingGooglePassword(true);
    try {
      const res = await addPasswordToGoogleAccount(googleNewPassword);
      if (!res.ok) {
        setAddPasswordError(res.error || 'Could not add password right now.');
      } else {
        setShowAddPasswordForm(false);
        setGoogleNewPassword('');
        setGoogleConfirmPassword('');
        setShowGoogleNewPassword(false);
      }
    } finally {
      setSavingGooglePassword(false);
    }
  };

  const handlePasteCodeFromClipboard = async (target: 'verify' | 'disable') => {
    try {
      const clipText = await navigator.clipboard.readText();
      const digits = clipText.replace(/\D/g, '').slice(0, 6);
      if (digits) {
        if (target === 'verify') {
          setEmailOtpCode(digits);
        } else {
          setMfaDisableCode(digits);
        }
        setError('');
      }
    } catch {
      // Clipboard API requires user permission; Ctrl+V / long-press Paste still works directly in input
    }
  };

  const handleEnableEmail2fa = async () => {
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await enableEmail2fa();
      if (!res.ok) {
        setError(res.error || 'Could not enable Email 2FA right now.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleStartDisable2fa = async () => {
    setError('');
    setEmailSendNotice(null);
    setMfaDisableCode('');
    setMfaDisableMode(true);
    if (cooldownSecondsLeft === 0) {
      await handleSendOrResendCode();
    }
  };

  const handleConfirmDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await disableEmail2fa(mfaDisableCode);
      if (!res.ok) {
        setError(res.error || 'Could not disable 2FA.');
      } else {
        setMfaDisableMode(false);
        setMfaDisableCode('');
        setEmailSendNotice(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const switchToLoginWithHint = () => {
    setMode('login');
    if (accountConflict === 'email' && email.trim()) {
      setIdentifier(email.trim().toLowerCase());
    } else if (username.trim()) {
      setIdentifier(username.trim().replace(/^@+/, '').toLowerCase());
    } else if (email.trim()) {
      setIdentifier(email.trim().toLowerCase());
    }
    setError('');
    setAccountConflict(null);
  };

  const activeConflictBanner =
    accountConflict || usernameExistsNotice
      ? error || usernameExistsNotice
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account"
    >
      <div
        className="animate-backdrop-in fixed inset-0 bg-black/75 backdrop-blur-sm"
        onClick={handleCloseModal}
      />
      <div className="animate-modal-in relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-accent/45 bg-white dark:bg-[var(--bg-input)] p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-accent/15 border border-accent/40 flex items-center justify-center text-accent-bright">
              {pendingEmailVerification ? (
                <Mail className="w-4 h-4" />
              ) : pendingGoogleAdminPrompt ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <User className="w-4 h-4" />
              )}
            </div>
            <h2 className="font-display text-lg font-bold text-[var(--text-main)]">
              {pendingEmailVerification
                ? pendingEmailVerification.reason === 'verify-email'
                  ? 'Verify Your Gmail'
                  : 'Gmail 2FA Code Required'
                : pendingGoogleAdminPrompt
                ? googleAdminStep === 'ask'
                  ? 'You Are Admin?'
                  : 'Enter Admin Access Code'
                : isCustomerSignedIn && demoUser
                ? 'Customer Account'
                : mode === 'login'
                ? 'Sign In to Arefin Mart'
                : 'Create Your Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="w-10 h-10 sm:w-8 sm:h-8 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)] inline-flex items-center justify-center"
            aria-label="Close account dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {pendingEmailVerification ? (
          <form onSubmit={handleVerifyEmailCodeSubmit} className="space-y-4" noValidate>
            <div className="p-3.5 rounded-xl border border-accent/35 bg-accent/5 space-y-1.5">
              <p className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>Code destination: {pendingEmailVerification.email}</span>
              </p>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Open your Gmail inbox, copy the 6-digit verification code we sent to{' '}
                <strong className="text-[var(--text-main)]">
                  {pendingEmailVerification.email}
                </strong>
                , and paste it below to verify your email.
                {pendingEmailVerification.reason === 'verify-email' && (
                  <> If you cannot verify your email, cancelling will delete this unverified account.</>
                )}
              </p>
            </div>

            {emailSendNotice && (
              <p className="text-xs font-medium text-emerald-500 bg-emerald-500/10 border border-emerald-500/35 rounded-xl px-3 py-2">
                {emailSendNotice}
              </p>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-email-otp-code"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  6-Digit Gmail Verification Code *
                </label>
                <button
                  type="button"
                  onClick={() => void handlePasteCodeFromClipboard('verify')}
                  className="text-[11px] font-semibold text-accent dark:text-accent-bright inline-flex items-center gap-1 hover:underline"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  <span>Paste Code</span>
                </button>
              </div>
              <input
                id="auth-email-otp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                required
                value={emailOtpCode}
                onChange={(e) => setEmailOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                  if (pasted) {
                    e.preventDefault();
                    setEmailOtpCode(pasted);
                    setError('');
                  }
                }}
                placeholder="123456"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-center text-xl font-mono-num tracking-[0.35em] text-[var(--text-main)] focus:outline-none focus:border-accent"
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <div className="space-y-2">
              <button
                type="submit"
                disabled={loading || emailOtpCode.length !== 6}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-sm font-semibold text-[var(--accent-cta-text)] cta-glow-red disabled:opacity-60"
              >
                {loading ? 'Verifying Code...' : 'Verify Email'}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleSendOrResendCode()}
                  disabled={sendingCode || cooldownSecondsLeft > 0}
                  className="min-h-[40px] py-2 px-3 rounded-xl border border-accent/45 bg-accent/10 text-xs font-semibold text-accent dark:text-accent-bright hover:bg-accent/20 inline-flex items-center justify-center gap-1.5 disabled:opacity-55 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sendingCode ? 'animate-spin' : ''}`} />
                  <span>
                    {sendingCode
                      ? 'Sending...'
                      : cooldownSecondsLeft > 0
                      ? `Resend (${cooldownSecondsLeft}s)`
                      : 'Send / Resend Code'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void cancelEmailVerification()}
                  className={`min-h-[40px] py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                    pendingEmailVerification.reason === 'verify-email'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-500 hover:bg-rose-500/15'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {pendingEmailVerification.reason === 'verify-email'
                    ? "Can't Verify? Delete Account"
                    : 'Cancel & Sign Out'}
                </button>
              </div>

              {(emailOtpServiceConfigured === false ||
                (error &&
                  (error.toLowerCase().includes('not configured') ||
                    error.toLowerCase().includes('unavailable')))) &&
                pendingEmailVerification.reason === 'login-2fa' && (
                  <button
                    type="button"
                    onClick={skipUnavailableEmail2fa}
                    className="w-full min-h-[40px] py-2 px-3 rounded-xl border border-amber-500/45 bg-amber-500/10 text-xs font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/20"
                  >
                    Continue Without 2FA Code (Email Sender Not Configured Yet)
                  </button>
                )}
            </div>
          </form>
        ) : pendingGoogleAdminPrompt ? (
          <div className="space-y-4">
            {demoUser && (
              <div className="p-3.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-main)] truncate">
                    Signed in as {demoUser.name}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    {demoUser.email}
                  </p>
                </div>
              </div>
            )}

            {googleAdminStep === 'ask' ? (
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-3.5">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[var(--text-main)]">You Are Admin?</p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Choose <strong className="text-[var(--text-main)]">Yes</strong> if you have the
                    6-digit Admin Access Code, or choose{' '}
                    <strong className="text-[var(--text-main)]">No</strong> to skip and create a
                    Customer Account.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setGoogleAdminStep('code');
                      setPostGoogleAdminError('');
                    }}
                    className="min-h-[42px] py-2.5 px-3 rounded-xl text-xs font-semibold cta-glow-red inline-flex items-center justify-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Yes, I am Admin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGoogleAdminStep('ask');
                      setPostGoogleAdminCode('');
                      setPostGoogleAdminError('');
                      completeGoogleAdminPrompt('customer');
                    }}
                    className="min-h-[42px] py-2.5 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] hover:border-accent text-xs font-semibold text-[var(--text-main)] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <User className="w-4 h-4 shrink-0" />
                    <span>No (Skip — Customer)</span>
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (postGoogleAdminLoading) return;
                  const cleanCode = postGoogleAdminCode.trim();
                  if (cleanCode.length === 0) {
                    setPostGoogleAdminError(
                      'No code entered. Click "Skip & Give Customer Account" below, or enter the 6-digit code.'
                    );
                    return;
                  }
                  setPostGoogleAdminError('');
                  setPostGoogleAdminLoading(true);
                  try {
                    const res = await claimAdminAccessWithCode(cleanCode);
                    if (!res.ok) {
                      setPostGoogleAdminError(res.error || 'Invalid 6-digit admin access code.');
                    } else {
                      setGoogleAdminStep('ask');
                      setPostGoogleAdminCode('');
                      setPostGoogleAdminError('');
                      completeGoogleAdminPrompt('admin');
                    }
                  } finally {
                    setPostGoogleAdminLoading(false);
                  }
                }}
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-3"
                noValidate
              >
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[var(--text-main)]">
                    Enter Admin Access Code
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Enter your 6-digit code to activate an Admin Account, or skip to continue with a
                    Customer Account.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="post-google-admin-code"
                    className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                  >
                    6-Digit Admin Access Code
                  </label>
                  <input
                    id="post-google-admin-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    value={postGoogleAdminCode}
                    onChange={(e) => {
                      setPostGoogleAdminCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (postGoogleAdminError) setPostGoogleAdminError('');
                    }}
                    placeholder="Enter 6-digit code"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-center text-base font-mono-num tracking-[0.3em] text-[var(--text-main)] focus:outline-none focus:border-accent"
                  />
                </div>

                {postGoogleAdminError && (
                  <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-2">
                    {postGoogleAdminError}
                  </p>
                )}

                <div className="space-y-2 pt-0.5">
                  {postGoogleAdminCode.trim().length > 0 ? (
                    <button
                      type="submit"
                      disabled={postGoogleAdminLoading}
                      className="w-full min-h-[42px] py-2.5 px-4 rounded-xl text-xs font-semibold cta-glow-red inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {postGoogleAdminLoading
                          ? 'Verifying...'
                          : 'Verify & Activate Admin Account'}
                      </span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      setGoogleAdminStep('ask');
                      setPostGoogleAdminCode('');
                      setPostGoogleAdminError('');
                      completeGoogleAdminPrompt('customer');
                    }}
                    className={`w-full min-h-[42px] py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      postGoogleAdminCode.trim().length === 0
                        ? 'cta-glow-red'
                        : 'border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-main)] hover:border-accent'
                    }`}
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>Skip &amp; Give Customer Account</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGoogleAdminStep('ask');
                      setPostGoogleAdminCode('');
                      setPostGoogleAdminError('');
                    }}
                    className="w-full text-center text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] pt-1"
                  >
                    ← Back
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : isCustomerSignedIn && demoUser ? (
          <div className="space-y-4">
            {/* Customer Account Category Tabs: Your Info | Edit | 2FA | Admin Access */}
            <div
              className="grid grid-cols-2 sm:grid-cols-4 p-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] gap-1"
              role="tablist"
              aria-label="Customer account sections"
            >
              <button
                type="button"
                role="tab"
                aria-selected={accountTab === 'info'}
                onClick={() => {
                  setAccountTab('info');
                  setError('');
                  setProfileEditError('');
                  setClaimAdminError('');
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  accountTab === 'info'
                    ? 'bg-accent text-[var(--accent-cta-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>Your Info</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={accountTab === 'edit'}
                onClick={() => {
                  const parts = (demoUser.name || '').trim().split(/\s+/);
                  setEditFirstName(demoUser.firstName || parts[0] || '');
                  setEditLastName(demoUser.lastName || parts.slice(1).join(' ') || '');
                  setEditStudentClass(demoUser.studentClass || '5');
                  setProfileEditError('');
                  setClaimAdminError('');
                  setError('');
                  setAccountTab('edit');
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  accountTab === 'edit'
                    ? 'bg-accent text-[var(--accent-cta-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>Edit</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={accountTab === '2fa'}
                onClick={() => {
                  setAccountTab('2fa');
                  setError('');
                  setProfileEditError('');
                  setClaimAdminError('');
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  accountTab === '2fa'
                    ? 'bg-accent text-[var(--accent-cta-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>2FA</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={accountTab === 'admin'}
                onClick={() => {
                  setAccountTab('admin');
                  setError('');
                  setProfileEditError('');
                  setClaimAdminError('');
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  accountTab === 'admin'
                    ? 'bg-accent text-[var(--accent-cta-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span>Admin Access</span>
              </button>
            </div>

            {accountTab === 'info' && (
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[var(--text-main)]">{demoUser.name}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsAuthModalOpen(false);
                          setIsAdminModalOpen(true);
                        }}
                        className="px-2 py-0.5 rounded-md border border-accent/55 bg-accent/15 text-[11px] font-semibold text-accent dark:text-accent-bright inline-flex items-center gap-1 hover:bg-accent/25 transition-colors"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>Admin Access</span>
                      </button>
                    )}
                    {demoUser.studentClass && (
                      <span className="px-2 py-0.5 rounded-md border border-accent/40 bg-accent/10 text-[11px] font-semibold text-accent dark:text-accent-bright">
                        Class {demoUser.studentClass}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 ${
                        isEmailOtpVerified
                          ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-500'
                          : 'border-amber-500/45 bg-amber-500/15 text-amber-500'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{isEmailOtpVerified ? 'Email Verified' : 'Pending Verification'}</span>
                    </span>
                  </div>
                </div>
                {demoUser.username && (
                  <p className="text-xs font-mono-num text-accent dark:text-accent-bright">
                    @{demoUser.username}
                  </p>
                )}
                <p className="text-xs text-[var(--text-secondary)]">{demoUser.email}</p>
                {demoUser.phone && (
                  <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                    Phone: {demoUser.phone}
                  </p>
                )}
                <div className="flex items-center gap-2 pt-1 text-xs text-[var(--text-muted)]">
                  <span>My orders: {orders.length}</span>
                  <span aria-hidden="true">·</span>
                  <span>Wishlist: {wishlist.length}</span>
                </div>

                {hasPasswordAuth ? (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Password Sign-In</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md border border-emerald-500/45 bg-emerald-500/15 text-[10px] font-semibold text-emerald-500">
                      Enabled
                    </span>
                  </div>
                ) : (isGoogleAuthUser || !hasPasswordAuth) ? (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--text-main)] inline-flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-accent dark:text-accent-bright shrink-0" />
                          <span>Add Account Password</span>
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Signed in with Google — add a password to also sign in with email.
                        </p>
                      </div>
                      {!showAddPasswordForm && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddPasswordForm(true);
                            setAddPasswordError('');
                            setGoogleNewPassword('');
                            setGoogleConfirmPassword('');
                          }}
                          className="shrink-0 py-1.5 px-3 rounded-lg border border-accent/55 bg-accent/10 text-[11px] font-semibold text-accent dark:text-accent-bright hover:bg-accent/20 transition-colors"
                        >
                          Add Password
                        </button>
                      )}
                    </div>

                    {showAddPasswordForm && (
                      <form onSubmit={handleAddPasswordSubmit} className="space-y-2.5" noValidate>
                        <div>
                          <label
                            htmlFor="profile-google-new-password"
                            className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                          >
                            New Password * (min 6 chars)
                          </label>
                          <div className="relative">
                            <input
                              id="profile-google-new-password"
                              type={showGoogleNewPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              required
                              minLength={6}
                              value={googleNewPassword}
                              onChange={(e) => {
                                setGoogleNewPassword(e.target.value);
                                if (addPasswordError) setAddPasswordError('');
                              }}
                              placeholder="Create a password"
                              className="w-full min-h-[38px] pl-3 pr-9 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                            />
                            <button
                              type="button"
                              onClick={() => setShowGoogleNewPassword((prev) => !prev)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                              aria-label={showGoogleNewPassword ? 'Hide password' : 'Show password'}
                            >
                              {showGoogleNewPassword ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="profile-google-confirm-password"
                            className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                          >
                            Confirm Password *
                          </label>
                          <input
                            id="profile-google-confirm-password"
                            type={showGoogleNewPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={6}
                            value={googleConfirmPassword}
                            onChange={(e) => {
                              setGoogleConfirmPassword(e.target.value);
                              if (addPasswordError) setAddPasswordError('');
                            }}
                            placeholder="Re-enter password"
                            className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--bg-input)] border text-xs text-[var(--text-main)] focus:outline-none ${
                              googleConfirmPassword.length > 0 &&
                              googleConfirmPassword !== googleNewPassword
                                ? 'border-rose-500 focus:border-rose-500'
                                : 'border-[var(--border-subtle)] focus:border-accent'
                            }`}
                          />
                        </div>

                        {addPasswordError && (
                          <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-1.5">
                            {addPasswordError}
                          </p>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={savingGooglePassword}
                            className="flex-1 min-h-[38px] py-1.5 px-3 rounded-xl text-xs font-semibold cta-glow-red inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{savingGooglePassword ? 'Saving...' : 'Save Password'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowAddPasswordForm(false);
                              setGoogleNewPassword('');
                              setGoogleConfirmPassword('');
                              setAddPasswordError('');
                            }}
                            className="min-h-[38px] py-1.5 px-3 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ) : null}
              </div>
            )}

            {accountTab === 'edit' && (
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (savingProfile) return;
                    setProfileEditError('');
                    setSavingProfile(true);
                    try {
                      const res = await updateCustomerProfile({
                        firstName: editFirstName,
                        lastName: editLastName,
                        studentClass: editStudentClass,
                      });
                      if (!res.ok) {
                        setProfileEditError(res.error || 'Could not update profile.');
                      } else {
                        setAccountTab('info');
                      }
                    } finally {
                      setSavingProfile(false);
                    }
                  }}
                  className="space-y-3.5"
                  noValidate
                >
                  <p className="text-xs font-bold text-[var(--text-main)]">
                    Edit Name &amp; Class
                  </p>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="auth-edit-first-name"
                        className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                      >
                        First Name
                      </label>
                      <input
                        id="auth-edit-first-name"
                        type="text"
                        required
                        maxLength={60}
                        value={editFirstName}
                        onChange={(e) => {
                          setEditFirstName(e.target.value);
                          if (profileEditError) setProfileEditError('');
                        }}
                        placeholder="First name"
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-edit-last-name"
                        className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                      >
                        Last Name
                      </label>
                      <input
                        id="auth-edit-last-name"
                        type="text"
                        required
                        maxLength={60}
                        value={editLastName}
                        onChange={(e) => {
                          setEditLastName(e.target.value);
                          if (profileEditError) setProfileEditError('');
                        }}
                        placeholder="Last name"
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Class
                    </span>
                    <div className="grid grid-cols-4 gap-2">
                      {(['5', '6', '7', '8'] as StudentClassLevel[]).map((cls) => {
                        const selected = editStudentClass === cls;
                        return (
                          <button
                            key={cls}
                            type="button"
                            onClick={() => setEditStudentClass(cls)}
                            className={`min-h-[38px] py-1.5 px-2 rounded-xl border text-xs font-semibold transition-all ${
                              selected
                                ? 'border-accent bg-accent text-[var(--accent-cta-text)] shadow-sm'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-accent/60 hover:text-[var(--text-main)]'
                            }`}
                          >
                            Class {cls}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {profileEditError && (
                    <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-1.5">
                      {profileEditError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full min-h-[40px] py-2 px-3 rounded-xl text-xs font-semibold cta-glow-red inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{savingProfile ? 'Saving...' : 'Save Name & Class'}</span>
                  </button>
                </form>

                {!hasPasswordAuth && (
                  <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
                    <p className="text-xs font-bold text-[var(--text-main)] inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-accent dark:text-accent-bright" />
                      <span>Add Password for Email Sign-In</span>
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      You signed in with Google. Set a password so you can also sign in with your
                      email address and password.
                    </p>
                    <form onSubmit={handleAddPasswordSubmit} className="space-y-2.5" noValidate>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label
                            htmlFor="edit-google-new-password"
                            className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                          >
                            New Password *
                          </label>
                          <div className="relative">
                            <input
                              id="edit-google-new-password"
                              type={showGoogleNewPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              required
                              minLength={6}
                              value={googleNewPassword}
                              onChange={(e) => {
                                setGoogleNewPassword(e.target.value);
                                if (addPasswordError) setAddPasswordError('');
                              }}
                              placeholder="Min 6 characters"
                              className="w-full min-h-[38px] pl-3 pr-9 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                            />
                            <button
                              type="button"
                              onClick={() => setShowGoogleNewPassword((prev) => !prev)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                              aria-label={showGoogleNewPassword ? 'Hide password' : 'Show password'}
                            >
                              {showGoogleNewPassword ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                        <div>
                          <label
                            htmlFor="edit-google-confirm-password"
                            className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                          >
                            Confirm Password *
                          </label>
                          <input
                            id="edit-google-confirm-password"
                            type={showGoogleNewPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={6}
                            value={googleConfirmPassword}
                            onChange={(e) => {
                              setGoogleConfirmPassword(e.target.value);
                              if (addPasswordError) setAddPasswordError('');
                            }}
                            placeholder="Re-enter password"
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                          />
                        </div>
                      </div>
                      {addPasswordError && (
                        <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-1.5">
                          {addPasswordError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={savingGooglePassword}
                        className="w-full min-h-[38px] py-2 px-3 rounded-xl border border-accent/55 bg-accent/10 text-xs font-semibold text-accent dark:text-accent-bright hover:bg-accent/20 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>{savingGooglePassword ? 'Adding Password...' : 'Add Password'}</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

            {accountTab === '2fa' && (
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-accent dark:text-accent-bright" />
                    <span className="text-xs font-bold text-[var(--text-main)]">
                      Two-Factor Authentication (Gmail Code)
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                      is2faEnabled
                        ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-500'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-muted)]'
                    }`}
                  >
                    {is2faEnabled ? 'Enabled' : 'Off'}
                  </span>
                </div>

                {is2faEnabled ? (
                  <div className="space-y-2.5">
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      When signing in from a new browser session, a 6-digit verification code is sent
                      to <strong className="text-[var(--text-main)]">{demoUser.email}</strong>.
                    </p>
                    {mfaDisableMode ? (
                      <form onSubmit={handleConfirmDisable2fa} className="space-y-2.5" noValidate>
                        {emailSendNotice && (
                          <p className="text-[11px] font-medium text-emerald-500 bg-emerald-500/10 border border-emerald-500/35 rounded-lg px-2.5 py-1.5">
                            {emailSendNotice}
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Paste the 6-digit code sent to your Gmail:
                          </span>
                          <button
                            type="button"
                            onClick={() => void handlePasteCodeFromClipboard('disable')}
                            className="text-[11px] font-semibold text-accent dark:text-accent-bright inline-flex items-center gap-1 hover:underline"
                          >
                            <ClipboardPaste className="w-3 h-3" />
                            <span>Paste</span>
                          </button>
                        </div>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={mfaDisableCode}
                          onChange={(e) =>
                            setMfaDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          onPaste={(e) => {
                            const pasted = e.clipboardData
                              .getData('text')
                              .replace(/\D/g, '')
                              .slice(0, 6);
                            if (pasted) {
                              e.preventDefault();
                              setMfaDisableCode(pasted);
                            }
                          }}
                          placeholder="6-digit code from Gmail"
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-center text-sm font-mono-num tracking-[0.25em] text-[var(--text-main)] focus:outline-none focus:border-accent"
                        />
                        {error && (
                          <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-2">
                            {error}
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSendOrResendCode()}
                            disabled={sendingCode || cooldownSecondsLeft > 0}
                            className="text-[11px] font-semibold text-accent dark:text-accent-bright hover:underline disabled:opacity-50"
                          >
                            {sendingCode
                              ? 'Sending...'
                              : cooldownSecondsLeft > 0
                              ? `Resend in ${cooldownSecondsLeft}s`
                              : 'Resend Code'}
                          </button>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setMfaDisableMode(false);
                                setMfaDisableCode('');
                                setEmailSendNotice(null);
                                setError('');
                              }}
                              className="py-1.5 px-3 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={loading || mfaDisableCode.length !== 6}
                              className="py-1.5 px-3 rounded-xl bg-rose-500/15 border border-rose-500/45 text-xs font-semibold text-rose-500 disabled:opacity-60"
                            >
                              {loading ? 'Disabling...' : 'Confirm Disable'}
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStartDisable2fa()}
                        className="w-full py-2 px-3 rounded-xl border border-rose-500/35 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ShieldOff className="w-3.5 h-3.5" />
                        <span>Disable Email 2FA</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Add an extra layer of protection: require a 6-digit verification code sent to{' '}
                      <strong className="text-[var(--text-main)]">{demoUser.email}</strong> on every
                      new sign-in.
                    </p>
                    {emailOtpServiceConfigured === false && (
                      <p className="text-[11px] font-medium text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-500/35 rounded-xl px-3 py-2">
                        To send real Gmail inbox codes, add <strong>SMTP_USER</strong> and a 16-character
                        Gmail App Password (<strong>SMTP_PASS</strong>) in Settings → Secrets or
                        Vercel Environment Variables.
                      </p>
                    )}
                    {error && (
                      <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-2">
                        {error}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleEnableEmail2fa()}
                      className="w-full py-2 px-3 rounded-xl border border-accent/55 bg-accent/10 text-xs font-semibold text-accent dark:text-accent-bright hover:bg-accent/20 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{loading ? 'Enabling...' : 'Enable Gmail 2FA on Sign-In'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {accountTab === 'admin' && (
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-accent dark:text-accent-bright" />
                    <span className="text-xs font-bold text-[var(--text-main)]">
                      Admin Access
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                      isAdmin
                        ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-500'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-muted)]'
                    }`}
                  >
                    {isAdmin ? 'Unlocked' : 'Locked'}
                  </span>
                </div>

                {isAdmin ? (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Admin Access is active on your account. The Admin logo is now visible in the
                      store header, and you can manage products, orders, and stock.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAuthModalOpen(false);
                        setIsAdminModalOpen(true);
                      }}
                      className="w-full min-h-[40px] py-2 px-3 rounded-xl text-xs font-semibold cta-glow-red inline-flex items-center justify-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Open Admin Control Panel</span>
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (claimingAdmin) return;
                      setClaimAdminError('');
                      setClaimingAdmin(true);
                      try {
                        const res = await claimAdminAccessWithCode(claimAdminCodeInput);
                        if (!res.ok) {
                          setClaimAdminError(res.error || 'Could not verify admin access code.');
                        } else {
                          setClaimAdminCodeInput('');
                        }
                      } finally {
                        setClaimingAdmin(false);
                      }
                    }}
                    className="space-y-3"
                    noValidate
                  >
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Enter the 6-digit Admin Access Code to unlock Admin Access on this account.
                    </p>
                    <div>
                      <label
                        htmlFor="auth-account-admin-code"
                        className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                      >
                        6-Digit Admin Access Code
                      </label>
                      <input
                        id="auth-account-admin-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={claimAdminCodeInput}
                        onChange={(e) => {
                          setClaimAdminCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                          if (claimAdminError) setClaimAdminError('');
                        }}
                        placeholder="Enter 6-digit code"
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-center text-sm font-mono-num tracking-[0.25em] text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </div>

                    {claimAdminError && (
                      <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-1.5">
                        {claimAdminError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={claimingAdmin || claimAdminCodeInput.length !== 6}
                      className="w-full min-h-[40px] py-2 px-3 rounded-xl text-xs font-semibold cta-glow-red inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{claimingAdmin ? 'Verifying...' : 'Unlock Admin Access'}</span>
                    </button>
                  </form>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsAuthModalOpen(false);
                  navigate('track-order');
                }}
                className="py-2.5 px-3 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] hover:border-accent"
              >
                View My Orders
              </button>
              <button
                type="button"
                onClick={() => void logoutDemoUser()}
                className="py-2.5 px-3 rounded-xl bg-accent/15 border border-accent/40 text-xs font-semibold text-accent-bright inline-flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setGoogleError('');
                  setAccountConflict(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-accent text-[var(--accent-cta-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setGoogleError('');
                  setAccountConflict(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-accent text-[var(--accent-cta-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                Create Account
              </button>
            </div>

            {mode === 'login' ? (
              <div className="space-y-4">
                <form onSubmit={handleLoginSubmit} className="space-y-3.5" noValidate>
                  <div>
                    <label
                      htmlFor="auth-login-identifier"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                    >
                      Email or Username *
                    </label>
                    <input
                      id="auth-login-identifier"
                      type="text"
                      autoComplete="username"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="you@example.com or username"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-login-password"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                    >
                      Password *
                    </label>
                    <div className="relative">
                      <input
                        id="auth-login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full min-h-[42px] pl-3.5 pr-10 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                      >
                        {showLoginPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-2">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-sm font-semibold text-[var(--accent-cta-text)] cta-glow-red disabled:opacity-60"
                  >
                    {loading ? 'Signing In...' : 'Sign In'}
                  </button>
                </form>

                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                  <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                    Or
                  </span>
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                </div>

                <button
                  type="button"
                  onClick={() => void handleGoogleAuth()}
                  disabled={loading || googleLoading}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] hover:border-accent text-sm font-semibold text-[var(--text-main)] inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
                >
                  <GoogleMark />
                  <span>{googleLoading ? 'Connecting Google...' : 'Sign In with Google'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <form onSubmit={handleRegisterSubmit} className="space-y-3" noValidate>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="auth-reg-first-name"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                      >
                        First Name *
                      </label>
                      <input
                        id="auth-reg-first-name"
                        type="text"
                        autoComplete="given-name"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="First name"
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-reg-last-name"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                      >
                        Last Name *
                      </label>
                      <input
                        id="auth-reg-last-name"
                        type="text"
                        autoComplete="family-name"
                        required
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Last name"
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-reg-username"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                    >
                      Username *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono-num text-[var(--text-muted)]">
                        @
                      </span>
                      <input
                        id="auth-reg-username"
                        type="text"
                        autoComplete="username"
                        required
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value.replace(/\s+/g, ''));
                          if (usernameExistsNotice) setUsernameExistsNotice(null);
                          if (accountConflict === 'username' || accountConflict === 'both') {
                            setAccountConflict(null);
                            setError('');
                          }
                        }}
                        onBlur={() => void handleUsernameBlur()}
                        placeholder="user123"
                        className="w-full min-h-[40px] pl-8 pr-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm font-mono-num text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="auth-reg-email"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                      >
                        Email *
                      </label>
                      <input
                        id="auth-reg-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (accountConflict === 'email' || accountConflict === 'both') {
                            setAccountConflict(null);
                            setError('');
                          }
                        }}
                        placeholder="you@example.com"
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-reg-phone"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                      >
                        Phone *
                      </label>
                      <input
                        id="auth-reg-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="017XXXXXXXX"
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm font-mono-num text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Class *
                    </span>
                    <div
                      className="grid grid-cols-4 gap-2"
                      role="group"
                      aria-label="Select your class"
                    >
                      {CLASS_OPTIONS.map((cls) => {
                        const selected = studentClass === cls;
                        return (
                          <button
                            key={cls}
                            type="button"
                            onClick={() => setStudentClass(cls)}
                            aria-pressed={selected}
                            className={`min-h-[40px] py-2 px-2 rounded-xl border text-xs font-semibold transition-all ${
                              selected
                                ? 'border-accent bg-accent/15 text-accent dark:text-accent-bright shadow-[0_0_12px_rgba(var(--accent-rgb),0.22)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-accent/50 hover:text-[var(--text-main)]'
                            }`}
                          >
                            Class {cls}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="auth-reg-password"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                      >
                        Password * (min 6 chars)
                      </label>
                      <div className="relative">
                        <input
                          id="auth-reg-password"
                          type={showRegisterPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={6}
                          value={registerPassword}
                          onChange={(e) => setRegisterPassword(e.target.value)}
                          placeholder="Create password"
                          className="w-full min-h-[40px] pl-3.5 pr-10 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegisterPassword((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                          aria-label={showRegisterPassword ? 'Hide password' : 'Show password'}
                        >
                          {showRegisterPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-reg-confirm-password"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                      >
                        Re-enter Password *
                      </label>
                      <div className="relative">
                        <input
                          id="auth-reg-confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className={`w-full min-h-[40px] pl-3.5 pr-10 py-2 rounded-xl bg-[var(--bg-input)] border text-sm text-[var(--text-main)] focus:outline-none ${
                            confirmPassword.length > 0 && confirmPassword !== registerPassword
                              ? 'border-rose-500 focus:border-rose-500'
                              : 'border-[var(--border-subtle)] focus:border-accent'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                          aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {confirmPassword.length > 0 && confirmPassword !== registerPassword && (
                        <p className="text-[11px] font-medium text-rose-500 mt-1">
                          Passwords do not match
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label
                      htmlFor="auth-reg-is-admin"
                      className={`liquid-glass-toggle-card flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer select-none ${
                        isAdminSignupChecked ? 'liquid-glass-toggle-card-active' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          id="auth-reg-is-admin"
                          type="checkbox"
                          checked={isAdminSignupChecked}
                          onChange={(e) => {
                            const nextChecked = e.target.checked;
                            setIsAdminSignupChecked(nextChecked);
                            if (!nextChecked) {
                              setAdminCode('');
                              if (error) setError('');
                            }
                          }}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${
                            isAdminSignupChecked
                              ? 'border-accent bg-accent text-[var(--accent-cta-text)] shadow-[0_0_12px_rgba(var(--accent-rgb),0.45)]'
                              : 'border-black/25 dark:border-white/30 bg-white/55 dark:bg-white/10 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                        <span className="text-xs font-semibold text-[var(--text-main)]">
                          You Are Admin?
                        </span>
                      </div>
                      <ShieldCheck
                        className={`w-4 h-4 transition-colors ${
                          isAdminSignupChecked
                            ? 'text-accent dark:text-accent-bright'
                            : 'text-[var(--text-muted)]'
                        }`}
                      />
                    </label>

                    {isAdminSignupChecked && (
                      <div className="animate-modal-in pt-0.5">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label
                            htmlFor="auth-reg-admin-code"
                            className="block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Admin Access Code{' '}
                            <span className="text-[var(--text-muted)]">(Optional)</span>
                          </label>
                          <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                            6 digits
                          </span>
                        </div>
                        <input
                          id="auth-reg-admin-code"
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={6}
                          value={adminCode}
                          onChange={(e) => {
                            setAdminCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                            if (error) setError('');
                          }}
                          placeholder="Code"
                          className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm font-mono-num tracking-[0.2em] text-[var(--text-main)] focus:outline-none focus:border-accent"
                        />
                      </div>
                    )}
                  </div>

                  {activeConflictBanner ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-500/55 bg-amber-500/10 px-3.5 py-2.5 space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-amber-500">
                            Account Already Exists
                          </p>
                          <p className="text-xs text-[var(--text-main)] leading-relaxed">
                            {activeConflictBanner}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={switchToLoginWithHint}
                        className="text-xs font-semibold text-accent dark:text-accent-bright hover:underline"
                      >
                        Switch to Sign In →
                      </button>
                    </div>
                  ) : (
                    error && (
                      <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-2">
                        {error}
                      </p>
                    )
                  )}

                  <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-sm font-semibold text-[var(--accent-cta-text)] cta-glow-red disabled:opacity-60"
                  >
                    {loading ? 'Creating Account...' : 'Create Account'}
                  </button>
                </form>

                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                  <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                    Or
                  </span>
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                </div>

                <div className="space-y-2.5">
                  {googleError && (
                    <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-2">
                      {googleError}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleGoogleAuth()}
                    disabled={loading || googleLoading}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] hover:border-accent text-sm font-semibold text-[var(--text-main)] inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
                  >
                    <GoogleMark />
                    <span>{googleLoading ? 'Connecting Google...' : 'Sign Up with Google'}</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export const ToastBanner: React.FC = () => {
  const { toast } = useStore();
  if (!toast) return null;

  return (
    <div
      key={toast.id}
      className="animate-toast-in fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 max-w-sm mx-auto sm:mx-0 px-4 py-3 rounded-xl bg-[var(--bg-secondary)]/95 border border-accent/60 text-[var(--text-main)] shadow-[0_12px_32px_rgba(var(--accent-rgb),0.25)] flex items-center gap-2.5 text-sm backdrop-blur-md"
      role="status"
      aria-live="polite"
    >
      <CheckCircle2 className="w-4 h-4 text-accent-bright shrink-0" />
      <span>{toast.message}</span>
    </div>
  );
};
