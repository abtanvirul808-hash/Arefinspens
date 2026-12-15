import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  LogOut,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  NewProductColorInput,
  NewProductInput,
  useStore,
} from '../context/StoreContext';
import {
  formatFeaturedRemainingTime,
  getColorAvailableCount,
  getProductInkColors,
  getProductTotalAvailableCount,
  isOtherProduct,
  isProductCurrentlyFeatured,
  OTHER_PRODUCT_SUBCATEGORIES,
  PEN_CATEGORIES,
} from '../data/products';
import { CategoryId, InkColorOption, Product } from '../types';
import { AdminChatTab } from './AdminChatTab';
import { SafeImage } from './SafeImage';

const ORDER_STAGES = [
  { idx: 0, label: 'Order Placed' },
  { idx: 1, label: 'Order Confirmed' },
  { idx: 2, label: 'Preparing Order' },
  { idx: 3, label: 'Shipped' },
  { idx: 4, label: 'Delivered' },
];

const INK_COLOR_PRESETS: InkColorOption[] = [
  { id: 'black', name: 'Black', hex: '#111827' },
  { id: 'blue', name: 'Blue', hex: '#1D4ED8' },
  { id: 'sky-blue', name: 'Sky Blue', hex: '#0EA5E9' },
  { id: 'red', name: 'Red', hex: '#DC2626' },
  { id: 'green', name: 'Green', hex: '#059669' },
  { id: 'purple', name: 'Purple', hex: '#7C3AED' },
  { id: 'pink', name: 'Pink', hex: '#EC4899' },
  { id: 'orange', name: 'Orange', hex: '#EA580C' },
  { id: 'brown', name: 'Brown', hex: '#92400E' },
];

type AdminTab = 'orders' | 'products' | 'ratings' | 'chat';

interface EditableColorRow {
  id: string;
  name: string;
  hex: string;
  inStock: boolean;
  stockCount: string;
  image: string;
  inkColors: InkColorOption[];
}

interface ProductFormState {
  name: string;
  brand: string;
  category: Exclude<CategoryId, 'all' | 'all-pens'>;
  categoryLabel: string;
  priceBdt: string;
  originalPriceBdt: string;
  outOfStock: boolean;
  shortDescription: string;
  description: string;
  tipSize: string;
  inkType: string;
  bodyMaterial: string;
  featured: boolean;
  featuredDurationHours: string;
  featuredOrder: string;
  imagesText: string;
  colors: EditableColorRow[];
}

function createEmptyProductForm(): ProductFormState {
  return {
    name: '',
    brand: 'Arefin Mart',
    category: 'gel-pens',
    categoryLabel: 'Gel Pens',
    priceBdt: '',
    originalPriceBdt: '',
    outOfStock: false,
    shortDescription: '',
    description: '',
    tipSize: '0.5mm Needle',
    inkType: 'Smooth Gel Ink',
    bodyMaterial: 'Matte Polymer',
    featured: false,
    featuredDurationHours: '',
    featuredOrder: '',
    imagesText: '',
    colors: [
      {
        id: 'black',
        name: 'Obsidian Black',
        hex: '#18181B',
        inStock: true,
        stockCount: '25',
        image: '',
        inkColors: [{ id: 'black', name: 'Black', hex: '#111827' }],
      },
    ],
  };
}

function productToFormState(product: Product): ProductFormState {
  const remainingMs =
    product.featuredUntilMs && product.featuredUntilMs > Date.now()
      ? product.featuredUntilMs - Date.now()
      : 0;
  const remainingHours =
    remainingMs > 0 ? String(Math.max(1, Math.round(remainingMs / 3600000))) : '';

  return {
    name: product.name,
    brand: product.brand || 'Arefin Mart',
    category: product.category,
    categoryLabel: product.categoryLabel || '',
    priceBdt: String(product.priceBdt),
    originalPriceBdt: product.originalPriceBdt ? String(product.originalPriceBdt) : '',
    outOfStock: !product.inStock,
    shortDescription: product.shortDescription || '',
    description: product.description || '',
    tipSize: product.specs?.tipSize || '0.5mm Needle',
    inkType: product.specs?.inkType || 'Smooth Gel Ink',
    bodyMaterial: product.specs?.bodyMaterial || 'Matte Polymer',
    featured: Boolean(product.featured),
    featuredDurationHours: remainingHours,
    featuredOrder:
      typeof product.featuredOrder === 'number' && product.featuredOrder > 0
        ? String(product.featuredOrder)
        : '',
    imagesText: (product.images || []).join('\n'),
    colors:
      product.colors && product.colors.length > 0
        ? product.colors.map((c) => ({
            id: c.id,
            name: c.name,
            hex: c.hex || '#18181B',
            inStock: c.inStock,
            stockCount: String(
              typeof c.stockCount === 'number'
                ? c.stockCount
                : getColorAvailableCount(product, c)
            ),
            image: c.image || '',
            inkColors:
              Array.isArray(c.inkColors) && c.inkColors.length > 0
                ? c.inkColors
                : getProductInkColors(product),
          }))
        : createEmptyProductForm().colors,
  };
}

export const AdminModal: React.FC = () => {
  const {
    isAdminModalOpen,
    setIsAdminModalOpen,
    isAdmin,
    adminEmail,
    loginAdminWithGoogle,
    logoutAdmin,
    demoUser,
    products,
    addAdminProduct,
    updateAdminProduct,
    toggleProductOutOfStock,
    toggleProductColorStock,
    updateFeaturedProductsOrder,
    deleteAdminProduct,
    exportLiveProductsJson,
    adminOrders,
    updateOrderStage,
    deleteOrder,
    productRatings,
    deleteProductRating,
    showToast,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');

  // Google Admin sign-in state
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Orders tab state
  const [orderSearch, setOrderSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  // Products tab state
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('all');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(() =>
    createEmptyProductForm()
  );
  const [productFormError, setProductFormError] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);

  // Ratings tab state
  const [confirmDeleteRatingId, setConfirmDeleteRatingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdminModalOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAdminModalOpen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isAdminModalOpen, setIsAdminModalOpen]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return adminOrders.filter((ord) => {
      if (stageFilter !== 'all' && String(ord.currentStageIndex) !== stageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ord.orderId.toLowerCase().includes(q) ||
        ord.customerName.toLowerCase().includes(q) ||
        ord.phone.toLowerCase().includes(q) ||
        (ord.userEmail || '').toLowerCase().includes(q)
      );
    });
  }, [adminOrders, orderSearch, stageFilter]);

  const orderStats = useMemo(() => {
    let totalRevenue = 0;
    let delivered = 0;
    for (const o of adminOrders) {
      totalRevenue += Number(o.totalBdt) || 0;
      if (o.currentStageIndex >= 4) delivered += 1;
    }
    return {
      total: adminOrders.length,
      pending: adminOrders.length - delivered,
      delivered,
      totalRevenue,
    };
  }, [adminOrders]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productCategoryFilter !== 'all' && p.category !== productCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, productCategoryFilter]);

  const featuredProducts = useMemo(
    () => products.filter((p) => isProductCurrentlyFeatured(p)),
    [products]
  );

  const productNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      map.set(p.id, p.name);
    }
    return map;
  }, [products]);

  if (!isAdminModalOpen) return null;

  const handleGoogleAdminLogin = async () => {
    setAuthError('');
    setGoogleBusy(true);
    try {
      const res = await loginAdminWithGoogle();
      if (!res.ok && res.error) {
        setAuthError(res.error);
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const openAddProductForm = () => {
    setEditingProductId(null);
    setProductForm(createEmptyProductForm());
    setProductFormError('');
    setShowProductForm(true);
  };

  const openEditProductForm = (product: Product) => {
    setEditingProductId(product.id);
    setProductForm(productToFormState(product));
    setProductFormError('');
    setShowProductForm(true);
  };

  const handleExportCatalogJson = () => {
    const json = exportLiveProductsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arefin-mart-products-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Catalog JSON exported');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductFormError('');

    const priceNum = Number(productForm.priceBdt);
    const origPriceNum = productForm.originalPriceBdt
      ? Number(productForm.originalPriceBdt)
      : undefined;

    if (!productForm.name.trim()) {
      setProductFormError('Product name is required.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setProductFormError('Enter a valid selling price in BDT.');
      return;
    }

    const parsedImages = productForm.imagesText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const colorInputs: NewProductColorInput[] = productForm.colors
      .filter((c) => c.name.trim().length > 0)
      .map((c, idx) => {
        const count = Number.parseInt(c.stockCount, 10);
        const safeCount = Number.isFinite(count) ? Math.max(0, count) : 0;
        return {
          id:
            c.id?.trim() ||
            c.name
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-') ||
            `color-${idx + 1}`,
          name: c.name.trim(),
          hex: c.hex || '#18181B',
          inStock: c.inStock && safeCount > 0,
          stockCount: safeCount,
          image: c.image.trim() || undefined,
          inkColors: c.inkColors,
        };
      });

    if (colorInputs.length === 0) {
      setProductFormError('Add at least one color / option variant.');
      return;
    }

    const totalStock = colorInputs.reduce(
      (sum, c) => sum + (c.inStock ? c.stockCount || 0 : 0),
      0
    );

    const hoursNum = Number(productForm.featuredDurationHours);
    const featuredUntilMs =
      productForm.featured && Number.isFinite(hoursNum) && hoursNum > 0
        ? Date.now() + Math.round(hoursNum * 3600 * 1000)
        : undefined;

    const featuredOrderNum = Number(productForm.featuredOrder);

    const payload: NewProductInput = {
      name: productForm.name.trim(),
      brand: productForm.brand.trim() || 'Arefin Mart',
      category: productForm.category,
      categoryLabel: productForm.categoryLabel.trim() || undefined,
      priceBdt: Math.round(priceNum),
      originalPriceBdt:
        origPriceNum && Number.isFinite(origPriceNum) && origPriceNum > priceNum
          ? Math.round(origPriceNum)
          : undefined,
      stockCount: totalStock,
      outOfStock: productForm.outOfStock || totalStock <= 0,
      shortDescription:
        productForm.shortDescription.trim() || `${productForm.name.trim()} from Arefin Mart.`,
      description: productForm.description.trim() || undefined,
      tipSize: productForm.tipSize.trim() || undefined,
      inkType: productForm.inkType.trim() || undefined,
      bodyMaterial: productForm.bodyMaterial.trim() || undefined,
      featured: productForm.featured,
      featuredUntilMs,
      featuredOrder:
        productForm.featured && Number.isFinite(featuredOrderNum) && featuredOrderNum > 0
          ? Math.round(featuredOrderNum)
          : undefined,
      images: parsedImages,
      colors: colorInputs,
    };

    setSavingProduct(true);
    try {
      const res = editingProductId
        ? await updateAdminProduct(editingProductId, payload)
        : await addAdminProduct(payload);

      if (!res.ok) {
        setProductFormError(res.error || 'Could not save product.');
        return;
      }
      setShowProductForm(false);
      setEditingProductId(null);
    } finally {
      setSavingProduct(false);
    }
  };

  const addColorVariantRow = () => {
    setProductForm((prev) => ({
      ...prev,
      colors: [
        ...prev.colors,
        {
          id: `variant-${Date.now().toString(36)}`,
          name: '',
          hex: '#DC2626',
          inStock: true,
          stockCount: '20',
          image: '',
          inkColors: [{ id: 'black', name: 'Black', hex: '#111827' }],
        },
      ],
    }));
  };

  const updateColorVariantRow = (index: number, patch: Partial<EditableColorRow>) => {
    setProductForm((prev) => ({
      ...prev,
      colors: prev.colors.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    }));
  };

  const toggleVariantInkColor = (variantIndex: number, ink: InkColorOption) => {
    setProductForm((prev) => ({
      ...prev,
      colors: prev.colors.map((row, idx) => {
        if (idx !== variantIndex) return row;
        const exists = row.inkColors.some((i) => i.id === ink.id);
        if (exists && row.inkColors.length <= 1) return row;
        const nextInks = exists
          ? row.inkColors.filter((i) => i.id !== ink.id)
          : [...row.inkColors, ink];
        return { ...row, inkColors: nextInks };
      }),
    }));
  };

  const moveFeaturedOrder = async (productId: string, direction: -1 | 1) => {
    const ids = featuredProducts.map((p) => p.id);
    const idx = ids.indexOf(productId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= ids.length) return;
    const next = [...ids];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    await updateFeaturedProductsOrder(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Panel"
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/35 flex items-center justify-center text-accent dark:text-accent-bright shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)] truncate">
                Arefin Mart Admin Panel
              </h2>
              <p className="text-xs text-[var(--text-muted)] truncate">
                {isAdmin
                  ? adminEmail || demoUser?.email || 'Cloud Admin Active'
                  : 'Authorized Admin Google Sign-In required'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => void logoutAdmin()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-500 hover:border-rose-500/45 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsAdminModalOpen(false)}
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close Admin Panel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Locked State: Authorized Google Admin Sign-In */}
        {!isAdmin ? (
          <div className="p-5 sm:p-8 overflow-y-auto flex-1 flex items-center justify-center">
            <div className="w-full max-w-md p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-accent/15 border border-accent/35 flex items-center justify-center text-accent dark:text-accent-bright shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-main)]">
                    Admin Sign In
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Authorized store admin account only
                  </p>
                </div>
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Sign in with your authorized Arefin Mart admin Google account to manage Orders,
                Products, Ratings, and Support Chat.
              </p>

              {authError && (
                <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-500 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleGoogleAdminLogin()}
                disabled={googleBusy}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-bold text-[var(--accent-cta-text)] cta-glow-red disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{googleBusy ? 'Connecting Google...' : 'Sign In with Google'}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="px-4 sm:px-6 pt-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'orders', label: 'Orders', icon: ShoppingCart, count: adminOrders.length },
                  { id: 'products', label: 'Products', icon: Package, count: products.length },
                  { id: 'ratings', label: 'Ratings', icon: Star, count: productRatings.length },
                  { id: 'chat', label: 'Support Chat', icon: MessageSquare },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2.5 border-b-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'border-accent text-accent dark:text-accent-bright'
                        : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {'count' in tab && typeof tab.count === 'number' && (
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-card-elevated)] text-[10px] font-mono-num text-[var(--text-muted)]">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
              {/* ORDERS TAB */}
              {activeTab === 'orders' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                      <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Total Orders
                      </p>
                      <p className="text-xl font-bold font-mono-num text-[var(--text-main)] mt-1">
                        {orderStats.total}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                      <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                        In Progress
                      </p>
                      <p className="text-xl font-bold font-mono-num text-amber-500 mt-1">
                        {orderStats.pending}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                      <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Delivered
                      </p>
                      <p className="text-xl font-bold font-mono-num text-emerald-500 mt-1">
                        {orderStats.delivered}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                      <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Total Value
                      </p>
                      <p className="text-xl font-bold font-mono-num text-[var(--text-main)] mt-1">
                        ৳{orderStats.totalRevenue.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Search by order ID, customer, phone..."
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </div>
                    <select
                      value={stageFilter}
                      onChange={(e) => setStageFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] focus:outline-none focus:border-accent"
                    >
                      <option value="all">All Stages</option>
                      {ORDER_STAGES.map((st) => (
                        <option key={st.idx} value={String(st.idx)}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="p-8 text-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                      No matching orders found.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredOrders.map((ord) => (
                        <div
                          key={ord.orderId}
                          className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold font-mono-num text-accent dark:text-accent-bright">
                                {ord.orderId}
                              </span>
                              <span className="text-xs font-bold text-[var(--text-main)]">
                                {ord.customerName}
                              </span>
                              <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                                {ord.phone}
                              </span>
                              {ord.academyClass && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-card-elevated)] text-[10px] font-semibold text-[var(--text-secondary)]">
                                  Class {ord.academyClass}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                              {ord.itemsSummary}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {ord.city} — {ord.address} •{' '}
                              <span className="font-mono-num">
                                ৳{Number(ord.totalBdt || 0).toLocaleString()}
                              </span>{' '}
                              • {ord.placedAt}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <select
                              value={ord.currentStageIndex}
                              onChange={(e) =>
                                void updateOrderStage(ord.orderId, Number(e.target.value))
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] focus:outline-none focus:border-accent"
                            >
                              {ORDER_STAGES.map((st) => (
                                <option key={st.idx} value={st.idx}>
                                  {st.label}
                                </option>
                              ))}
                            </select>

                            {confirmDeleteOrderId === ord.orderId ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void deleteOrder(ord.orderId);
                                    setConfirmDeleteOrderId(null);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-500 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteOrderId(null)}
                                  className="px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOrderId(ord.orderId)}
                                className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer"
                                aria-label={`Delete order ${ord.orderId}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PRODUCTS TAB */}
              {activeTab === 'products' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={productSearch}
                          onChange={(e) => setProductSearch(e.target.value)}
                          placeholder="Search products..."
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                        />
                      </div>
                      <select
                        value={productCategoryFilter}
                        onChange={(e) => setProductCategoryFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] focus:outline-none focus:border-accent"
                      >
                        <option value="all">All Categories</option>
                        {PEN_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                        <option value="other-products">Other Products</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportCatalogJson}
                        className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={openAddProductForm}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--accent-cta-text)] cta-glow-red inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Product
                      </button>
                    </div>
                  </div>

                  {/* Product Add/Edit Form */}
                  {showProductForm && (
                    <form
                      onSubmit={handleSaveProduct}
                      className="p-4 sm:p-5 rounded-2xl border border-accent/40 bg-[var(--bg-card)] space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[var(--text-main)]">
                          {editingProductId ? 'Edit Product' : 'Add New Product'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setShowProductForm(false);
                            setEditingProductId(null);
                          }}
                          className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      {productFormError && (
                        <p className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-500">
                          {productFormError}
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="block space-y-1 sm:col-span-2">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">
                            Product Name
                          </span>
                          <input
                            type="text"
                            value={productForm.name}
                            onChange={(e) =>
                              setProductForm((prev) => ({ ...prev, name: e.target.value }))
                            }
                            placeholder="e.g. Pilot G2 0.5mm Gel Pen"
                            required
                            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">
                            Brand
                          </span>
                          <input
                            type="text"
                            value={productForm.brand}
                            onChange={(e) =>
                              setProductForm((prev) => ({ ...prev, brand: e.target.value }))
                            }
                            placeholder="Arefin Mart"
                            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">
                            Category
                          </span>
                          <select
                            value={productForm.category}
                            onChange={(e) => {
                              const nextCat = e.target.value as Exclude<
                                CategoryId,
                                'all' | 'all-pens'
                              >;
                              const matched = PEN_CATEGORIES.find((c) => c.id === nextCat);
                              setProductForm((prev) => ({
                                ...prev,
                                category: nextCat,
                                categoryLabel:
                                  nextCat === 'other-products'
                                    ? OTHER_PRODUCT_SUBCATEGORIES[0]
                                    : matched?.label || 'Gel Pens',
                              }));
                            }}
                            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                          >
                            {PEN_CATEGORIES.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                            <option value="other-products">Other Products</option>
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">
                            Display Label
                          </span>
                          {productForm.category === 'other-products' ? (
                            <select
                              value={productForm.categoryLabel}
                              onChange={(e) =>
                                setProductForm((prev) => ({
                                  ...prev,
                                  categoryLabel: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                            >
                              {OTHER_PRODUCT_SUBCATEGORIES.map((sub) => (
                                <option key={sub} value={sub}>
                                  {sub}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={productForm.categoryLabel}
                              onChange={(e) =>
                                setProductForm((prev) => ({
                                  ...prev,
                                  categoryLabel: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                            />
                          )}
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">
                            Price (৳ BDT)
                          </span>
                          <input
                            type="number"
                            min={1}
                            value={productForm.priceBdt}
                            onChange={(e) =>
                              setProductForm((prev) => ({ ...prev, priceBdt: e.target.value }))
                            }
                            required
                            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm font-mono-num text-[var(--text-main)] focus:outline-none focus:border-accent"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">
                            Compare Price (Optional)
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={productForm.originalPriceBdt}
                            onChange={(e) =>
                              setProductForm((prev) => ({
                                ...prev,
                                originalPriceBdt: e.target.value,
                              }))
                            }
                            placeholder="e.g. 250"
                            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm font-mono-num text-[var(--text-main)] focus:outline-none focus:border-accent"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">
                            Short Description
                          </span>
                          <input
                            type="text"
                            value={productForm.shortDescription}
                            onChange={(e) =>
                              setProductForm((prev) => ({
                                ...prev,
                                shortDescription: e.target.value,
                              }))
                            }
                            placeholder="Crisp quick-dry gel pen for smooth notes."
                            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">
                            Image URLs (one per line)
                          </span>
                          <textarea
                            rows={2}
                            value={productForm.imagesText}
                            onChange={(e) =>
                              setProductForm((prev) => ({ ...prev, imagesText: e.target.value }))
                            }
                            placeholder="https://..."
                            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                          />
                        </label>
                      </div>

                      {!isOtherProduct({ category: productForm.category }) && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-[var(--text-secondary)]">
                              Tip Size
                            </span>
                            <input
                              type="text"
                              value={productForm.tipSize}
                              onChange={(e) =>
                                setProductForm((prev) => ({ ...prev, tipSize: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-[var(--text-secondary)]">
                              Ink Type
                            </span>
                            <input
                              type="text"
                              value={productForm.inkType}
                              onChange={(e) =>
                                setProductForm((prev) => ({ ...prev, inkType: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-[var(--text-secondary)]">
                              Body Material
                            </span>
                            <input
                              type="text"
                              value={productForm.bodyMaterial}
                              onChange={(e) =>
                                setProductForm((prev) => ({
                                  ...prev,
                                  bodyMaterial: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                            />
                          </label>
                        </div>
                      )}

                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-[var(--text-secondary)]">
                          Full Description
                        </span>
                        <textarea
                          rows={2}
                          value={productForm.description}
                          onChange={(e) =>
                            setProductForm((prev) => ({ ...prev, description: e.target.value }))
                          }
                          placeholder="Detailed product notes..."
                          className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                        />
                      </label>

                      {/* Featured & Stock Flags */}
                      <div className="flex flex-wrap items-center gap-4 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-main)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={productForm.featured}
                            onChange={(e) =>
                              setProductForm((prev) => ({ ...prev, featured: e.target.checked }))
                            }
                            className="accent-[var(--accent-primary)]"
                          />
                          Featured on Homepage
                        </label>

                        {productForm.featured && (
                          <>
                            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                              <span>Order:</span>
                              <input
                                type="number"
                                min={1}
                                value={productForm.featuredOrder}
                                onChange={(e) =>
                                  setProductForm((prev) => ({
                                    ...prev,
                                    featuredOrder: e.target.value,
                                  }))
                                }
                                placeholder="Auto"
                                className="w-16 px-2 py-1 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-mono-num text-[var(--text-main)]"
                              />
                            </label>
                            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                              <span>Expires (hrs):</span>
                              <input
                                type="number"
                                min={1}
                                value={productForm.featuredDurationHours}
                                onChange={(e) =>
                                  setProductForm((prev) => ({
                                    ...prev,
                                    featuredDurationHours: e.target.value,
                                  }))
                                }
                                placeholder="Never"
                                className="w-20 px-2 py-1 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-mono-num text-[var(--text-main)]"
                              />
                            </label>
                          </>
                        )}

                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-main)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={productForm.outOfStock}
                            onChange={(e) =>
                              setProductForm((prev) => ({ ...prev, outOfStock: e.target.checked }))
                            }
                            className="accent-[var(--accent-primary)]"
                          />
                          Mark Entire Product Out of Stock
                        </label>
                      </div>

                      {/* Color / Variant Rows */}
                      <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[var(--text-main)]">
                            Color / Option Variants
                          </span>
                          <button
                            type="button"
                            onClick={addColorVariantRow}
                            className="px-2.5 py-1 rounded-lg border border-accent/40 bg-accent/10 text-[11px] font-bold text-accent dark:text-accent-bright inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Add Variant
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {productForm.colors.map((c, idx) => (
                            <div
                              key={`${c.id}-${idx}`}
                              className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]/35 space-y-2.5"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <div className="sm:col-span-4 flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={c.hex}
                                    onChange={(e) =>
                                      updateColorVariantRow(idx, { hex: e.target.value })
                                    }
                                    className="w-8 h-8 rounded cursor-pointer bg-transparent border border-[var(--border-subtle)] shrink-0"
                                  />
                                  <input
                                    type="text"
                                    value={c.name}
                                    onChange={(e) =>
                                      updateColorVariantRow(idx, { name: e.target.value })
                                    }
                                    placeholder="Color / Option name"
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                                  />
                                </div>

                                <div className="sm:col-span-2">
                                  <input
                                    type="number"
                                    min={0}
                                    value={c.stockCount}
                                    onChange={(e) =>
                                      updateColorVariantRow(idx, { stockCount: e.target.value })
                                    }
                                    placeholder="Stock"
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-mono-num text-[var(--text-main)]"
                                  />
                                </div>

                                <div className="sm:col-span-4">
                                  <input
                                    type="url"
                                    value={c.image}
                                    onChange={(e) =>
                                      updateColorVariantRow(idx, { image: e.target.value })
                                    }
                                    placeholder="Variant image URL (optional)"
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                                  />
                                </div>

                                <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateColorVariantRow(idx, { inStock: !c.inStock })
                                    }
                                    className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                                      c.inStock
                                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                                        : 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                                    }`}
                                  >
                                    {c.inStock ? 'In Stock' : 'Out'}
                                  </button>
                                  {productForm.colors.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setProductForm((prev) => ({
                                          ...prev,
                                          colors: prev.colors.filter((_, i) => i !== idx),
                                        }))
                                      }
                                      className="p-1 text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                                      aria-label="Remove variant"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {!isOtherProduct({ category: productForm.category }) && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-semibold text-[var(--text-muted)] mr-1">
                                    Ink Colors:
                                  </span>
                                  {INK_COLOR_PRESETS.map((ink) => {
                                    const active = c.inkColors.some((i) => i.id === ink.id);
                                    return (
                                      <button
                                        key={ink.id}
                                        type="button"
                                        onClick={() => toggleVariantInkColor(idx, ink)}
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border inline-flex items-center gap-1 cursor-pointer ${
                                          active
                                            ? 'border-accent bg-accent/15 text-[var(--text-main)]'
                                            : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                                        }`}
                                      >
                                        <span
                                          className="w-2 h-2 rounded-full"
                                          style={{ backgroundColor: ink.hex }}
                                        />
                                        {ink.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="submit"
                          disabled={savingProduct}
                          className="px-5 py-2.5 rounded-xl text-xs font-bold text-[var(--accent-cta-text)] cta-glow-red disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {savingProduct
                            ? 'Saving Product...'
                            : editingProductId
                            ? 'Update Product'
                            : 'Create Product'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Featured Product Order Quick Controls */}
                  {featuredProducts.length > 1 && (
                    <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-2">
                      <p className="text-xs font-bold text-[var(--text-main)]">
                        Homepage Featured Order ({featuredProducts.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {featuredProducts.map((fp, idx) => (
                          <div
                            key={fp.id}
                            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]/40 flex items-center gap-1.5 text-xs"
                          >
                            <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                              #{idx + 1}
                            </span>
                            <span className="font-semibold text-[var(--text-main)] max-w-[140px] truncate">
                              {fp.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => void moveFeaturedOrder(fp.id, -1)}
                              disabled={idx === 0}
                              className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                              aria-label={`Move ${fp.name} earlier`}
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void moveFeaturedOrder(fp.id, 1)}
                              disabled={idx === featuredProducts.length - 1}
                              className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                              aria-label={`Move ${fp.name} later`}
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Product List */}
                  {filteredProducts.length === 0 ? (
                    <div className="p-8 text-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                      No products match this filter.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredProducts.map((product) => {
                        const totalStock = getProductTotalAvailableCount(product);
                        const isFeat = isProductCurrentlyFeatured(product);
                        return (
                          <div
                            key={product.id}
                            className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="w-14 h-14 rounded-lg overflow-hidden border border-[var(--border-subtle)] shrink-0">
                                <SafeImage
                                  src={product.images?.[0]}
                                  alt={product.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>

                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-sm font-bold text-[var(--text-main)] truncate">
                                    {product.name}
                                  </p>
                                  {isFeat && (
                                    <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent dark:text-accent-bright text-[10px] font-bold">
                                      Featured
                                      {product.featuredUntilMs
                                        ? ` (${formatFeaturedRemainingTime(
                                            product.featuredUntilMs
                                          )})`
                                        : ''}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[var(--text-secondary)] font-mono-num">
                                  ৳{product.priceBdt.toLocaleString()} • {product.categoryLabel} •
                                  Stock: {totalStock}
                                </p>

                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {product.colors.map((c) => {
                                    const count = getColorAvailableCount(product, c);
                                    return (
                                      <button
                                        key={c.id}
                                        type="button"
                                        onClick={() =>
                                          void toggleProductColorStock(product.id, c.id)
                                        }
                                        title="Toggle color availability"
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border inline-flex items-center gap-1 cursor-pointer ${
                                          c.inStock && count > 0
                                            ? 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                                            : 'border-rose-500/35 bg-rose-500/10 text-rose-500 line-through'
                                        }`}
                                      >
                                        <span
                                          className="w-2 h-2 rounded-full"
                                          style={{ backgroundColor: c.hex }}
                                        />
                                        {c.name} ({count})
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void toggleProductOutOfStock(product.id)}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                  product.inStock
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                                    : 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                                }`}
                              >
                                {product.inStock ? 'In Stock' : 'Out of Stock'}
                              </button>

                              <button
                                type="button"
                                onClick={() => openEditProductForm(product)}
                                className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:border-accent transition-colors cursor-pointer"
                                aria-label={`Edit ${product.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              {confirmDeleteProductId === product.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void deleteAdminProduct(product.id);
                                      setConfirmDeleteProductId(null);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteProductId(null)}
                                    className="px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProductId(product.id)}
                                  className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer"
                                  aria-label={`Delete ${product.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* RATINGS TAB */}
              {activeTab === 'ratings' && (
                <div className="space-y-3">
                  {productRatings.length === 0 ? (
                    <div className="p-8 text-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                      No customer product ratings submitted yet.
                    </div>
                  ) : (
                    productRatings.map((rating) => (
                      <div
                        key={rating.id}
                        className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[var(--text-main)]">
                              {productNameById.get(rating.productId) || rating.productId}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-amber-400 text-xs font-bold font-mono-num">
                              <Star className="w-3.5 h-3.5 fill-amber-400" />
                              {rating.rating}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              by {rating.customerName}
                            </span>
                          </div>
                          {rating.comment && (
                            <p className="text-xs text-[var(--text-secondary)]">
                              {rating.comment}
                            </p>
                          )}
                        </div>

                        <div className="shrink-0">
                          {confirmDeleteRatingId === rating.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteProductRating(rating.id);
                                  setConfirmDeleteRatingId(null);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRatingId(null)}
                                className="px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRatingId(rating.id)}
                              className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer"
                              aria-label="Delete rating"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* SUPPORT CHAT TAB */}
              {activeTab === 'chat' && <AdminChatTab />}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
