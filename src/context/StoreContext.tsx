import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CartItem,
  CategoryId,
  ChatWidgetConfig,
  DemoUser,
  InfoTopic,
  InkColorOption,
  OrderLineItem,
  PageRoute,
  Product,
  ProductRating,
  RegisterCustomerInput,
  StorePreferences,
  StudentClassLevel,
  TrackedOrder,
} from '../types';
import {
  CATALOGUE_CATEGORIES,
  getColorAvailableCount,
  getVariantInkColors,
  isOtherProduct,
  PRODUCTS,
  sortFeaturedProducts,
} from '../data/products';
import {
  auth,
  db,
  formatLiveSyncError,
  googleProvider,
  handleFirestoreError,
  isAuthorizedAdminEmail,
  OperationType,
} from '../firebase';
import { parseOrderSummaryItems } from '../utils/orderItems';
import {
  DEFAULT_CHAT_WIDGET_CONFIG,
  sanitizeChatWidgetConfig,
} from '../utils/chatWidget';
import { applyDynamicFavicon } from '../utils/themeFavicon';
import {
  clearAuthActionParamsFromUrl,
  consumeAuthActionToken,
  createAuthActionToken,
  parseAuthActionParamsFromLocation,
  ParsedAuthActionLocation,
} from '../utils/authActionLinks';

interface ToastState {
  id: number;
  message: string;
}

export interface NewProductColorInput {
  id?: string;
  name: string;
  hex: string;
  inStock?: boolean;
  stockCount?: number;
  image?: string;
  inkColors?: InkColorOption[];
}

export interface NewProductInput {
  name: string;
  brand?: string;
  category: Exclude<CategoryId, 'all' | 'all-pens'>;
  categoryLabel?: string;
  priceBdt: number;
  originalPriceBdt?: number;
  stockCount: number;
  outOfStock?: boolean;
  shortDescription: string;
  description?: string;
  tipSize?: string;
  inkType?: string;
  inkColor?: string;
  inkColorHex?: string;
  inkColors?: InkColorOption[];
  bodyMaterial?: string;
  featured?: boolean;
  featuredUntilMs?: number;
  featuredOrder?: number;
  images: string[];
  colors: NewProductColorInput[];
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  conflictType?: 'username' | 'email' | 'both' | 'operation-not-allowed';
  requiresEmailCode?: boolean;
  emailSent?: boolean;
  code?: string;
  cooldownSeconds?: number;
  retryAfterSec?: number;
}

export interface PendingEmailVerification {
  uid: string;
  email: string;
  reason: 'verify-email';
}

interface StoreContextValue {
  route: PageRoute;
  selectedCategory: CategoryId;
  selectedProductSlug: string;
  infoTopic: InfoTopic;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  navigate: (
    route: PageRoute,
    options?: {
      category?: CategoryId;
      productSlug?: string;
      infoTopic?: InfoTopic;
      scrollToTop?: boolean;
    }
  ) => void;

  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (open: boolean) => void;
  addToCart: (
    product: Product,
    colorId?: string,
    quantity?: number,
    openDrawer?: boolean,
    inkColorId?: string
  ) => void;
  updateCartQuantity: (key: string, quantity: number) => void;
  updateCartItemVariant: (
    key: string,
    nextColorId: string,
    nextInkColorId: string
  ) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;

  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  isWishlisted: (productId: string) => boolean;

  preferences: StorePreferences;
  toggleTheme: () => void;
  updatePreferences: (patch: Partial<StorePreferences>) => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;

  products: Product[];
  isCatalogLoading: boolean;
  isCloudSynced: boolean;
  hasUnpublishedProductChanges: boolean;
  exportLiveProductsJson: () => string;
  syncWithLiveCatalog: () => Promise<void>;
  addAdminProduct: (
    input: NewProductInput
  ) => Promise<{ ok: boolean; error?: string; product?: Product }>;
  updateAdminProduct: (
    productId: string,
    input: NewProductInput
  ) => Promise<{ ok: boolean; error?: string; product?: Product }>;
  toggleProductOutOfStock: (productId: string) => Promise<void>;
  toggleProductColorStock: (productId: string, colorId: string) => Promise<void>;
  updateFeaturedProductsOrder: (orderedProductIds: string[]) => Promise<void>;
  deleteAdminProduct: (productId: string) => Promise<void>;

  productRatings: ProductRating[];
  submitProductRating: (
    productId: string,
    rating: number,
    comment?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteProductRating: (ratingId: string) => Promise<{ ok: boolean; error?: string }>;

  orders: TrackedOrder[];
  adminOrders: TrackedOrder[];
  nextOrderId: string;
  createOrder: (order: TrackedOrder) => Promise<TrackedOrder>;
  findOrder: (orderId: string, phone: string) => Promise<TrackedOrder | undefined>;
  updateOrderStage: (orderId: string, stageIndex: number) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;

  demoUser: DemoUser | null;
  isCustomerSignedIn: boolean;
  authLoading: boolean;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  loginDemoUser: (
    name: string,
    email: string,
    phone: string
  ) => Promise<AuthActionResult>;
  registerCustomerWithEmail: (input: RegisterCustomerInput) => Promise<AuthActionResult>;
  loginCustomerWithCredentials: (
    identifier: string,
    password: string
  ) => Promise<AuthActionResult>;
  checkUsernameAvailability: (
    username: string
  ) => Promise<{ available: boolean; normalized: string }>;
  loginCustomerWithGoogle: (
    phone?: string,
    options?: { isSignUp?: boolean; adminCode?: string }
  ) => Promise<AuthActionResult>;
  updateCustomerProfile: (input: {
    firstName: string;
    lastName: string;
    studentClass: StudentClassLevel;
  }) => Promise<AuthActionResult>;
  hasPasswordAuth: boolean;
  isGoogleAuthUser: boolean;
  addPasswordToGoogleAccount: (password: string) => Promise<AuthActionResult>;
  logoutDemoUser: () => Promise<void>;
  isEmailOtpVerified: boolean;
  emailOtpServiceConfigured: boolean;
  pendingEmailVerification: PendingEmailVerification | null;
  emailOtpCooldownUntilMs: number;
  isUnverifiedBlocked: boolean;
  unverifiedUserEmail: string | null;
  emailVerificationCooldownUntilMs: number;
  emailVerificationExpiresAtMs: number;
  passwordResetCooldownUntilMs: number;
  passwordResetExpiresAtMs: number;
  activeAuthAction: ParsedAuthActionLocation | null;
  dismissAuthAction: () => void;
  authModalRequestedMode: 'login' | 'register' | 'forgot-password' | null;
  clearAuthModalRequestedMode: () => void;
  openForgotPasswordFlow: () => void;
  resendFirebaseVerificationEmail: () => Promise<AuthActionResult>;
  refreshFirebaseEmailVerification: (options?: { silent?: boolean }) => Promise<AuthActionResult>;
  sendPasswordReset: (identifierOrEmail: string) => Promise<AuthActionResult>;
  sendEmailVerificationCode: () => Promise<AuthActionResult>;
  verifyEmailCode: (code: string) => Promise<AuthActionResult>;
  cancelEmailVerification: () => Promise<void>;

  isAdmin: boolean;
  isFirebaseAdmin: boolean;
  adminEmail: string | null;
  adminCodeStatus: { configured: boolean; source: 'env' | 'claimed' | 'none'; envFormatValid?: boolean };
  setupSignupAdminCode: (code: string) => Promise<AuthActionResult>;
  claimAdminAccessWithCode: (code: string) => Promise<AuthActionResult>;
  pendingGoogleAdminPrompt: boolean;
  completeGoogleAdminPrompt: (choice: 'customer' | 'admin') => void;
  isAdminModalOpen: boolean;
  setIsAdminModalOpen: (open: boolean) => void;
  loginAdmin: (email: string, password: string) => { ok: boolean; error?: string };
  loginAdminWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  logoutAdmin: () => Promise<void>;

  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;

  chatWidgetConfig: ChatWidgetConfig;
  updateChatWidgetConfig: (
    next: ChatWidgetConfig
  ) => Promise<{ ok: boolean; error?: string }>;

  toast: ToastState | null;
  showToast: (message: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const STORAGE_KEYS = {
  cart: 'arefin_pen_cart_v1',
  wishlist: 'arefin_pen_wishlist_v1',
  prefs: 'arefin_pen_prefs_v1',
  user: 'arefin_pen_demo_user_v1',
  orders: 'arefin_pen_demo_orders_v1',
  deletedOrders: 'arefin_pen_deleted_orders_v1',
  orderStages: 'arefin_pen_order_stages_v1',
  customProducts: 'arefin_pen_custom_products_v1',
  productOverrides: 'arefin_pen_product_overrides_v1',
  deletedProducts: 'arefin_pen_deleted_products_v1',
  catalogDraftAt: 'arefin_pen_catalog_draft_at_v1',
  userPhones: 'arefin_pen_user_phones_v1',
  chatWidget: 'arefin_pen_chat_widget_v1',
  cloudProductsCache: 'arefin_pen_cloud_products_cache_v1',
  verifyLinkMeta: 'arefin_pen_verify_link_meta_v1',
};

const STAGE_LABELS = [
  'Order Placed',
  'Order Confirmed',
  'Preparing Your Order',
  'Shipped',
  'Delivered',
];

const DEFAULT_PREFS: StorePreferences = {
  theme: 'dark',
  accentColor: 'red',
  liquidGlassColor: 'theme',
  customLiquidGlassHex: '#ff1428',
  reducedMotion: false,
  textSize: 'standard',
};

function parseSerialNumber(orderId: string): number {
  const match = orderId.trim().match(/^#?(\d+)$/);
  return match ? Number.parseInt(match[1], 10) : 0;
}

function slugifyProductName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'pen';
}

function extractTimestampMs(value: unknown): number | undefined {
  if (!value) return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof value === 'object') {
    const ts = value as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof ts.toMillis === 'function') {
      return ts.toMillis();
    }
    if (typeof ts.seconds === 'number') {
      return ts.seconds * 1000 + Math.floor((ts.nanoseconds || 0) / 1e6);
    }
  }
  return undefined;
}

function normalizeInkColorsList(
  inkColors?: InkColorOption[],
  fallbackName?: string,
  fallbackHex?: string
): InkColorOption[] {
  const seen = new Set<string>();
  const list: InkColorOption[] = [];

  if (Array.isArray(inkColors)) {
    for (const item of inkColors) {
      const name = item?.name?.trim().slice(0, 40);
      if (!name) continue;
      const dedupeKey = name.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      list.push({
        id: item.id?.trim() || slugifyProductName(name),
        name,
        hex: item.hex?.trim() || '#111827',
      });
      if (list.length >= 12) break;
    }
  }

  if (list.length === 0) {
    const safeName = fallbackName?.trim().slice(0, 40) || 'Black';
    list.push({
      id: slugifyProductName(safeName),
      name: safeName,
      hex: fallbackHex?.trim() || '#111827',
    });
  }

  return list;
}

function sanitizeColorsForFirestore(
  product: Product,
  colors: Product['colors']
): Record<string, unknown>[] {
  const otherItem = isOtherProduct(product);
  return colors.slice(0, 12).map((c, idx) => {
    const rawCount =
      typeof c.stockCount === 'number' && Number.isFinite(c.stockCount)
        ? Math.max(0, Math.round(c.stockCount))
        : c.inStock
        ? getColorAvailableCount(product, c)
        : 0;
    const cleaned: Record<string, unknown> = {
      id: c.id?.trim() || `${slugifyProductName(c.name)}-${idx + 1}`,
      name: c.name.trim().slice(0, 80),
      hex: c.hex?.trim() || '#111827',
      inStock: Boolean(c.inStock),
      stockCount: rawCount,
    };
    if (c.image && c.image.trim()) {
      cleaned.image = c.image.trim();
    }
    if (!otherItem && Array.isArray(c.inkColors) && c.inkColors.length > 0) {
      cleaned.inkColors = c.inkColors.slice(0, 12).map((ink) => ({
        id: ink.id?.trim() || slugifyProductName(ink.name),
        name: ink.name.trim().slice(0, 40),
        hex: ink.hex?.trim() || '#111827',
      }));
    }
    return cleaned;
  });
}

function serializeProductForFirestore(
  product: Product,
  isNewDoc: boolean,
  existingCreatedAt?: unknown
): Record<string, unknown> {
  const cleanSpecs: Record<string, unknown> = {
    tipSize: product.specs.tipSize || 'Standard',
    inkType: product.specs.inkType || 'N/A',
    bodyMaterial: product.specs.bodyMaterial || 'Standard',
    weight: product.specs.weight || 'Standard',
    origin: product.specs.origin || product.brand || 'Arefin Mart',
  };
  if (product.specs.inkColor) cleanSpecs.inkColor = product.specs.inkColor;
  if (product.specs.inkColorHex) cleanSpecs.inkColorHex = product.specs.inkColorHex;
  if (Array.isArray(product.specs.inkColors) && product.specs.inkColors.length > 0) {
    cleanSpecs.inkColors = product.specs.inkColors.slice(0, 12).map((ink) => ({
      id: ink.id,
      name: ink.name,
      hex: ink.hex,
    }));
  }

  const payload: Record<string, unknown> = {
    id: product.id,
    slug: product.slug || product.id,
    name: product.name.trim().slice(0, 120),
    brand: (product.brand || 'Arefin Mart').trim().slice(0, 80),
    category: product.category,
    categoryLabel: (product.categoryLabel || 'Pens').trim().slice(0, 80),
    shortDescription: product.shortDescription.trim().slice(0, 400),
    description: (product.description || product.shortDescription).trim().slice(0, 2000),
    priceBdt: Math.max(1, Number(product.priceBdt) || 1),
    rating: Number.isFinite(Number(product.rating))
      ? Math.min(5, Math.max(0, Number(product.rating)))
      : 0,
    reviewCount: Math.max(0, Math.round(Number(product.reviewCount) || 0)),
    popularityScore: Math.min(1000, Math.max(0, Math.round(Number(product.popularityScore) || 50))),
    orderCount: Math.max(0, Math.round(Number(product.orderCount) || 0)),
    featured: Boolean(product.featured),
    isNew: Boolean(product.isNew),
    inStock: Boolean(product.inStock),
    stockCount: Math.max(0, Math.round(Number(product.stockCount) || 0)),
    images: (Array.isArray(product.images) ? product.images : []).filter(Boolean).slice(0, 12),
    colors: sanitizeColorsForFirestore(product, product.colors || []),
    specs: cleanSpecs,
    sampleReviews: Array.isArray(product.sampleReviews)
      ? product.sampleReviews.slice(0, 20)
      : [],
    createdAt: isNewDoc ? serverTimestamp() : existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (
    product.featured &&
    typeof product.featuredUntilMs === 'number' &&
    Number.isFinite(product.featuredUntilMs) &&
    product.featuredUntilMs > 0
  ) {
    payload.featuredUntilMs = Math.round(product.featuredUntilMs);
  }

  if (
    product.featured &&
    typeof product.featuredOrder === 'number' &&
    Number.isFinite(product.featuredOrder) &&
    product.featuredOrder >= 1
  ) {
    payload.featuredOrder = Math.min(10000, Math.round(product.featuredOrder));
  }

  if (
    typeof product.originalPriceBdt === 'number' &&
    Number.isFinite(product.originalPriceBdt) &&
    product.originalPriceBdt > product.priceBdt
  ) {
    payload.originalPriceBdt = Math.round(product.originalPriceBdt);
  }

  return payload;
}

function normalizeTrackedOrderFromFirestore(
  data: Record<string, unknown>,
  fallbackDocId: string
): TrackedOrder {
  const serialNum =
    typeof data.serialNumber === 'number' && Number.isFinite(data.serialNumber)
      ? Math.round(data.serialNumber)
      : parseSerialNumber(String(data.orderId || fallbackDocId));
  const orderId =
    typeof data.orderId === 'string' && data.orderId.trim()
      ? data.orderId.trim()
      : serialNum > 0
      ? `#${serialNum}`
      : fallbackDocId;
  return {
    orderId,
    serialNumber: serialNum > 0 ? serialNum : undefined,
    userId: typeof data.userId === 'string' ? data.userId : undefined,
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : undefined,
    phone: String(data.phone || ''),
    customerName: String(data.customerName || ''),
    city: String(data.city || ''),
    academyClass:
      data.academyClass === '5' || data.academyClass === '6' || data.academyClass === '7'
        ? data.academyClass
        : undefined,
    address: String(data.address || ''),
    paymentMethod: 'cod',
    totalBdt: Number(data.totalBdt) || 0,
    itemsSummary: String(data.itemsSummary || ''),
    orderItems: Array.isArray(data.orderItems) ? (data.orderItems as OrderLineItem[]) : undefined,
    placedAt: String(data.placedAt || 'Just now'),
    currentStageIndex:
      typeof data.currentStageIndex === 'number' ? Math.max(0, Math.min(4, data.currentStageIndex)) : 1,
    isDemoRecord: false,
  };
}

class StockValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StockValidationError';
  }
}

function getCartColorUsedCount(
  cartItems: CartItem[],
  productId: string,
  colorId: string,
  excludeKey?: string
): number {
  return cartItems.reduce((sum, item) => {
    if (item.productId !== productId || item.colorId !== colorId) return sum;
    if (excludeKey && item.key === excludeKey) return sum;
    return sum + Math.max(0, Math.round(item.quantity));
  }, 0);
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    return parsed;
  } catch {
    return fallback;
  }
}

function readCachedCloudProducts(): Product[] | null {
  const cached = readStorage<Product[] | null>(STORAGE_KEYS.cloudProductsCache, null);
  if (!Array.isArray(cached) || cached.length === 0) return null;
  const valid = cached.filter(
    (item) => item && typeof item.id === 'string' && typeof item.name === 'string'
  );
  return valid.length > 0 ? valid : null;
}

function writeCachedCloudProducts(list: Product[]): void {
  try {
    if (list.length === 0) {
      localStorage.removeItem(STORAGE_KEYS.cloudProductsCache);
      return;
    }
    const serialized = JSON.stringify(list);
    if (serialized.length <= 1_800_000) {
      localStorage.setItem(STORAGE_KEYS.cloudProductsCache, serialized);
    }
  } catch {
    // Ignore quota errors cleanly; Firestore persistentLocalCache also caches full records
  }
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<PageRoute>('home');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('all-pens');
  const [selectedProductSlug, setSelectedProductSlug] = useState<string>(PRODUCTS[0]?.slug ?? '');
  const [infoTopic, setInfoTopic] = useState<InfoTopic>('shipping');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [cart, setCart] = useState<CartItem[]>(() => readStorage(STORAGE_KEYS.cart, []));
  const [wishlist, setWishlist] = useState<string[]>(() => readStorage(STORAGE_KEYS.wishlist, []));
  const [preferences, setPreferences] = useState<StorePreferences>(() => ({
    ...DEFAULT_PREFS,
    ...readStorage<Partial<StorePreferences>>(STORAGE_KEYS.prefs, DEFAULT_PREFS),
  }));
  const [liveCatalog, setLiveCatalog] = useState<{ updatedAt: string; products: Product[] } | null>(
    null
  );
  const [catalogDraftAt, setCatalogDraftAt] = useState<string | null>(() =>
    readStorage(STORAGE_KEYS.catalogDraftAt, null)
  );
  const [customProducts, setCustomProducts] = useState<Product[]>(() =>
    readStorage(STORAGE_KEYS.customProducts, [])
  );
  const [productOverrides, setProductOverrides] = useState<Record<string, Product>>(() =>
    readStorage(STORAGE_KEYS.productOverrides, {})
  );
  const [deletedProductIds, setDeletedProductIds] = useState<string[]>(() =>
    readStorage(STORAGE_KEYS.deletedProducts, [])
  );
  const [localOrders, setLocalOrders] = useState<(TrackedOrder & { serialNumber?: number })[]>(() =>
    readStorage(STORAGE_KEYS.orders, [])
  );
  const [savedPhonesByUid, setSavedPhonesByUid] = useState<Record<string, string>>(() =>
    readStorage(STORAGE_KEYS.userPhones, {})
  );

  // Firebase Auth & Firestore state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [cloudAdminAllowed, setCloudAdminAllowed] = useState<boolean>(false);
  const [cloudUserProfile, setCloudUserProfile] = useState<{
    uid: string;
    firstName: string;
    lastName: string;
    fullName: string;
    username?: string;
    email: string;
    phone?: string;
    studentClass?: StudentClassLevel;
    authProvider: 'password' | 'google';
    emailOtpVerified?: boolean;
  } | null>(null);
  const [pendingEmailVerification, setPendingEmailVerification] =
    useState<PendingEmailVerification | null>(null);
  const [emailOtpCooldownUntilMs, setEmailOtpCooldownUntilMs] = useState<number>(0);
  const [emailVerificationCooldownUntilMs, setEmailVerificationCooldownUntilMs] =
    useState<number>(0);
  const [emailVerificationExpiresAtMs, setEmailVerificationExpiresAtMs] = useState<number>(0);
  const [passwordResetCooldownUntilMs, setPasswordResetCooldownUntilMs] = useState<number>(0);
  const [passwordResetExpiresAtMs, setPasswordResetExpiresAtMs] = useState<number>(0);
  const [activeAuthAction, setActiveAuthAction] = useState<ParsedAuthActionLocation | null>(() => {
    const parsed = parseAuthActionParamsFromLocation();
    const isKnownFirebaseMode =
      parsed.rawMode === 'verifyEmail' ||
      parsed.rawMode === 'resetPassword' ||
      parsed.rawMode === 'recoverEmail' ||
      parsed.rawMode === 'verifyAndChangeEmail' ||
      parsed.rawMode === 'revertSecondFactorAddition';
    return (isKnownFirebaseMode || Boolean(parsed.oobCode)) ? parsed : null;
  });
  const [authModalRequestedMode, setAuthModalRequestedMode] = useState<
    'login' | 'register' | 'forgot-password' | null
  >(null);
  const emailOtpServiceConfigured = true;

  const [cachedCloudProducts, setCachedCloudProducts] = useState<Product[] | null>(() =>
    readCachedCloudProducts()
  );
  const [cloudProducts, setCloudProducts] = useState<Product[] | null>(null);
  const [cloudRatings, setCloudRatings] = useState<ProductRating[]>([]);
  const [catalogSeeded, setCatalogSeeded] = useState<boolean>(false);
  const [cloudLastOrderNumber, setCloudLastOrderNumber] = useState<number>(0);
  const [cloudOrders, setCloudOrders] = useState<TrackedOrder[]>([]);
  const [localChatWidgetConfig, setLocalChatWidgetConfig] = useState<ChatWidgetConfig>(() =>
    sanitizeChatWidgetConfig(
      readStorage<Partial<ChatWidgetConfig>>(STORAGE_KEYS.chatWidget, DEFAULT_CHAT_WIDGET_CONFIG)
    )
  );
  const [cloudChatWidgetConfig, setCloudChatWidgetConfig] = useState<ChatWidgetConfig | null>(null);
  const [cloudAdminOrders, setCloudAdminOrders] = useState<TrackedOrder[]>([]);
  const [adminOrdersLoaded, setAdminOrdersLoaded] = useState<boolean>(false);

  const autoSeedingRef = useRef<boolean>(false);
  const backfilledOrderCountIdsRef = useRef<Set<string>>(new Set());
  const googleAuthInProgressRef = useRef<boolean>(false);
  const activeVerifyTokenIdRef = useRef<string | null>(null);
  const activeResetTokenIdRef = useRef<string | null>(null);
  const emailOtpChallengeTokenRef = useRef<string | null>(null);

  const [isLocalAdmin, setIsLocalAdmin] = useState<boolean>(false);
  const [isServerAdmin, setIsServerAdmin] = useState<boolean>(false);
  const [pendingGoogleAdminPrompt, setPendingGoogleAdminPrompt] = useState<boolean>(false);
  const [linkedProviderIds, setLinkedProviderIds] = useState<string[]>([]);
  const [, setAuthRefreshTick] = useState<number>(0);
  const [adminCodeStatus, setAdminCodeStatus] = useState<{
    configured: boolean;
    source: 'env' | 'claimed' | 'none';
    envFormatValid?: boolean;
  }>({ configured: false, source: 'none', envFormatValid: true });

  const isUnverifiedBlocked = Boolean(
    !authLoading &&
      firebaseUser &&
      !firebaseUser.isAnonymous &&
      firebaseUser.email &&
      !firebaseUser.emailVerified
  );
  const unverifiedUserEmail = isUnverifiedBlocked ? firebaseUser?.email || null : null;

  const isFirebaseAdmin = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      !isUnverifiedBlocked &&
      !pendingEmailVerification &&
      (isAuthorizedAdminEmail(firebaseUser.email) || cloudAdminAllowed)
  );
  const isAdmin =
    !isUnverifiedBlocked &&
    !pendingEmailVerification &&
    (isLocalAdmin || isFirebaseAdmin || isServerAdmin);
  const isCustomerSignedIn = Boolean(
    firebaseUser &&
      !firebaseUser.isAnonymous &&
      firebaseUser.email &&
      firebaseUser.emailVerified &&
      !isUnverifiedBlocked &&
      !pendingEmailVerification
  );
  const isEmailOtpVerified = Boolean(firebaseUser?.emailVerified);

  const demoUser: DemoUser | null = useMemo(() => {
    if (!isCustomerSignedIn || !firebaseUser) return null;
    const profile =
      cloudUserProfile && cloudUserProfile.uid === firebaseUser.uid ? cloudUserProfile : null;
    return {
      uid: firebaseUser.uid,
      name:
        profile?.fullName ||
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'Customer',
      firstName: profile?.firstName,
      lastName: profile?.lastName,
      username: profile?.username,
      email: firebaseUser.email || '',
      phone: profile?.phone || savedPhonesByUid[firebaseUser.uid] || '',
      studentClass: profile?.studentClass,
      authProvider: profile?.authProvider,
      emailOtpVerified: Boolean(firebaseUser.emailVerified || profile?.emailOtpVerified),
      role: isAdmin ? 'admin' : 'customer',
    };
  }, [isCustomerSignedIn, firebaseUser, cloudUserProfile, savedPhonesByUid, isAdmin]);

  const hasPasswordAuth =
    linkedProviderIds.includes('password') ||
    Boolean(firebaseUser?.providerData?.some((p) => p.providerId === 'password'));
  const isGoogleAuthUser =
    linkedProviderIds.includes('google.com') ||
    Boolean(firebaseUser?.providerData?.some((p) => p.providerId === 'google.com')) ||
    demoUser?.authProvider === 'google';

  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const refreshAdminCodeStatus = async () => {
    try {
      const resp = await fetch('/api/auth/admin-code-status');
      if (!resp.ok) return;
      const data = (await resp.json().catch(() => ({}))) as {
        configured?: boolean;
        source?: 'env' | 'claimed' | 'none';
        envFormatValid?: boolean;
      };
      setAdminCodeStatus({
        configured: Boolean(data.configured),
        source: data.source === 'env' || data.source === 'claimed' ? data.source : 'none',
        envFormatValid: data.envFormatValid !== false,
      });
    } catch {
      // Ignore transient network errors
    }
  };

  const syncServerAdminSession = async (user: User | null) => {
    if (!user || user.isAnonymous || !user.email) {
      setIsServerAdmin(false);
      return;
    }
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/auth/admin-session', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!resp.ok) {
        setIsServerAdmin(false);
        return;
      }
      const data = (await resp.json().catch(() => ({}))) as { isAdmin?: boolean };
      setIsServerAdmin(Boolean(data.isAdmin));
    } catch {
      setIsServerAdmin(false);
    }
  };

  useEffect(() => {
    if (isAdminModalOpen || isAuthModalOpen) {
      void refreshAdminCodeStatus();
    }
  }, [isAdminModalOpen, isAuthModalOpen]);

  // Firebase Auth listener + /users/{uid} sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      const activeUser = user || null;
      if (activeUser && !activeUser.isAnonymous && activeUser.email && !activeUser.emailVerified) {
        await activeUser.reload().catch(() => {});
        if (activeUser.emailVerified) {
          await activeUser.getIdToken(true).catch(() => {});
        }
      }

      setFirebaseUser(activeUser);
      setAuthRefreshTick((v) => v + 1);
      setLinkedProviderIds(activeUser ? activeUser.providerData.map((p) => p.providerId) : []);
      if (googleAuthInProgressRef.current) {
        if (activeUser && !activeUser.isAnonymous && activeUser.email && activeUser.emailVerified) {
          void syncServerAdminSession(activeUser);
        } else {
          setIsServerAdmin(false);
        }
        setCloudAdminAllowed(false);
        setAuthLoading(false);
        return;
      }

      if (activeUser && !activeUser.isAnonymous && activeUser.email) {
        try {
          const userRef = doc(db, 'users', activeUser.uid);
          const profileSnap = await getDoc(userRef);
          const authProvider: 'password' | 'google' = activeUser.providerData.some(
            (p) => p.providerId === 'google.com'
          )
            ? 'google'
            : 'password';
          if (profileSnap.exists()) {
            const pdata = profileSnap.data() as Record<string, unknown>;
            const sClass = String(pdata.studentClass || '');
            const resolvedProvider = pdata.authProvider === 'google' ? 'google' : authProvider;
            setCloudUserProfile({
              uid: activeUser.uid,
              firstName: String(pdata.firstName || ''),
              lastName: String(pdata.lastName || ''),
              fullName: String(pdata.fullName || activeUser.displayName || ''),
              username: typeof pdata.username === 'string' ? pdata.username : undefined,
              email: String(pdata.email || activeUser.email || ''),
              phone: typeof pdata.phone === 'string' ? pdata.phone : undefined,
              studentClass:
                sClass === '5' || sClass === '6' || sClass === '7' || sClass === '8'
                  ? (sClass as StudentClassLevel)
                  : undefined,
              authProvider: resolvedProvider,
              emailOtpVerified: Boolean(activeUser.emailVerified),
            });
            setPendingEmailVerification(null);
          } else {
            setCloudUserProfile(null);
            setPendingEmailVerification(null);
          }
        } catch {
          setCloudUserProfile(null);
          setPendingEmailVerification(null);
        }
      } else {
        setCloudUserProfile(null);
        setPendingEmailVerification(null);
        setEmailOtpCooldownUntilMs(0);
      }

      if (activeUser && !activeUser.isAnonymous && activeUser.email && activeUser.emailVerified) {
        void syncServerAdminSession(activeUser);
      } else {
        setIsServerAdmin(false);
      }

      setCloudAdminAllowed(false);
      setAuthLoading(false);

      // Sync or clear stored 5-minute verification link metadata for the signed-in user
      if (activeUser && !activeUser.isAnonymous && activeUser.email) {
        const storedMeta = readStorage<{ uid?: string; tokenId?: string; expiresAtMs?: number } | null>(
          STORAGE_KEYS.verifyLinkMeta,
          null
        );
        if (activeUser.emailVerified) {
          if (storedMeta?.uid === activeUser.uid && storedMeta?.tokenId) {
            void consumeAuthActionToken(storedMeta.tokenId);
          }
          if (activeVerifyTokenIdRef.current) {
            void consumeAuthActionToken(activeVerifyTokenIdRef.current);
            activeVerifyTokenIdRef.current = null;
          }
          setEmailVerificationExpiresAtMs(0);
          try {
            localStorage.removeItem(STORAGE_KEYS.verifyLinkMeta);
          } catch {
            // ignore
          }
        } else if (storedMeta?.uid === activeUser.uid && typeof storedMeta.expiresAtMs === 'number') {
          activeVerifyTokenIdRef.current = storedMeta.tokenId || null;
          setEmailVerificationExpiresAtMs(storedMeta.expiresAtMs);
        }
      } else {
        activeVerifyTokenIdRef.current = null;
        setEmailVerificationExpiresAtMs(0);
      }
    });
    return () => unsub();
  }, []);

  // Handle returns from Firebase's default hosted continueUrl (when Custom Action URL isn't overriding)
  useEffect(() => {
    if (authLoading || activeAuthAction) return;
    const parsed = parseAuthActionParamsFromLocation();
    if (!parsed.hasAnyActionParam || (parsed.mode && parsed.oobCode)) return;

    if (parsed.actionType === 'verifyEmail') {
      if (firebaseUser?.emailVerified) {
        if (parsed.tokenId) {
          void consumeAuthActionToken(parsed.tokenId);
        }
        clearAuthActionParamsFromUrl();
        showToast('Email verified! This verification link has now expired.');
      } else if (parsed.expMs && Date.now() > parsed.expMs) {
        clearAuthActionParamsFromUrl();
        showToast('Verification link expired (5-minute limit). Please request a new email.');
      }
    } else if (parsed.actionType === 'resetPassword') {
      if (parsed.tokenId) {
        void consumeAuthActionToken(parsed.tokenId);
      }
      clearAuthActionParamsFromUrl();
      setAuthModalRequestedMode('login');
      setIsAuthModalOpen(true);
      showToast('Password updated! This reset link has now expired.');
    }
  }, [authLoading, firebaseUser?.emailVerified]);

  // Subscribe to public Firestore products, ratings & chat launcher immediately
  useEffect(() => {
    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snapshot) => {
        const list: Product[] = snapshot.docs.map((d) => {
          const data = d.data() as Product & { createdAt?: unknown };
          return {
            ...data,
            id: data.id || d.id,
            slug: data.slug || d.id,
            orderCount:
              typeof data.orderCount === 'number' && Number.isFinite(data.orderCount)
                ? Math.max(0, Math.round(data.orderCount))
                : undefined,
            featuredUntilMs:
              typeof data.featuredUntilMs === 'number' &&
              Number.isFinite(data.featuredUntilMs) &&
              data.featuredUntilMs > 0
                ? Math.round(data.featuredUntilMs)
                : undefined,
            featuredOrder:
              typeof data.featuredOrder === 'number' &&
              Number.isFinite(data.featuredOrder) &&
              data.featuredOrder >= 1
                ? Math.min(10000, Math.round(data.featuredOrder))
                : undefined,
            createdAtMs: extractTimestampMs(data.createdAt),
          };
        });
        list.sort((a, b) => {
          const ratingDiff = (b.rating || 0) - (a.rating || 0);
          if (ratingDiff !== 0) return ratingDiff;
          const reviewDiff = (b.reviewCount || 0) - (a.reviewCount || 0);
          if (reviewDiff !== 0) return reviewDiff;
          const orderDiff = (b.orderCount ?? 0) - (a.orderCount ?? 0);
          if (orderDiff !== 0) return orderDiff;
          const popDiff = (b.popularityScore || 0) - (a.popularityScore || 0);
          if (popDiff !== 0) return popDiff;
          return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
        });
        setCloudProducts(list);
        setCachedCloudProducts(list.length > 0 ? list : null);
        writeCachedCloudProducts(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, 'products');
        } catch {
          // Handled safely; falls back to bundled catalog
        }
      }
    );

    const unsubRatings = onSnapshot(
      collection(db, 'productRatings'),
      (snapshot) => {
        const list: ProductRating[] = snapshot.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: typeof data.id === 'string' && data.id ? data.id : d.id,
            productId: String(data.productId || ''),
            userId: String(data.userId || ''),
            customerName: String(data.customerName || 'Verified Customer'),
            rating: Math.min(5, Math.max(1, Math.round(Number(data.rating) || 5))),
            comment: typeof data.comment === 'string' && data.comment.trim() ? data.comment.trim() : undefined,
            createdAtMs: extractTimestampMs(data.createdAt),
            updatedAtMs: extractTimestampMs(data.updatedAt),
          };
        });
        list.sort((a, b) => (b.updatedAtMs ?? b.createdAtMs ?? 0) - (a.updatedAtMs ?? a.createdAtMs ?? 0));
        setCloudRatings(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, 'productRatings');
        } catch {
          // Handled safely
        }
      }
    );

    const unsubChatWidget = onSnapshot(
      doc(db, 'meta', 'chatWidget'),
      (snap) => {
        if (!snap.exists()) {
          setCloudChatWidgetConfig(null);
          return;
        }
        const normalized = sanitizeChatWidgetConfig(
          snap.data() as Partial<ChatWidgetConfig>
        );
        setCloudChatWidgetConfig(normalized);
        setLocalChatWidgetConfig(normalized);
      },
      () => {
        // Ignore offline/meta chatWidget listener issues cleanly
      }
    );

    return () => {
      unsubProducts();
      unsubRatings();
      unsubChatWidget();
    };
  }, []);

  // Defer admin/checkout-only Firestore meta listeners until needed
  useEffect(() => {
    if (!isAdmin && !isFirebaseAdmin && route !== 'checkout') return;

    const unsubMeta = onSnapshot(
      doc(db, 'meta', 'catalogMeta'),
      (snap) => {
        setCatalogSeeded(Boolean(snap.data()?.seeded));
      },
      () => {
        // Ignore meta listener errors cleanly
      }
    );

    const unsubCounter = onSnapshot(
      doc(db, 'meta', 'orderCounter'),
      (snap) => {
        const val = snap.data()?.lastOrderNumber;
        if (typeof val === 'number' && Number.isFinite(val)) {
          setCloudLastOrderNumber(val);
        }
      },
      () => {
        // Ignore offline/counter read issues cleanly
      }
    );

    return () => {
      unsubMeta();
      unsubCounter();
    };
  }, [isAdmin, isFirebaseAdmin, route]);

  // Subscribe to signed-in verified customer's own private orders
  useEffect(() => {
    if (
      !firebaseUser ||
      firebaseUser.isAnonymous ||
      !firebaseUser.email ||
      !firebaseUser.emailVerified ||
      pendingEmailVerification
    ) {
      setCloudOrders([]);
      return;
    }

    const uidMap = new Map<string, TrackedOrder>();
    const emailMap = new Map<string, TrackedOrder>();

    const syncCombinedOrders = () => {
      const merged = new Map<string, TrackedOrder>();
      for (const ord of uidMap.values()) merged.set(ord.orderId, ord);
      for (const ord of emailMap.values()) merged.set(ord.orderId, ord);
      const list = Array.from(merged.values());
      list.sort(
        (a, b) =>
          (b.serialNumber || parseSerialNumber(b.orderId)) -
          (a.serialNumber || parseSerialNumber(a.orderId))
      );
      setCloudOrders(list);
    };

    const unsubByUid = onSnapshot(
      query(collection(db, 'orders'), where('userId', '==', firebaseUser.uid)),
      (snap) => {
        uidMap.clear();
        snap.docs.forEach((d) => {
          const ord = normalizeTrackedOrderFromFirestore(
            d.data() as Record<string, unknown>,
            d.id
          );
          uidMap.set(ord.orderId, ord);
        });
        syncCombinedOrders();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'orders');
        } catch {
          // Handled safely
        }
      }
    );

    let unsubByEmail: (() => void) | undefined;
    if (firebaseUser.email) {
      unsubByEmail = onSnapshot(
        query(collection(db, 'orders'), where('userEmail', '==', firebaseUser.email)),
        (snap) => {
          emailMap.clear();
          snap.docs.forEach((d) => {
            const ord = normalizeTrackedOrderFromFirestore(
              d.data() as Record<string, unknown>,
              d.id
            );
            emailMap.set(ord.orderId, ord);
          });
          syncCombinedOrders();
        },
        () => {
          // Email fallback listener error ignored silently if uid listener works
        }
      );
    }

    return () => {
      unsubByUid();
      if (unsubByEmail) unsubByEmail();
    };
  }, [
    firebaseUser?.uid,
    firebaseUser?.email,
    firebaseUser?.isAnonymous,
    firebaseUser?.emailVerified,
    pendingEmailVerification,
  ]);

  // Subscribe to all orders when signed in as verified Firebase Admin
  useEffect(() => {
    if (!isFirebaseAdmin) {
      setCloudAdminOrders([]);
      setAdminOrdersLoaded(false);
      return;
    }

    const q = query(collection(db, 'orders'), orderBy('serialNumber', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) =>
          normalizeTrackedOrderFromFirestore(d.data() as Record<string, unknown>, d.id)
        );
        list.sort(
          (a, b) =>
            (b.serialNumber || parseSerialNumber(b.orderId)) -
            (a.serialNumber || parseSerialNumber(a.orderId))
        );
        setCloudAdminOrders(list);
        setAdminOrdersLoaded(true);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'orders');
        } catch {
          // Handled cleanly
        }
      }
    );

    return () => unsub();
  }, [isFirebaseAdmin]);

  // Apply theme, accent colour, reduced motion, and text size to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', preferences.accentColor || 'red');
    root.setAttribute('data-glass-color', 'theme');
    root.style.removeProperty('--glass-rgb');
    root.setAttribute('data-reduced-motion', String(preferences.reducedMotion));
    root.setAttribute('data-text-size', preferences.textSize);
    applyDynamicFavicon(preferences.theme, preferences.accentColor || 'red');
    try {
      localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(preferences));
    } catch {
      // ignore storage quota errors
    }
  }, [preferences]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(wishlist));
    } catch {
      // ignore
    }
  }, [wishlist]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(localOrders));
    } catch {
      // ignore
    }
  }, [localOrders]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.userPhones, JSON.stringify(savedPhonesByUid));
    } catch {
      // ignore
    }
  }, [savedPhonesByUid]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.chatWidget, JSON.stringify(localChatWidgetConfig));
    } catch {
      // ignore
    }
  }, [localChatWidgetConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customProducts, JSON.stringify(customProducts));
    } catch {
      // ignore
    }
  }, [customProducts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.productOverrides, JSON.stringify(productOverrides));
    } catch {
      // ignore
    }
  }, [productOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.deletedProducts, JSON.stringify(deletedProductIds));
    } catch {
      // ignore
    }
  }, [deletedProductIds]);

  useEffect(() => {
    try {
      if (catalogDraftAt) {
        localStorage.setItem(STORAGE_KEYS.catalogDraftAt, JSON.stringify(catalogDraftAt));
      } else {
        localStorage.removeItem(STORAGE_KEYS.catalogDraftAt);
      }
    } catch {
      // ignore
    }
  }, [catalogDraftAt]);

  // No eager /data/products.json network round-trip on mount; use manual syncWithLiveCatalog if needed

  useEffect(() => {
    try {
      localStorage.removeItem('arefin_pen_admin_session_v2');
    } catch {
      // ignore
    }
  }, []);

  // Sync URL hash for Back/Forward navigation
  useEffect(() => {
    const parseHash = () => {
      const hash = window.location.hash.replace(/^#\/?/, '');
      if (!hash) {
        setRoute('home');
        return;
      }
      const [pathPart, queryPart] = hash.split('?');
      const segments = pathPart.split('/').filter(Boolean);
      const base = segments[0] || '';

      if (base === 'shop') {
        const params = new URLSearchParams(queryPart || '');
        const cat = params.get('category') as CategoryId | null;
        setSelectedCategory(cat || 'all-pens');
        setRoute('shop');
      } else if (base === 'product' && segments[1]) {
        setSelectedProductSlug(segments[1]);
        setRoute('product');
      } else if (base === 'cart') {
        setRoute('cart');
      } else if (base === 'checkout') {
        setRoute('checkout');
      } else if (base === 'track-order' || base === 'your-order') {
        setRoute('track-order');
      } else if (base === 'about') {
        setRoute('about');
      } else if (base === 'contact') {
        setRoute('contact');
      } else if (base === 'info' && segments[1]) {
        setInfoTopic(segments[1] as InfoTopic);
        setRoute('info');
      } else if (base === 'admin') {
        setIsAdminModalOpen(true);
        setRoute('home');
      } else {
        setRoute('home');
      }
    };

    parseHash();
    window.addEventListener('hashchange', parseHash);
    return () => window.removeEventListener('hashchange', parseHash);
  }, []);

  const showToast = (message: string) => {
    const id = Date.now();
    setToast({ id, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  };

  const navigate: StoreContextValue['navigate'] = (nextRoute, options) => {
    const { category, productSlug, infoTopic: nextTopic, scrollToTop = true } = options || {};

    if (category !== undefined) {
      setSelectedCategory(category);
    }
    if (productSlug) {
      setSelectedProductSlug(productSlug);
    }
    if (nextTopic) {
      setInfoTopic(nextTopic);
    }

    setRoute(nextRoute);

    let nextHash = '#/';
    if (nextRoute === 'shop') {
      const cat = category ?? selectedCategory;
      nextHash = cat && cat !== 'all' ? `#/shop?category=${cat}` : '#/shop';
    } else if (nextRoute === 'product') {
      nextHash = `#/product/${productSlug || selectedProductSlug}`;
    } else if (nextRoute === 'info') {
      nextHash = `#/info/${nextTopic || infoTopic}`;
    } else if (nextRoute !== 'home') {
      nextHash = `#/${nextRoute}`;
    }

    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }

    if (scrollToTop) {
      window.scrollTo({ top: 0, behavior: preferences.reducedMotion ? 'auto' : 'smooth' });
    }
  };

  const addToCart = (
    product: Product,
    colorId?: string,
    quantity = 1,
    openDrawer = true,
    inkColorId?: string
  ) => {
    if (!product.inStock) {
      showToast(`${product.name} is currently out of stock`);
      return;
    }
    const availableColors = product.colors.filter((c) => c.inStock);
    if (availableColors.length === 0) {
      showToast(`${product.name} has no colours in stock right now`);
      return;
    }
    if (colorId) {
      const explicitColor = product.colors.find((c) => c.id === colorId);
      if (explicitColor && !explicitColor.inStock) {
        showToast(`${explicitColor.name} colour is currently out of stock`);
        return;
      }
    }
    const chosen =
      (colorId ? availableColors.find((c) => c.id === colorId) : undefined) ||
      availableColors[0];
    const liveProduct = products.find((p) => p.id === product.id) || product;
    const liveChosen = liveProduct.colors.find((c) => c.id === chosen?.id) || chosen;
    const colorAvailable = getColorAvailableCount(liveProduct, liveChosen);
    if (!liveChosen || colorAvailable <= 0) {
      showToast(`${liveChosen?.name || liveProduct.name} is currently out of stock`);
      return;
    }

    const alreadyInColor = getCartColorUsedCount(cart, liveProduct.id, liveChosen.id);
    const remainingAddable = Math.max(0, colorAvailable - alreadyInColor);
    if (remainingAddable <= 0) {
      showToast(
        `Maximum available reached: all ${colorAvailable} ${liveChosen.name} ${liveProduct.name} are already in your cart`
      );
      if (openDrawer) {
        setIsCartDrawerOpen(true);
      }
      return;
    }

    const requestedQty = Math.max(1, Math.round(quantity));
    const addedQty = Math.min(requestedQty, remainingAddable);
    const wasCapped = addedQty < requestedQty;

    const otherItem = isOtherProduct(liveProduct);
    const availableInks = otherItem ? [] : getVariantInkColors(liveProduct, liveChosen);
    const chosenInk = otherItem
      ? undefined
      : availableInks.find((i) => i.id === inkColorId) || availableInks[0];
    const key = otherItem
      ? `${liveProduct.id}__${liveChosen.id}__none`
      : `${liveProduct.id}__${liveChosen.id}__${chosenInk!.id}`;

    setCart((prev) => {
      const prevUsed = getCartColorUsedCount(prev, liveProduct.id, liveChosen.id);
      const prevRemaining = Math.max(0, colorAvailable - prevUsed);
      const safeAdd = Math.min(requestedQty, prevRemaining);
      if (safeAdd <= 0) return prev;

      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + safeAdd } : item
        );
      }
      const nextCartItem: CartItem = {
        key,
        productId: liveProduct.id,
        colorId: liveChosen.id,
        colorName: liveChosen.name,
        colorHex: liveChosen.hex,
        quantity: safeAdd,
      };
      if (!otherItem && chosenInk) {
        nextCartItem.inkColorId = chosenInk.id;
        nextCartItem.inkColorName = chosenInk.name;
        nextCartItem.inkColorHex = chosenInk.hex;
      }
      return [...prev, nextCartItem];
    });

    if (wasCapped) {
      showToast(
        `Added ${addedQty} ${liveProduct.name} (${liveChosen.name}) — capped at ${colorAvailable} available`
      );
    } else {
      showToast(
        `Added ${liveProduct.name} (${liveChosen.name}${
          !otherItem && chosenInk && availableInks.length > 1 ? ` · ${chosenInk.name} Ink` : ''
        }) to cart`
      );
    }
    if (openDrawer) {
      setIsCartDrawerOpen(true);
    }
  };

  const updateCartQuantity = (key: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(key);
      return;
    }
    const target = cart.find((item) => item.key === key);
    if (!target) return;
    const product = products.find((p) => p.id === target.productId);
    const variant = product?.colors.find((c) => c.id === target.colorId);
    const colorAvailable = product ? getColorAvailableCount(product, variant) : quantity;
    const otherUsed = getCartColorUsedCount(cart, target.productId, target.colorId, key);
    const maxForThisItem = Math.max(0, colorAvailable - otherUsed);

    if (product && colorAvailable <= 0) {
      showToast(`${target.colorName} ${product.name} is currently out of stock`);
      return;
    }

    const desiredQty = Math.round(quantity);
    const clampedQty = product ? Math.min(desiredQty, Math.max(1, maxForThisItem)) : desiredQty;
    if (product && maxForThisItem === 0) {
      showToast(
        `All ${colorAvailable} ${target.colorName} ${product.name} are already allocated across your cart`
      );
      return;
    }
    if (product && desiredQty > maxForThisItem) {
      showToast(`Only ${colorAvailable} ${target.colorName} ${product.name} available in stock`);
    }

    setCart((prev) =>
      prev.map((item) => (item.key === key ? { ...item, quantity: clampedQty } : item))
    );
  };

  const updateCartItemVariant = (
    key: string,
    nextColorId: string,
    nextInkColorId: string
  ) => {
    const target = cart.find((item) => item.key === key);
    if (!target) return;
    const product = products.find((p) => p.id === target.productId);
    if (!product) return;

    const availableColors = product.colors.filter((c) => getColorAvailableCount(product, c) > 0);
    if (availableColors.length === 0) {
      showToast(`${product.name} has no colours in stock right now`);
      return;
    }
    const explicitColor = product.colors.find((c) => c.id === nextColorId);
    if (explicitColor && getColorAvailableCount(product, explicitColor) <= 0) {
      showToast(`${explicitColor.name} colour is currently out of stock`);
      return;
    }
    const chosen =
      availableColors.find((c) => c.id === nextColorId) || availableColors[0];
    if (!chosen) return;

    const otherItem = isOtherProduct(product);
    const availableInks = otherItem ? [] : getVariantInkColors(product, chosen);
    const chosenInk = otherItem
      ? undefined
      : availableInks.find((i) => i.id === nextInkColorId) || availableInks[0];
    if (!otherItem && !chosenInk) return;

    const nextKey = otherItem
      ? `${product.id}__${chosen.id}__none`
      : `${product.id}__${chosen.id}__${chosenInk!.id}`;
    const variantLabel =
      !otherItem && chosenInk ? `${chosen.name} · ${chosenInk.name} Ink` : chosen.name;
    const colorAvailable = getColorAvailableCount(product, chosen);
    const existingMatch = cart.find((item) => item.key === nextKey);

    if (nextKey === key) {
      const otherUsed = getCartColorUsedCount(cart, product.id, chosen.id, key);
      const maxAllowed = Math.max(0, colorAvailable - otherUsed);
      const safeQty = Math.min(target.quantity, Math.max(1, maxAllowed));
      setCart((prev) =>
        prev.map((item) =>
          item.key === key
            ? {
                ...item,
                colorId: chosen.id,
                colorName: chosen.name,
                colorHex: chosen.hex,
                inkColorId: otherItem ? undefined : chosenInk?.id,
                inkColorName: otherItem ? undefined : chosenInk?.name,
                inkColorHex: otherItem ? undefined : chosenInk?.hex,
                quantity: safeQty,
              }
            : item
        )
      );
      showToast(`Updated ${product.name} (${variantLabel})`);
      return;
    }

    if (existingMatch) {
      const otherUsedOutsidePair = cart.reduce((sum, item) => {
        if (item.productId !== product.id || item.colorId !== chosen.id) return sum;
        if (item.key === key || item.key === nextKey) return sum;
        return sum + Math.max(0, item.quantity);
      }, 0);
      const remainingPool = Math.max(0, colorAvailable - otherUsedOutsidePair);
      const combinedRequested = existingMatch.quantity + target.quantity;
      const cappedCombined = Math.min(combinedRequested, Math.max(existingMatch.quantity, remainingPool));
      const wasCapped = cappedCombined < combinedRequested;

      setCart((prev) =>
        prev
          .map((item) =>
            item.key === nextKey ? { ...item, quantity: cappedCombined } : item
          )
          .filter((item) => item.key !== key)
      );
      showToast(
        wasCapped
          ? `Updated ${product.name} (${variantLabel}) — capped at ${colorAvailable} available`
          : `Updated ${product.name} (${variantLabel})`
      );
      return;
    }

    const otherUsed = getCartColorUsedCount(cart, product.id, chosen.id, key);
    const maxForChosenColor = Math.max(0, colorAvailable - otherUsed);
    if (maxForChosenColor <= 0) {
      showToast(
        `No remaining ${chosen.name} stock available — all ${colorAvailable} are already in your cart`
      );
      return;
    }
    const cappedQty = Math.min(target.quantity, maxForChosenColor);
    const wasCapped = cappedQty < target.quantity;

    setCart((prev) =>
      prev.map((item) =>
        item.key === key
          ? {
              ...item,
              key: nextKey,
              colorId: chosen.id,
              colorName: chosen.name,
              colorHex: chosen.hex,
              inkColorId: otherItem ? undefined : chosenInk?.id,
              inkColorName: otherItem ? undefined : chosenInk?.name,
              inkColorHex: otherItem ? undefined : chosenInk?.hex,
              quantity: cappedQty,
            }
          : item
      )
    );

    showToast(
      wasCapped
        ? `Updated ${product.name} (${variantLabel}) — capped at ${cappedQty} available`
        : `Updated ${product.name} (${variantLabel})`
    );
  };

  const removeFromCart = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const clearCart = () => {
    setCart([]);
  };

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const effectiveCloudProducts = cloudProducts ?? cachedCloudProducts;
  // Guard against an empty Firestore collection when catalogMeta.seeded is true
  // so storefront products never disappear.
  const isCloudCatalogActive = Boolean(
    effectiveCloudProducts !== null && effectiveCloudProducts.length > 0
  );

  const ratingsStatsByProduct = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    for (const r of cloudRatings) {
      if (!r.productId) continue;
      const prev = map.get(r.productId) || { sum: 0, count: 0 };
      map.set(r.productId, { sum: prev.sum + r.rating, count: prev.count + 1 });
    }
    return map;
  }, [cloudRatings]);

  const products = useMemo(() => {
    const rawList: Product[] = (() => {
      if (isCloudCatalogActive && effectiveCloudProducts !== null) {
        return effectiveCloudProducts;
      }

      const baseProducts = liveCatalog?.products?.length ? liveCatalog.products : PRODUCTS;
      const deletedSet = new Set(deletedProductIds);
      const seen = new Set<string>();
      const merged: Product[] = [];

      for (const item of [...customProducts, ...baseProducts]) {
        if (deletedSet.has(item.id) || seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push(productOverrides[item.id] || item);
      }

      return merged;
    })();

    return rawList.map((item) => {
      const liveStats = ratingsStatsByProduct.get(item.id);
      if (liveStats && liveStats.count > 0) {
        return {
          ...item,
          rating: Number((liveStats.sum / liveStats.count).toFixed(1)),
          reviewCount: liveStats.count,
        };
      }
      if (!Array.isArray(item.sampleReviews) || item.sampleReviews.length === 0) {
        return {
          ...item,
          rating: 0,
          reviewCount: 0,
        };
      }
      return item;
    });
  }, [
    isCloudCatalogActive,
    effectiveCloudProducts,
    liveCatalog,
    customProducts,
    deletedProductIds,
    productOverrides,
    ratingsStatsByProduct,
  ]);

  const hasUnpublishedProductChanges = Boolean(
    !isFirebaseAdmin &&
      catalogDraftAt &&
      (!liveCatalog?.updatedAt || catalogDraftAt > liveCatalog.updatedAt)
  );

  const ensureCatalogSeeded = async (): Promise<boolean> => {
    if (!isFirebaseAdmin) return false;
    if (catalogSeeded && cloudProducts !== null && cloudProducts.length > 0) {
      return true;
    }

    const existingIds = new Set((cloudProducts || []).map((p) => p.id));
    const seedSource = liveCatalog?.products?.length ? liveCatalog.products : PRODUCTS;
    const deletedSet = new Set(deletedProductIds);

    for (const item of [...customProducts, ...seedSource]) {
      if (deletedSet.has(item.id) || existingIds.has(item.id)) continue;
      const mergedItem = productOverrides[item.id] || item;
      try {
        await setDoc(
          doc(db, 'products', mergedItem.id),
          serializeProductForFirestore(mergedItem, true)
        );
        existingIds.add(mergedItem.id);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `products/${mergedItem.id}`);
      }
    }

    try {
      await setDoc(
        doc(db, 'meta', 'catalogMeta'),
        { seeded: true, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setCatalogSeeded(true);
      setCatalogDraftAt(null);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'meta/catalogMeta');
    }
  };

  // Auto-seed starter catalog into Firestore when Firebase Admin connects to an empty products collection
  useEffect(() => {
    if (!isFirebaseAdmin) return;
    if (autoSeedingRef.current) return;
    if (cloudProducts === null || cloudProducts.length > 0) return;

    autoSeedingRef.current = true;
    void (async () => {
      try {
        await ensureCatalogSeeded();
      } catch {
        // Admin UI displays sync banner if permissions fail
      } finally {
        autoSeedingRef.current = false;
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFirebaseAdmin, cloudProducts]);

  // One-time historical orderCount backfill for cloud products missing orderCount
  useEffect(() => {
    if (!isFirebaseAdmin || !adminOrdersLoaded || !cloudProducts || cloudProducts.length === 0) {
      return;
    }

    const missingOrderCountProducts = cloudProducts.filter(
      (p) => p.orderCount === undefined && !backfilledOrderCountIdsRef.current.has(p.id)
    );
    if (missingOrderCountProducts.length === 0) return;

    const unitTotalsByProduct = new Map<string, number>();
    for (const ord of cloudAdminOrders) {
      if (Array.isArray(ord.orderItems) && ord.orderItems.length > 0) {
        for (const item of ord.orderItems) {
          const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
          if (item.productId && qty > 0) {
            unitTotalsByProduct.set(
              item.productId,
              (unitTotalsByProduct.get(item.productId) || 0) + qty
            );
          }
        }
      } else if (ord.itemsSummary) {
        const parsed = parseOrderSummaryItems(ord.itemsSummary, cloudProducts);
        for (const item of parsed) {
          const qty = Math.max(0, Math.round(Number.parseInt(item.quantity, 10) || 0));
          if (item.productId && qty > 0) {
            unitTotalsByProduct.set(
              item.productId,
              (unitTotalsByProduct.get(item.productId) || 0) + qty
            );
          }
        }
      }
    }

    for (const prod of missingOrderCountProducts) {
      backfilledOrderCountIdsRef.current.add(prod.id);
      const count = unitTotalsByProduct.get(prod.id) || 0;
      void updateDoc(doc(db, 'products', prod.id), {
        orderCount: count,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore transient write failures cleanly
      });
    }
  }, [isFirebaseAdmin, adminOrdersLoaded, cloudProducts, cloudAdminOrders]);

  const exportLiveProductsJson = () => {
    return JSON.stringify(
      {
        updatedAt: new Date().toISOString(),
        products,
      },
      null,
      2
    );
  };

  const syncWithLiveCatalog = async () => {
    if (isCloudCatalogActive) {
      showToast('Live cloud database sync is active');
      return;
    }
    try {
      const res = await fetch(`/data/products.json?v=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) {
        showToast('Could not fetch live catalogue');
        return;
      }
      const data = (await res.json()) as { updatedAt?: string; products?: Product[] };
      if (!Array.isArray(data?.products)) {
        showToast('Invalid live catalogue format');
        return;
      }
      setLiveCatalog({
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
        products: data.products,
      });
      setCustomProducts([]);
      setProductOverrides({});
      setDeletedProductIds([]);
      setCatalogDraftAt(null);
      showToast('Synced with live catalogue');
    } catch {
      showToast('Could not connect to live catalogue');
    }
  };

  const cartSubtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const product = products.find((p) => p.id === item.productId);
        return sum + (product ? product.priceBdt * item.quantity : 0);
      }, 0),
    [cart, products]
  );

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist');
      return next;
    });
  };

  const isWishlisted = (productId: string) => wishlist.includes(productId);

  const toggleTheme = () => {
    setPreferences((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const updatePreferences = (patch: Partial<StorePreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  };

  // Customer orders are strictly isolated to the signed-in Google account
  const orders = useMemo(() => {
    if (!isCustomerSignedIn) return [];
    return cloudOrders;
  }, [isCustomerSignedIn, cloudOrders]);

  // Admin orders come from live Firestore when Google Admin Sync is connected
  const adminOrders = useMemo(() => {
    if (!isFirebaseAdmin) return [];
    return cloudAdminOrders;
  }, [isFirebaseAdmin, cloudAdminOrders]);

  const nextOrderId = useMemo(() => {
    const maxCloudOrderSerial = Math.max(
      cloudLastOrderNumber,
      cloudOrders.reduce((m, o) => Math.max(m, o.serialNumber || parseSerialNumber(o.orderId)), 0),
      cloudAdminOrders.reduce(
        (m, o) => Math.max(m, o.serialNumber || parseSerialNumber(o.orderId)),
        0
      )
    );
    return `#${Math.max(0, maxCloudOrderSerial) + 1}`;
  }, [cloudLastOrderNumber, cloudOrders, cloudAdminOrders]);

  const persistLocalProductFallback = (updatedProduct: Product) => {
    const isCustom = customProducts.some((p) => p.id === updatedProduct.id);
    if (isCustom) {
      setCustomProducts((prev) =>
        prev.map((p) => (p.id === updatedProduct.id ? updatedProduct : p))
      );
    }
    setProductOverrides((prev) => ({
      ...prev,
      [updatedProduct.id]: updatedProduct,
    }));
  };

  const createOrder = async (order: TrackedOrder): Promise<TrackedOrder> => {
    if (
      !firebaseUser ||
      firebaseUser.isAnonymous ||
      !firebaseUser.email ||
      !firebaseUser.emailVerified ||
      pendingEmailVerification
    ) {
      throw new Error('Please verify your email and sign in before placing your order.');
    }

    const cleanPhone = order.phone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    const phoneSuffix = (phoneDigits.slice(-8) || cleanPhone.slice(-8)).slice(0, 10);

    const groupedDeductions = new Map<
      string,
      Map<string, { colorName: string; productName: string; qty: number }>
    >();
    if (Array.isArray(order.orderItems)) {
      for (const item of order.orderItems) {
        const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
        if (!item.productId || !item.colorId || qty <= 0) continue;
        let colorMap = groupedDeductions.get(item.productId);
        if (!colorMap) {
          colorMap = new Map();
          groupedDeductions.set(item.productId, colorMap);
        }
        const existingEntry = colorMap.get(item.colorId);
        colorMap.set(item.colorId, {
          colorName: item.colorName || existingEntry?.colorName || item.colorId,
          productName: item.productName || existingEntry?.productName || item.productId,
          qty: (existingEntry?.qty || 0) + qty,
        });
      }
    }

    const placedAt = new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

    try {
      const savedOrder = await runTransaction(db, async (tx) => {
        const counterRef = doc(db, 'meta', 'orderCounter');
        const counterSnap = await tx.get(counterRef);

        const productReads: {
          pid: string;
          prodRef: ReturnType<typeof doc>;
          prodData: Product | null;
          colorMap: Map<string, { colorName: string; productName: string; qty: number }>;
        }[] = [];

        for (const [pid, colorMap] of groupedDeductions.entries()) {
          const prodRef = doc(db, 'products', pid);
          const prodSnap = await tx.get(prodRef);
          productReads.push({
            pid,
            prodRef,
            prodData: prodSnap.exists() ? (prodSnap.data() as Product) : null,
            colorMap,
          });
        }

        const productUpdates: {
          prodRef: ReturnType<typeof doc>;
          patch: Record<string, unknown>;
        }[] = [];

        for (const { prodRef, prodData, colorMap } of productReads) {
          if (!prodData) continue;

          if (!prodData.inStock) {
            throw new StockValidationError(`${prodData.name} is currently out of stock.`);
          }

          const colors = Array.isArray(prodData.colors) ? prodData.colors : [];
          const normalizedCounts = colors.map((c) => getColorAvailableCount(prodData, c));
          const updatedColors = colors.map((c, cIdx) => ({
            ...c,
            stockCount: c.inStock
              ? normalizedCounts[cIdx]
              : typeof c.stockCount === 'number' && Number.isFinite(c.stockCount)
              ? Math.max(0, Math.round(c.stockCount))
              : 0,
          }));

          let totalUnitsDeducted = 0;
          for (const [colorId, req] of colorMap.entries()) {
            let targetIdx = updatedColors.findIndex((c) => c.id === colorId);
            if (targetIdx === -1) {
              targetIdx = updatedColors.findIndex(
                (c) => c.name.trim().toLowerCase() === req.colorName.trim().toLowerCase()
              );
            }
            if (targetIdx === -1) {
              throw new StockValidationError(
                `${req.colorName} colour is no longer available for ${prodData.name}.`
              );
            }

            const avail = normalizedCounts[targetIdx];
            if (avail <= 0) {
              throw new StockValidationError(
                `${prodData.name} (${updatedColors[targetIdx].name}) is currently out of stock.`
              );
            }
            if (req.qty > avail) {
              throw new StockValidationError(
                `Only ${avail} left for ${prodData.name} (${updatedColors[targetIdx].name}). Please reduce your cart quantity.`
              );
            }

            const nextCount = avail - req.qty;
            updatedColors[targetIdx] = {
              ...updatedColors[targetIdx],
              stockCount: nextCount,
              inStock: nextCount > 0,
            };
            totalUnitsDeducted += req.qty;
          }

          if (totalUnitsDeducted <= 0) continue;

          const existingStockCount =
            typeof prodData.stockCount === 'number' && Number.isFinite(prodData.stockCount)
              ? Math.max(0, Math.round(prodData.stockCount))
              : normalizedCounts.reduce((s, n) => s + n, 0);
          const colorSumAfter = updatedColors.reduce(
            (sum, c) => sum + (c.inStock && (c.stockCount || 0) > 0 ? c.stockCount || 0 : 0),
            0
          );
          const nextTotalStock = Math.min(
            colorSumAfter,
            Math.max(0, existingStockCount - totalUnitsDeducted)
          );
          const nextProductInStock =
            nextTotalStock > 0 && updatedColors.some((c) => c.inStock && (c.stockCount || 0) > 0);
          const stockDelta = Math.max(0, existingStockCount - nextTotalStock);
          const prevOrderCount =
            typeof prodData.orderCount === 'number' && Number.isFinite(prodData.orderCount)
              ? Math.max(0, Math.round(prodData.orderCount))
              : 0;

          productUpdates.push({
            prodRef,
            patch: {
              inStock: nextProductInStock,
              stockCount: nextTotalStock,
              colors: sanitizeColorsForFirestore(prodData, updatedColors),
              orderCount: prevOrderCount + stockDelta,
              updatedAt: serverTimestamp(),
            },
          });
        }

        const currentCounter = counterSnap.exists()
          ? Math.max(0, Math.round(Number(counterSnap.data()?.lastOrderNumber) || 0))
          : 0;
        const nextNum = currentCounter + 1;

        if (counterSnap.exists()) {
          tx.update(counterRef, {
            lastOrderNumber: nextNum,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(counterRef, {
            lastOrderNumber: 1,
            updatedAt: serverTimestamp(),
          });
        }

        for (const upd of productUpdates) {
          tx.update(upd.prodRef, upd.patch);
        }

        const cleanedOrderItems = Array.isArray(order.orderItems)
          ? order.orderItems.slice(0, 30).map((item) => {
              const cleaned: Record<string, unknown> = {
                productId: item.productId,
                productName: item.productName,
                colorId: item.colorId,
                colorName: item.colorName,
                quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
              };
              if (item.inkColorId) cleaned.inkColorId = item.inkColorId;
              if (item.inkColorName) cleaned.inkColorName = item.inkColorName;
              return cleaned;
            })
          : undefined;

        const orderDocPayload: Record<string, unknown> = {
          orderId: `#${nextNum}`,
          serialNumber: nextNum,
          userId: firebaseUser.uid,
          userEmail: firebaseUser.email,
          phone: cleanPhone,
          phoneSuffix,
          customerName: order.customerName.trim().slice(0, 100),
          city: order.city.trim().slice(0, 80),
          address: order.address.trim().slice(0, 400),
          paymentMethod: 'cod',
          totalBdt: Math.max(0, Number(order.totalBdt) || 0),
          itemsSummary: order.itemsSummary.trim().slice(0, 1000),
          placedAt,
          currentStageIndex: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        if (
          order.city === 'Al Amanah Academy' &&
          (order.academyClass === '5' || order.academyClass === '6' || order.academyClass === '7')
        ) {
          orderDocPayload.academyClass = order.academyClass;
        }
        if (cleanedOrderItems && cleanedOrderItems.length > 0) {
          orderDocPayload.orderItems = cleanedOrderItems;
        }

        const orderDocRef = doc(db, 'orders', `order-${nextNum}`);
        tx.set(orderDocRef, orderDocPayload);

        return {
          ...order,
          orderId: `#${nextNum}`,
          serialNumber: nextNum,
          userId: firebaseUser.uid,
          userEmail: firebaseUser.email || undefined,
          phone: cleanPhone,
          placedAt,
          currentStageIndex: 1,
          isDemoRecord: false,
        };
      });

      return savedOrder;
    } catch (err) {
      if (err instanceof StockValidationError) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, 'orders');
    }
  };

  const updateOrderStage = async (orderId: string, stageIndex: number) => {
    if (!isFirebaseAdmin) {
      showToast('Connect Google Admin Sync to update order status');
      return;
    }
    const clamped = Math.max(0, Math.min(4, stageIndex));
    const target = cloudAdminOrders.find((o) => o.orderId === orderId);
    const serial = target?.serialNumber || parseSerialNumber(orderId);
    if (!serial) {
      showToast('Invalid order ID');
      return;
    }

    try {
      await updateDoc(doc(db, 'orders', `order-${serial}`), {
        currentStageIndex: clamped,
        updatedAt: serverTimestamp(),
      });
      showToast(`Order ${orderId} marked as ${STAGE_LABELS[clamped]}`);
    } catch (err) {
      showToast(formatLiveSyncError(err));
      handleFirestoreError(err, OperationType.UPDATE, `orders/order-${serial}`);
    }
  };

  const deleteOrder = async (orderId: string) => {
    if (!isFirebaseAdmin) {
      showToast('Connect Google Admin Sync to delete orders');
      return;
    }
    const targetOrder = cloudAdminOrders.find((o) => o.orderId === orderId);
    const serial = targetOrder?.serialNumber || parseSerialNumber(orderId);
    if (!serial) return;

    const orderDocRef = doc(db, 'orders', `order-${serial}`);

    try {
      const totalUnitsToRestore = await runTransaction(db, async (tx) => {
        const orderSnap = await tx.get(orderDocRef);
        if (!orderSnap.exists()) return 0;

        const orderData = orderSnap.data() as Record<string, unknown>;
        const restoreList: {
          productId: string;
          colorId?: string;
          colorName?: string;
          qty: number;
        }[] = [];

        if (Array.isArray(orderData.orderItems) && orderData.orderItems.length > 0) {
          for (const rawItem of orderData.orderItems as OrderLineItem[]) {
            const qty = Math.max(0, Math.round(Number(rawItem.quantity) || 0));
            if (rawItem.productId && qty > 0) {
              restoreList.push({
                productId: rawItem.productId,
                colorId: rawItem.colorId,
                colorName: rawItem.colorName,
                qty,
              });
            }
          }
        } else if (typeof orderData.itemsSummary === 'string' && orderData.itemsSummary) {
          const parsedLegacy = parseOrderSummaryItems(orderData.itemsSummary, products);
          for (const parsed of parsedLegacy) {
            const qty = Math.max(0, Math.round(Number.parseInt(parsed.quantity, 10) || 0));
            if (parsed.productId && qty > 0) {
              restoreList.push({
                productId: parsed.productId,
                colorId: parsed.colorId,
                colorName: parsed.bodyColorName,
                qty,
              });
            }
          }
        }

        const groupedRestores = new Map<
          string,
          { colorId?: string; colorName?: string; qty: number }[]
        >();
        let totalUnits = 0;
        for (const item of restoreList) {
          const list = groupedRestores.get(item.productId) || [];
          list.push(item);
          groupedRestores.set(item.productId, list);
          totalUnits += item.qty;
        }

        const readProducts: {
          prodRef: ReturnType<typeof doc>;
          prodData: Product | null;
          entries: { colorId?: string; colorName?: string; qty: number }[];
        }[] = [];

        for (const [pid, entries] of groupedRestores.entries()) {
          const prodRef = doc(db, 'products', pid);
          const prodSnap = await tx.get(prodRef);
          readProducts.push({
            prodRef,
            prodData: prodSnap.exists() ? (prodSnap.data() as Product) : null,
            entries,
          });
        }

        for (const { prodRef, prodData, entries } of readProducts) {
          if (!prodData || !Array.isArray(prodData.colors) || prodData.colors.length === 0) {
            continue;
          }

          const updatedColors = prodData.colors.map((c) => {
            const avail = getColorAvailableCount(prodData, c);
            return {
              ...c,
              inStock: c.inStock && avail > 0,
              stockCount: c.inStock ? avail : 0,
            };
          });

          for (const entry of entries) {
            let targetIdx = entry.colorId
              ? updatedColors.findIndex((c) => c.id === entry.colorId)
              : -1;
            if (targetIdx === -1 && entry.colorName) {
              const lowerColor = entry.colorName.trim().toLowerCase();
              targetIdx = updatedColors.findIndex(
                (c) => c.name.trim().toLowerCase() === lowerColor
              );
            }
            if (targetIdx === -1 && updatedColors.length === 1) {
              targetIdx = 0;
            }
            if (targetIdx !== -1) {
              const prevQty = Math.max(0, Math.round(updatedColors[targetIdx].stockCount || 0));
              const nextQty = prevQty + entry.qty;
              updatedColors[targetIdx] = {
                ...updatedColors[targetIdx],
                stockCount: nextQty,
                inStock: nextQty > 0,
              };
            }
          }

          const nextTotalStock = updatedColors.reduce(
            (sum, c) => sum + (c.inStock && (c.stockCount || 0) > 0 ? c.stockCount || 0 : 0),
            0
          );
          const nextInStock =
            updatedColors.some((c) => c.inStock && (c.stockCount || 0) > 0) && nextTotalStock > 0;
          const restoredForProduct = entries.reduce((sum, e) => sum + e.qty, 0);
          const prevOrderCount =
            typeof prodData.orderCount === 'number' && Number.isFinite(prodData.orderCount)
              ? Math.max(0, Math.round(prodData.orderCount))
              : 0;

          tx.update(prodRef, {
            colors: sanitizeColorsForFirestore(prodData, updatedColors),
            stockCount: nextTotalStock,
            inStock: nextInStock,
            orderCount: Math.max(0, prevOrderCount - restoredForProduct),
            updatedAt: serverTimestamp(),
          });
        }

        tx.delete(orderDocRef);
        return totalUnits;
      });

      showToast(
        totalUnitsToRestore > 0
          ? `Order ${orderId} deleted · restored ${totalUnitsToRestore} item${
              totalUnitsToRestore === 1 ? '' : 's'
            } to stock`
          : `Order ${orderId} deleted`
      );
    } catch (err) {
      showToast(formatLiveSyncError(err));
      handleFirestoreError(err, OperationType.DELETE, `orders/order-${serial}`);
    }
  };

  const addAdminProduct = async (input: NewProductInput) => {
    if (!isAdmin) {
      return { ok: false, error: 'Admin sign-in required.' };
    }
    const trimmedName = input.name.trim();
    const trimmedBrand = (input.brand || '').trim() || 'Arefin Mart';
    const isOther = input.category === 'other-products';
    if (trimmedName.length < 2) {
      return { ok: false, error: 'Please enter a valid product name.' };
    }
    if (!Number.isFinite(input.priceBdt) || input.priceBdt <= 0) {
      return { ok: false, error: 'Please enter a valid price in ৳ BDT.' };
    }
    const fallbackPerColor = Math.max(
      1,
      Math.round(
        (Number.isFinite(input.stockCount) ? input.stockCount : 50) / Math.max(1, input.colors.length)
      )
    );
    const validColors = input.colors
      .map((c) => {
        const hasExplicitCount =
          typeof c.stockCount === 'number' && Number.isFinite(c.stockCount);
        const rawCount = hasExplicitCount
          ? Math.max(0, Math.round(c.stockCount!))
          : fallbackPerColor;
        const colorInStock = c.inStock !== false && rawCount > 0;
        return {
          id: c.id,
          name: c.name.trim(),
          hex: c.hex.trim() || '#FF1428',
          inStock: colorInStock,
          stockCount: colorInStock ? Math.max(1, rawCount) : 0,
          image: c.image?.trim() || undefined,
          inkColors:
            !isOther && Array.isArray(c.inkColors) && c.inkColors.length > 0
              ? normalizeInkColorsList(c.inkColors)
              : undefined,
        };
      })
      .filter((c) => c.name.length > 0);

    if (validColors.length === 0) {
      return { ok: false, error: 'Please add at least one colour option.' };
    }

    const catMeta = CATALOGUE_CATEGORIES.find((c) => c.id === input.category);
    const categoryLabel =
      input.categoryLabel?.trim() || catMeta?.label || (isOther ? 'Other Products' : 'Gel Pens');
    const baseSlug = slugifyProductName(trimmedName);
    const slugTaken = products.some((p) => p.slug === baseSlug || p.id === baseSlug);
    const uniqueSlug = slugTaken ? `${baseSlug}-${String(Date.now()).slice(-4)}` : baseSlug;

    const colorImages = validColors.map((c) => c.image).filter((x): x is string => Boolean(x));
    const mergedImages = Array.from(new Set([...input.images.filter(Boolean), ...colorImages]));

    const variantInksFlat = isOther ? [] : validColors.flatMap((c) => c.inkColors || []);
    const normalizedInks = isOther
      ? []
      : normalizeInkColorsList(
          [...(input.inkColors || []), ...variantInksFlat],
          input.inkColor,
          input.inkColorHex
        );

    const totalColorStock = validColors.reduce(
      (sum, c) => sum + (c.inStock ? c.stockCount : 0),
      0
    );
    const hasAnyColorInStock = validColors.some((c) => c.inStock) && totalColorStock > 0;

    const newProduct: Product = {
      id: uniqueSlug,
      slug: uniqueSlug,
      name: trimmedName,
      brand: trimmedBrand,
      category: input.category,
      categoryLabel,
      shortDescription:
        input.shortDescription.trim() ||
        `${trimmedName} (${validColors.map((c) => c.name).join(', ')}) from ${categoryLabel}.`,
      description:
        input.description?.trim() ||
        input.shortDescription.trim() ||
        `${trimmedName} in ${categoryLabel}, available in ${validColors
          .map((c) => c.name)
          .join(', ')}.`,
      priceBdt: Math.round(input.priceBdt),
      originalPriceBdt:
        input.originalPriceBdt && input.originalPriceBdt > input.priceBdt
          ? Math.round(input.originalPriceBdt)
          : undefined,
      rating: 0,
      reviewCount: 0,
      popularityScore: 95,
      orderCount: 0,
      createdAtMs: Date.now(),
      featured: Boolean(input.featured),
      featuredUntilMs:
        input.featured &&
        typeof input.featuredUntilMs === 'number' &&
        Number.isFinite(input.featuredUntilMs) &&
        input.featuredUntilMs > 0
          ? Math.round(input.featuredUntilMs)
          : undefined,
      featuredOrder:
        input.featured &&
        typeof input.featuredOrder === 'number' &&
        Number.isFinite(input.featuredOrder) &&
        input.featuredOrder >= 1
          ? Math.min(10000, Math.round(input.featuredOrder))
          : undefined,
      isNew: true,
      inStock: !input.outOfStock && hasAnyColorInStock,
      stockCount: input.outOfStock ? 0 : totalColorStock,
      images: mergedImages,
      colors: validColors.map((c, idx) => {
        const entry: Product['colors'][number] = {
          id: c.id || `${slugifyProductName(c.name)}-${idx + 1}`,
          name: c.name,
          hex: c.hex,
          inStock: c.inStock,
          stockCount: c.stockCount,
          image: c.image || mergedImages[0],
        };
        if (!isOther) {
          entry.inkColors = c.inkColors && c.inkColors.length > 0 ? c.inkColors : normalizedInks;
        }
        return entry;
      }),
      specs: isOther
        ? {
            tipSize: input.tipSize?.trim() || 'Standard',
            inkType: input.inkType?.trim() || 'N/A',
            bodyMaterial: input.bodyMaterial?.trim() || 'Standard',
            weight: 'Standard',
            origin: trimmedBrand,
          }
        : {
            tipSize: input.tipSize?.trim() || '0.5 mm Fine Point',
            inkType: input.inkType?.trim() || 'Smooth Writing Ink',
            inkColor: normalizedInks.map((i) => i.name).join(', '),
            inkColorHex: normalizedInks[0].hex,
            inkColors: normalizedInks,
            bodyMaterial: input.bodyMaterial?.trim() || 'Ergonomic Studio Barrel',
            weight: '12 g',
            origin: trimmedBrand,
          },
      sampleReviews: [],
    };

    if (isFirebaseAdmin) {
      try {
        await ensureCatalogSeeded();
        await setDoc(
          doc(db, 'products', newProduct.id),
          serializeProductForFirestore(newProduct, true)
        );
        showToast(`Saved ${newProduct.name} to live cloud catalog`);
        return { ok: true, product: newProduct };
      } catch (err) {
        return { ok: false, error: formatLiveSyncError(err) };
      }
    }

    setDeletedProductIds((prev) => prev.filter((id) => id !== newProduct.id));
    setCustomProducts((prev) => [newProduct, ...prev]);
    setCatalogDraftAt(new Date().toISOString());
    showToast(`Added ${newProduct.name} locally (connect Google Sync to publish live)`);
    return { ok: true, product: newProduct };
  };

  const updateAdminProduct = async (productId: string, input: NewProductInput) => {
    if (!isAdmin) {
      return { ok: false, error: 'Admin sign-in required.' };
    }
    const existing = products.find((p) => p.id === productId);
    if (!existing) {
      return { ok: false, error: 'Product not found.' };
    }
    const trimmedName = input.name.trim();
    const trimmedBrand = (input.brand || existing.brand || '').trim() || 'Arefin Mart';
    const isOther = input.category === 'other-products';
    if (trimmedName.length < 2) {
      return { ok: false, error: 'Please enter a valid product name.' };
    }
    if (!Number.isFinite(input.priceBdt) || input.priceBdt <= 0) {
      return { ok: false, error: 'Please enter a valid price in ৳ BDT.' };
    }
    const fallbackPerColor = Math.max(
      1,
      Math.round(
        (Number.isFinite(input.stockCount) ? input.stockCount : existing.stockCount || 50) /
          Math.max(1, input.colors.length)
      )
    );
    const validColors = input.colors
      .map((c) => {
        const hasExplicitCount =
          typeof c.stockCount === 'number' && Number.isFinite(c.stockCount);
        const rawCount = hasExplicitCount
          ? Math.max(0, Math.round(c.stockCount!))
          : fallbackPerColor;
        const colorInStock = c.inStock !== false && rawCount > 0;
        return {
          id: c.id,
          name: c.name.trim(),
          hex: c.hex.trim() || '#FF1428',
          inStock: colorInStock,
          stockCount: colorInStock ? Math.max(1, rawCount) : 0,
          image: c.image?.trim() || undefined,
          inkColors:
            !isOther && Array.isArray(c.inkColors) && c.inkColors.length > 0
              ? normalizeInkColorsList(c.inkColors)
              : undefined,
        };
      })
      .filter((c) => c.name.length > 0);

    if (validColors.length === 0) {
      return { ok: false, error: 'Please keep at least one colour option.' };
    }

    const catMeta = CATALOGUE_CATEGORIES.find((c) => c.id === input.category);
    const categoryLabel = input.categoryLabel?.trim() || catMeta?.label || existing.categoryLabel;
    const colorImages = validColors.map((c) => c.image).filter((x): x is string => Boolean(x));
    const mergedImages = Array.from(
      new Set([...input.images.filter(Boolean), ...colorImages, ...existing.images].filter(Boolean))
    );

    const totalColorStock = validColors.reduce(
      (sum, c) => sum + (c.inStock ? c.stockCount : 0),
      0
    );
    const hasAnyColorInStock = validColors.some((c) => c.inStock) && totalColorStock > 0;
    const nextInStock = !input.outOfStock && hasAnyColorInStock;

    const variantInksFlat = isOther ? [] : validColors.flatMap((c) => c.inkColors || []);
    const normalizedInks = isOther
      ? []
      : normalizeInkColorsList(
          [...(input.inkColors || []), ...variantInksFlat],
          input.inkColor || existing.specs.inkColor,
          input.inkColorHex || existing.specs.inkColorHex
        );

    const updatedProduct: Product = {
      ...existing,
      name: trimmedName,
      brand: trimmedBrand,
      category: input.category,
      categoryLabel,
      shortDescription:
        input.shortDescription.trim() ||
        `${trimmedName} (${validColors.map((c) => c.name).join(', ')}) from ${categoryLabel}.`,
      description:
        input.description?.trim() ||
        input.shortDescription.trim() ||
        existing.description,
      priceBdt: Math.round(input.priceBdt),
      originalPriceBdt:
        input.originalPriceBdt && input.originalPriceBdt > input.priceBdt
          ? Math.round(input.originalPriceBdt)
          : undefined,
      featured: Boolean(input.featured),
      featuredUntilMs:
        input.featured &&
        typeof input.featuredUntilMs === 'number' &&
        Number.isFinite(input.featuredUntilMs) &&
        input.featuredUntilMs > 0
          ? Math.round(input.featuredUntilMs)
          : undefined,
      featuredOrder:
        input.featured &&
        typeof input.featuredOrder === 'number' &&
        Number.isFinite(input.featuredOrder) &&
        input.featuredOrder >= 1
          ? Math.min(10000, Math.round(input.featuredOrder))
          : undefined,
      inStock: nextInStock,
      stockCount: totalColorStock,
      images: mergedImages.length > 0 ? mergedImages : existing.images,
      colors: validColors.map((c, idx) => {
        const entry: Product['colors'][number] = {
          id: c.id || `${slugifyProductName(c.name)}-${idx + 1}`,
          name: c.name,
          hex: c.hex,
          inStock: c.inStock,
          stockCount: c.stockCount,
          image: c.image || mergedImages[0] || existing.images[0],
        };
        if (!isOther) {
          entry.inkColors = c.inkColors && c.inkColors.length > 0 ? c.inkColors : normalizedInks;
        }
        return entry;
      }),
      specs: isOther
        ? {
            tipSize: input.tipSize?.trim() || 'Standard',
            inkType: input.inkType?.trim() || 'N/A',
            bodyMaterial: input.bodyMaterial?.trim() || existing.specs.bodyMaterial || 'Standard',
            weight: existing.specs.weight || 'Standard',
            origin: trimmedBrand,
          }
        : {
            ...existing.specs,
            tipSize: input.tipSize?.trim() || existing.specs.tipSize,
            inkType: input.inkType?.trim() || existing.specs.inkType,
            inkColor: normalizedInks.map((i) => i.name).join(', '),
            inkColorHex: normalizedInks[0].hex,
            inkColors: normalizedInks,
            bodyMaterial: input.bodyMaterial?.trim() || existing.specs.bodyMaterial,
            origin: trimmedBrand,
          },
    };

    if (isFirebaseAdmin) {
      try {
        await ensureCatalogSeeded();
        const prodRef = doc(db, 'products', productId);
        const snap = await getDoc(prodRef);
        if (snap.exists()) {
          await setDoc(
            prodRef,
            serializeProductForFirestore(updatedProduct, false, snap.data().createdAt)
          );
        } else {
          await setDoc(prodRef, serializeProductForFirestore(updatedProduct, true));
        }
        showToast(`Updated ${updatedProduct.name} in live cloud catalog`);
        return { ok: true, product: updatedProduct };
      } catch (err) {
        return { ok: false, error: formatLiveSyncError(err) };
      }
    }

    persistLocalProductFallback(updatedProduct);
    setCatalogDraftAt(new Date().toISOString());
    showToast(`Updated ${updatedProduct.name} locally`);
    return { ok: true, product: updatedProduct };
  };

  const toggleProductOutOfStock = async (productId: string) => {
    if (!isAdmin) return;
    const existing = products.find((p) => p.id === productId);
    if (!existing) return;

    const nextInStock = !existing.inStock;
    const anyExistingColorInStock = existing.colors.some((c) => c.inStock);
    const nextColors = existing.colors.map((c) => {
      const currentCount =
        typeof c.stockCount === 'number' && Number.isFinite(c.stockCount)
          ? Math.max(0, Math.round(c.stockCount))
          : getColorAvailableCount(existing, c);
      if (nextInStock && !anyExistingColorInStock) {
        return {
          ...c,
          inStock: true,
          stockCount: Math.max(1, currentCount || 25),
        };
      }
      if (nextInStock && c.inStock && currentCount <= 0) {
        return {
          ...c,
          stockCount: 25,
        };
      }
      return {
        ...c,
        stockCount: currentCount,
      };
    });
    const nextStockCount = nextInStock
      ? nextColors.reduce((sum, c) => sum + (c.inStock ? c.stockCount || 0 : 0), 0)
      : existing.stockCount;

    const nextProduct: Product = {
      ...existing,
      inStock: nextInStock,
      stockCount: nextStockCount,
      colors: nextColors,
    };

    if (isFirebaseAdmin) {
      try {
        await ensureCatalogSeeded();
        const prodRef = doc(db, 'products', productId);
        const snap = await getDoc(prodRef);
        if (snap.exists()) {
          await updateDoc(prodRef, {
            inStock: nextInStock,
            stockCount: nextStockCount,
            colors: sanitizeColorsForFirestore(nextProduct, nextColors),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(prodRef, serializeProductForFirestore(nextProduct, true));
        }
        showToast(
          nextInStock
            ? `${existing.name} is back In Stock`
            : `${existing.name} marked Out of Stock`
        );
      } catch (err) {
        showToast(formatLiveSyncError(err));
      }
      return;
    }

    persistLocalProductFallback(nextProduct);
    setCatalogDraftAt(new Date().toISOString());
    showToast(
      nextInStock
        ? `${existing.name} is back In Stock (local)`
        : `${existing.name} marked Out of Stock (local)`
    );
  };

  const toggleProductColorStock = async (productId: string, colorId: string) => {
    if (!isAdmin) return;
    const existing = products.find((p) => p.id === productId);
    if (!existing) return;

    const targetColor = existing.colors.find((c) => c.id === colorId);
    if (!targetColor) return;

    const nextColorInStock = !targetColor.inStock;
    const updatedColors = existing.colors.map((c) => {
      const prevCount =
        typeof c.stockCount === 'number' && Number.isFinite(c.stockCount)
          ? Math.max(0, Math.round(c.stockCount))
          : getColorAvailableCount(existing, c);
      if (c.id === colorId) {
        return {
          ...c,
          inStock: nextColorInStock,
          stockCount: nextColorInStock ? Math.max(1, prevCount || 25) : prevCount,
        };
      }
      return {
        ...c,
        stockCount: prevCount,
      };
    });
    const hasAnyColorInStock = updatedColors.some((c) => c.inStock);
    const totalColorStock = updatedColors.reduce(
      (sum, c) => sum + (c.inStock ? Math.max(0, c.stockCount || 0) : 0),
      0
    );
    const nextProductInStock =
      hasAnyColorInStock && totalColorStock > 0
        ? nextColorInStock
          ? true
          : existing.inStock
        : false;
    const nextStockCount = totalColorStock;

    const nextProduct: Product = {
      ...existing,
      inStock: nextProductInStock,
      stockCount: nextStockCount,
      colors: updatedColors,
    };

    if (isFirebaseAdmin) {
      try {
        await ensureCatalogSeeded();
        const prodRef = doc(db, 'products', productId);
        const snap = await getDoc(prodRef);
        if (snap.exists()) {
          await updateDoc(prodRef, {
            inStock: nextProductInStock,
            stockCount: nextStockCount,
            colors: sanitizeColorsForFirestore(nextProduct, updatedColors),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(prodRef, serializeProductForFirestore(nextProduct, true));
        }
        showToast(
          nextColorInStock
            ? `${existing.name} (${targetColor.name}) is back In Stock`
            : `${existing.name} (${targetColor.name}) marked Out of Stock`
        );
      } catch (err) {
        showToast(formatLiveSyncError(err));
      }
      return;
    }

    persistLocalProductFallback(nextProduct);
    setCatalogDraftAt(new Date().toISOString());
    showToast(
      nextColorInStock
        ? `${existing.name} (${targetColor.name}) is back In Stock (local)`
        : `${existing.name} (${targetColor.name}) marked Out of Stock (local)`
    );
  };

  const updateFeaturedProductsOrder = async (orderedProductIds: string[]) => {
    if (!isAdmin) return;
    const cleanIds = Array.from(new Set(orderedProductIds.filter(Boolean)));
    if (cleanIds.length === 0) return;

    if (isFirebaseAdmin) {
      try {
        await ensureCatalogSeeded();
        const batch = writeBatch(db);
        let writeCount = 0;
        cleanIds.forEach((pid, idx) => {
          const prod = products.find((p) => p.id === pid);
          const nextSerial = idx + 1;
          if (prod && prod.featuredOrder === nextSerial) return;
          batch.update(doc(db, 'products', pid), {
            featuredOrder: nextSerial,
            updatedAt: serverTimestamp(),
          });
          writeCount += 1;
        });
        if (writeCount > 0) {
          await batch.commit();
          showToast('Featured product serial order updated');
        }
      } catch (err) {
        showToast(formatLiveSyncError(err));
      }
      return;
    }

    cleanIds.forEach((pid, idx) => {
      const prod = products.find((p) => p.id === pid);
      if (!prod) return;
      persistLocalProductFallback({ ...prod, featuredOrder: idx + 1 });
    });
    setCatalogDraftAt(new Date().toISOString());
    showToast('Featured product serial order updated (local)');
  };

  const deleteAdminProduct = async (productId: string) => {
    if (!isAdmin) return;

    if (isFirebaseAdmin) {
      try {
        await ensureCatalogSeeded();
        await deleteDoc(doc(db, 'products', productId));
        showToast('Product deleted from live cloud catalog');
      } catch (err) {
        showToast(formatLiveSyncError(err));
      }
      return;
    }

    setCustomProducts((prev) => prev.filter((p) => p.id !== productId));
    setProductOverrides((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    setDeletedProductIds((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
    setCatalogDraftAt(new Date().toISOString());
    showToast('Product deleted locally');
  };

  const submitProductRating = async (
    productId: string,
    rating: number,
    comment?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (
      !firebaseUser ||
      firebaseUser.isAnonymous ||
      !firebaseUser.email ||
      !firebaseUser.emailVerified ||
      pendingEmailVerification
    ) {
      return { ok: false, error: 'Please verify your email and sign in to rate this product.' };
    }
    const cleanRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 0)));
    if (!Number.isFinite(cleanRating) || cleanRating < 1 || cleanRating > 5) {
      return { ok: false, error: 'Please select a star rating from 1 to 5.' };
    }
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) {
      return { ok: false, error: 'Product could not be found.' };
    }

    const cleanName = (
      cloudUserProfile?.fullName ||
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0] ||
      'Customer'
    )
      .trim()
      .slice(0, 80);
    const cleanComment = (comment || '').trim().slice(0, 400);
    const ratingId = `${productId}__${firebaseUser.uid}`;
    const ratingRef = doc(db, 'productRatings', ratingId);

    try {
      const existingSnap = await getDoc(ratingRef);
      if (existingSnap.exists()) {
        await updateDoc(ratingRef, {
          customerName: cleanName,
          rating: cleanRating,
          comment: cleanComment,
          updatedAt: serverTimestamp(),
        });
        showToast(`Updated your ${cleanRating}★ rating for ${targetProduct.name}`);
      } else {
        const createPayload: Record<string, unknown> = {
          id: ratingId,
          productId,
          userId: firebaseUser.uid,
          customerName: cleanName,
          rating: cleanRating,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (cleanComment) {
          createPayload.comment = cleanComment;
        }
        await setDoc(ratingRef, createPayload);
        showToast(`Submitted your ${cleanRating}★ rating for ${targetProduct.name}`);
      }
      return { ok: true };
    } catch (err) {
      const message = formatLiveSyncError(err, 'Could not save your rating right now.');
      showToast(message);
      return { ok: false, error: message };
    }
  };

  const deleteProductRating = async (ratingId: string): Promise<{ ok: boolean; error?: string }> => {
    if (
      !firebaseUser ||
      firebaseUser.isAnonymous ||
      !firebaseUser.email ||
      pendingEmailVerification
    ) {
      return { ok: false, error: 'Please complete sign-in first.' };
    }
    const target = cloudRatings.find((r) => r.id === ratingId);
    if (target && target.userId !== firebaseUser.uid && !isFirebaseAdmin) {
      return { ok: false, error: 'You can only remove your own rating.' };
    }
    try {
      await deleteDoc(doc(db, 'productRatings', ratingId));
      showToast('Rating removed');
      return { ok: true };
    } catch (err) {
      const message = formatLiveSyncError(err, 'Could not remove rating right now.');
      showToast(message);
      return { ok: false, error: message };
    }
  };

  const chatWidgetConfig = cloudChatWidgetConfig ?? localChatWidgetConfig;

  const updateChatWidgetConfig = async (
    next: ChatWidgetConfig
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isAdmin) {
      return { ok: false, error: 'Admin sign-in is required to customize the chat widget.' };
    }
    const sanitized = sanitizeChatWidgetConfig(next);
    setLocalChatWidgetConfig(sanitized);

    if (isFirebaseAdmin) {
      try {
        const firestorePayload: Record<string, unknown> = {
          enabled: sanitized.enabled,
          whatsappNumber: sanitized.whatsappNumber,
          whatsappLink: sanitized.whatsappLink || '',
          whatsappLabel: sanitized.whatsappLabel || 'WhatsApp',
          prefillMessage: sanitized.prefillMessage,
          buttonLabel: sanitized.buttonLabel || 'Chat with us',
          iconStyle: sanitized.iconStyle,
          customIconUrl: sanitized.customIconUrl || '',
          buttonColor: sanitized.buttonColor,
          buttonSize: sanitized.buttonSize ?? 56,
          channels: sanitized.channels.map((ch) => ({
            id: ch.id,
            platform: ch.platform,
            label: ch.label,
            handle: ch.handle,
            url: ch.url,
            prefillMessage: ch.prefillMessage || '',
            iconStyle: ch.iconStyle || 'platform',
            customIconUrl: ch.customIconUrl || '',
            color: ch.color || '#25D366',
            enabled: ch.enabled,
          })),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'meta', 'chatWidget'), firestorePayload);
        setCloudChatWidgetConfig(sanitized);
        showToast('Saved live WhatsApp & chat launcher settings');
        return { ok: true };
      } catch (err) {
        const message = formatLiveSyncError(err, 'Could not sync chat settings to cloud.');
        showToast(message);
        return { ok: false, error: message };
      }
    }

    showToast('Chat settings saved locally — connect Google Sync to publish across all devices');
    return { ok: true };
  };

  const checkUsernameAvailability = async (
    rawUsername: string
  ): Promise<{ available: boolean; normalized: string }> => {
    const normalized = rawUsername.trim().replace(/^@+/, '').toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(normalized)) {
      return { available: false, normalized };
    }
    try {
      const snap = await getDoc(doc(db, 'usernames', normalized));
      return { available: !snap.exists(), normalized };
    } catch {
      return { available: true, normalized };
    }
  };

  const sendFirebaseVerificationForUser = async (user: User): Promise<AuthActionResult> => {
    if (!user.email) {
      return { ok: false, error: 'No email address found for your account.' };
    }
    try {
      if (activeVerifyTokenIdRef.current) {
        void consumeAuthActionToken(activeVerifyTokenIdRef.current);
      }
      const { tokenId, expiresAtMs } = await createAuthActionToken('verifyEmail');
      activeVerifyTokenIdRef.current = tokenId;
      setEmailVerificationExpiresAtMs(expiresAtMs);

      const storedMeta = readStorage<{ uid?: string; challengeToken?: string } | null>(
        STORAGE_KEYS.verifyLinkMeta,
        null
      );
      const prevChallenge =
        emailOtpChallengeTokenRef.current ||
        (storedMeta?.uid === user.uid ? storedMeta.challengeToken : undefined);

      try {
        const idToken = await user.getIdToken();
        const apiResp = await fetch('/api/auth/send-email-otp', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            challengeToken: prevChallenge,
            actionTokenId: tokenId,
            actionExpMs: expiresAtMs,
          }),
        });
        const apiData = (await apiResp.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          challengeToken?: string;
          cooldownSeconds?: number;
          retryAfterSec?: number;
          error?: string;
        };

        if (apiResp.ok && apiData.ok && apiData.challengeToken) {
          emailOtpChallengeTokenRef.current = apiData.challengeToken;
          try {
            localStorage.setItem(
              STORAGE_KEYS.verifyLinkMeta,
              JSON.stringify({
                uid: user.uid,
                tokenId,
                expiresAtMs,
                challengeToken: apiData.challengeToken,
              })
            );
          } catch {
            // ignore storage quota errors
          }
          const cooldownSeconds = apiData.cooldownSeconds || 60;
          setEmailVerificationCooldownUntilMs(Date.now() + cooldownSeconds * 1000);
          return {
            ok: true,
            emailSent: true,
            cooldownSeconds,
          };
        }

        if (apiResp.status === 429 && apiData.retryAfterSec) {
          setEmailVerificationCooldownUntilMs(Date.now() + apiData.retryAfterSec * 1000);
          return {
            ok: false,
            retryAfterSec: apiData.retryAfterSec,
            error: apiData.error || `Please wait ${apiData.retryAfterSec}s before resending.`,
          };
        }

        if (apiData.code !== 'EMAIL_TRANSPORT_NOT_CONFIGURED') {
          return {
            ok: false,
            emailSent: false,
            error: apiData.error || 'Could not send verification email right now.',
          };
        }
      } catch {
        // Network error talking to API; allow fallback below if offline/static
      }

      try {
        localStorage.setItem(
          STORAGE_KEYS.verifyLinkMeta,
          JSON.stringify({ uid: user.uid, tokenId, expiresAtMs })
        );
      } catch {
        // ignore storage quota errors
      }

      const actionUrl =
        typeof window !== 'undefined' && window.location.origin
          ? `${window.location.origin}/?tid=${encodeURIComponent(tokenId)}&actionType=verifyEmail&exp=${expiresAtMs}`
          : undefined;
      try {
        await sendEmailVerification(
          user,
          actionUrl ? { url: actionUrl, handleCodeInApp: false } : undefined
        );
      } catch (innerErr) {
        const innerMsg =
          innerErr instanceof Error
            ? innerErr.message.toLowerCase()
            : String(innerErr || '').toLowerCase();
        if (
          actionUrl &&
          (innerMsg.includes('unauthorized-continue-uri') ||
            innerMsg.includes('invalid-continue-uri'))
        ) {
          await sendEmailVerification(user);
        } else {
          throw innerErr;
        }
      }
      const cooldownSeconds = 60;
      setEmailVerificationCooldownUntilMs(Date.now() + cooldownSeconds * 1000);
      return {
        ok: true,
        emailSent: true,
        cooldownSeconds,
      };
    } catch (err) {
      return {
        ok: false,
        emailSent: false,
        error: formatLiveSyncError(err, 'Could not send verification email right now.'),
      };
    }
  };

  const refreshFirebaseEmailVerification = async (options?: {
    silent?: boolean;
  }): Promise<AuthActionResult> => {
    const targetUser = auth.currentUser || firebaseUser;
    if (!targetUser || targetUser.isAnonymous || !targetUser.email) {
      return { ok: false, error: 'Session expired. Please sign in again.' };
    }

    try {
      await targetUser.reload();
    } catch (err) {
      if (options?.silent) {
        return { ok: false };
      }
      return {
        ok: false,
        error: formatLiveSyncError(err, 'Could not check verification status right now.'),
      };
    }

    const updatedUser = auth.currentUser || targetUser;
    if (!updatedUser.emailVerified) {
      if (options?.silent) {
        return { ok: false };
      }
      return {
        ok: false,
        error:
          'Your email is not verified yet. Please click the verification link in your inbox (or Spam folder), then click "I\'ve Verified My Email".',
      };
    }

    await updatedUser.getIdToken(true).catch(() => {});
    if (activeVerifyTokenIdRef.current) {
      void consumeAuthActionToken(activeVerifyTokenIdRef.current);
      activeVerifyTokenIdRef.current = null;
    }
    const storedMeta = readStorage<{ uid?: string; tokenId?: string } | null>(
      STORAGE_KEYS.verifyLinkMeta,
      null
    );
    if (storedMeta?.uid === updatedUser.uid && storedMeta?.tokenId) {
      void consumeAuthActionToken(storedMeta.tokenId);
    }
    try {
      localStorage.removeItem(STORAGE_KEYS.verifyLinkMeta);
    } catch {
      // ignore
    }
    setEmailVerificationExpiresAtMs(0);

    setFirebaseUser(updatedUser);
    setAuthRefreshTick((v) => v + 1);
    setLinkedProviderIds(updatedUser.providerData.map((p) => p.providerId));
    setPendingEmailVerification(null);

    try {
      const userRef = doc(db, 'users', updatedUser.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const pdata = snap.data() as Record<string, unknown>;
        const sClass = String(pdata.studentClass || '');
        setCloudUserProfile({
          uid: updatedUser.uid,
          firstName: String(pdata.firstName || ''),
          lastName: String(pdata.lastName || ''),
          fullName: String(pdata.fullName || updatedUser.displayName || ''),
          username: typeof pdata.username === 'string' ? pdata.username : undefined,
          email: String(pdata.email || updatedUser.email || ''),
          phone: typeof pdata.phone === 'string' ? pdata.phone : undefined,
          studentClass:
            sClass === '5' || sClass === '6' || sClass === '7' || sClass === '8'
              ? (sClass as StudentClassLevel)
              : undefined,
          authProvider: pdata.authProvider === 'google' ? 'google' : 'password',
          emailOtpVerified: true,
        });
      }
    } catch {
      // Non-blocking profile reload
    }

    await syncServerAdminSession(updatedUser);
    setIsAuthModalOpen(false);
    showToast('Email verified! Welcome to Arefin Mart');
    return { ok: true };
  };

  const resendFirebaseVerificationEmail = async (): Promise<AuthActionResult> => {
    const targetUser = auth.currentUser || firebaseUser;
    if (!targetUser || targetUser.isAnonymous || !targetUser.email) {
      return { ok: false, error: 'Please sign in first to receive a verification email.' };
    }

    await targetUser.reload().catch(() => {});
    const updatedUser = auth.currentUser || targetUser;
    if (updatedUser.emailVerified) {
      return refreshFirebaseEmailVerification();
    }

    if (Date.now() < emailVerificationCooldownUntilMs) {
      const waitSec = Math.max(
        1,
        Math.ceil((emailVerificationCooldownUntilMs - Date.now()) / 1000)
      );
      return {
        ok: false,
        retryAfterSec: waitSec,
        error: `Please wait ${waitSec}s before requesting another verification email.`,
      };
    }

    const res = await sendFirebaseVerificationForUser(updatedUser);
    if (res.ok) {
      showToast(`Verification email sent to ${updatedUser.email}`);
    }
    return res;
  };

  const sendPasswordReset = async (identifierOrEmail: string): Promise<AuthActionResult> => {
    const cleanInput = identifierOrEmail.trim();
    if (!cleanInput) {
      return { ok: false, error: 'Please enter your email address or username.' };
    }

    if (Date.now() < passwordResetCooldownUntilMs) {
      const waitSec = Math.max(1, Math.ceil((passwordResetCooldownUntilMs - Date.now()) / 1000));
      return {
        ok: false,
        retryAfterSec: waitSec,
        error: `Please wait ${waitSec}s before requesting another reset email.`,
      };
    }

    let targetEmail = '';
    if (cleanInput.includes('@')) {
      targetEmail = cleanInput.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
    } else {
      const usernameLower = cleanInput.replace(/^@+/, '').toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(usernameLower)) {
        return {
          ok: false,
          error: 'Please enter a valid email address or username (3–24 characters).',
        };
      }
      try {
        const unameSnap = await getDoc(doc(db, 'usernames', usernameLower));
        if (!unameSnap.exists()) {
          return {
            ok: false,
            error: `No account found for username "@${usernameLower}". Try entering your email address instead.`,
          };
        }
        targetEmail = String(unameSnap.data()?.email || '')
          .trim()
          .toLowerCase();
        if (!targetEmail) {
          return { ok: false, error: 'Could not find the email linked to that username.' };
        }
      } catch (err) {
        return {
          ok: false,
          error: formatLiveSyncError(err, 'Could not look up that username right now.'),
        };
      }
    }

    try {
      if (activeResetTokenIdRef.current) {
        void consumeAuthActionToken(activeResetTokenIdRef.current);
      }
      const { tokenId, expiresAtMs } = await createAuthActionToken('resetPassword');
      activeResetTokenIdRef.current = tokenId;
      setPasswordResetExpiresAtMs(expiresAtMs);

      try {
        const apiResp = await fetch('/api/auth/send-password-reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: targetEmail,
            actionTokenId: tokenId,
            actionExpMs: expiresAtMs,
          }),
        });
        const apiData = (await apiResp.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          cooldownSeconds?: number;
          retryAfterSec?: number;
          error?: string;
        };

        if (apiResp.ok && apiData.ok) {
          const cooldownSeconds = apiData.cooldownSeconds || 60;
          setPasswordResetCooldownUntilMs(Date.now() + cooldownSeconds * 1000);
          showToast(`Password reset email sent to ${targetEmail} (expires in 5 minutes)`);
          return {
            ok: true,
            emailSent: true,
            cooldownSeconds,
          };
        }

        if (apiResp.status === 429 && apiData.retryAfterSec) {
          setPasswordResetCooldownUntilMs(Date.now() + apiData.retryAfterSec * 1000);
          return {
            ok: false,
            retryAfterSec: apiData.retryAfterSec,
            error: apiData.error || `Please wait ${apiData.retryAfterSec}s before trying again.`,
          };
        }

        if (apiData.code !== 'EMAIL_TRANSPORT_NOT_CONFIGURED') {
          return {
            ok: false,
            emailSent: false,
            error: apiData.error || 'Could not send password reset email right now.',
          };
        }
      } catch {
        // Fallback below only if backend route is unreachable or SMTP isn't configured
      }

      const actionUrl =
        typeof window !== 'undefined' && window.location.origin
          ? `${window.location.origin}/?tid=${encodeURIComponent(tokenId)}&actionType=resetPassword&exp=${expiresAtMs}`
          : undefined;
      try {
        await sendPasswordResetEmail(
          auth,
          targetEmail,
          actionUrl ? { url: actionUrl, handleCodeInApp: false } : undefined
        );
      } catch (innerErr) {
        const innerMsg =
          innerErr instanceof Error
            ? innerErr.message.toLowerCase()
            : String(innerErr || '').toLowerCase();
        if (
          actionUrl &&
          (innerMsg.includes('unauthorized-continue-uri') ||
            innerMsg.includes('invalid-continue-uri'))
        ) {
          await sendPasswordResetEmail(auth, targetEmail);
        } else {
          throw innerErr;
        }
      }
      const cooldownSeconds = 60;
      setPasswordResetCooldownUntilMs(Date.now() + cooldownSeconds * 1000);
      showToast(`Password reset email sent to ${targetEmail} (expires in 5 minutes)`);
      return {
        ok: true,
        emailSent: true,
        cooldownSeconds,
      };
    } catch (err) {
      return {
        ok: false,
        emailSent: false,
        error: formatLiveSyncError(err, 'Could not send password reset email right now.'),
      };
    }
  };

  const dismissAuthAction = () => {
    clearAuthActionParamsFromUrl();
    setActiveAuthAction(null);
  };

  const clearAuthModalRequestedMode = () => {
    setAuthModalRequestedMode(null);
  };

  const openForgotPasswordFlow = () => {
    clearAuthActionParamsFromUrl();
    setActiveAuthAction(null);
    setAuthModalRequestedMode('forgot-password');
    setIsAuthModalOpen(true);
  };

  useEffect(() => {
    if (!isUnverifiedBlocked) return;
    const checkOnReturn = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      void refreshFirebaseEmailVerification({ silent: true });
    };
    window.addEventListener('focus', checkOnReturn);
    document.addEventListener('visibilitychange', checkOnReturn);
    return () => {
      window.removeEventListener('focus', checkOnReturn);
      document.removeEventListener('visibilitychange', checkOnReturn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUnverifiedBlocked, firebaseUser?.uid]);

  const sendEmailVerificationCode = async (): Promise<AuthActionResult> => {
    return resendFirebaseVerificationEmail();
  };

  const verifyEmailCode = async (rawCode: string): Promise<AuthActionResult> => {
    const digits = rawCode.replace(/\D/g, '');
    if (digits.length !== 6) {
      return {
        ok: false,
        error: 'Please enter the exact 6-digit verification code sent to your email.',
      };
    }

    const targetUser = auth.currentUser || firebaseUser;
    if (!targetUser || targetUser.isAnonymous || !targetUser.email) {
      return { ok: false, error: 'Session expired. Please sign in again.' };
    }

    const storedMeta = readStorage<{
      uid?: string;
      tokenId?: string;
      expiresAtMs?: number;
      challengeToken?: string;
    } | null>(STORAGE_KEYS.verifyLinkMeta, null);
    const challengeToken =
      emailOtpChallengeTokenRef.current ||
      (storedMeta?.uid === targetUser.uid ? storedMeta.challengeToken : '') ||
      '';

    try {
      const idToken = await targetUser.getIdToken(true);
      const resp = await fetch('/api/auth/verify-email-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          code: digits,
          challengeToken,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        nextChallengeToken?: string;
        error?: string;
      };

      if (data.nextChallengeToken) {
        emailOtpChallengeTokenRef.current = data.nextChallengeToken;
        try {
          localStorage.setItem(
            STORAGE_KEYS.verifyLinkMeta,
            JSON.stringify({
              ...(storedMeta || {}),
              uid: targetUser.uid,
              challengeToken: data.nextChallengeToken,
            })
          );
        } catch {
          // ignore storage quota errors
        }
      }

      if (!resp.ok || !data.ok) {
        return {
          ok: false,
          error: data.error || 'Could not verify that 6-digit code. Please try again.',
        };
      }

      emailOtpChallengeTokenRef.current = null;
      if (storedMeta?.uid === targetUser.uid && storedMeta?.tokenId) {
        void consumeAuthActionToken(storedMeta.tokenId);
      }
      await targetUser.reload().catch(() => {});
      await targetUser.getIdToken(true).catch(() => {});
      return refreshFirebaseEmailVerification();
    } catch {
      return {
        ok: false,
        error: 'Could not reach the verification server right now. Please try again.',
      };
    }
  };

  const registerCustomerWithEmail = async (
    input: RegisterCustomerInput
  ): Promise<AuthActionResult> => {
    const firstName = input.firstName.trim().slice(0, 60);
    const lastName = input.lastName.trim().slice(0, 60);
    const rawUsername = input.username.trim().replace(/^@+/, '');
    const usernameLower = rawUsername.toLowerCase();
    const email = input.email.trim().toLowerCase();
    const phoneDigits = input.phone.replace(/\D/g, '');
    const cleanPhone =
      phoneDigits.startsWith('880') && phoneDigits.length === 13
        ? `0${phoneDigits.slice(3)}`
        : input.phone.replace(/[\s-]/g, '').trim();
    const studentClass = input.studentClass;
    const password = input.password;
    const cleanAdminCode = (input.adminCode || '').trim();

    if (firstName.length < 1) {
      return { ok: false, error: 'Please enter your first name.' };
    }
    if (lastName.length < 1) {
      return { ok: false, error: 'Please enter your last name.' };
    }
    if (!/^[a-z0-9_]{3,24}$/.test(usernameLower)) {
      return {
        ok: false,
        error: 'Username must be 3–24 characters using only letters, numbers, or underscores (_).',
      };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    if (phoneDigits.length < 8 || phoneDigits.length > 15) {
      return { ok: false, error: 'Please enter a valid phone number (8–15 digits).' };
    }
    if (!['5', '6', '7', '8'].includes(studentClass)) {
      return { ok: false, error: 'Please select your Class (5, 6, 7, or 8).' };
    }
    if (password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters long.' };
    }
    if (cleanAdminCode.length > 0 && !/^\d{6}$/.test(cleanAdminCode)) {
      return {
        ok: false,
        code: 'INVALID_ADMIN_CODE',
        error: 'Admin access code must be 6 digits (or leave it empty for a customer account).',
      };
    }

    // 1. Check whether username already exists BEFORE creating Auth account
    try {
      const existingUsernameSnap = await getDoc(doc(db, 'usernames', usernameLower));
      if (existingUsernameSnap.exists()) {
        const existingEmail = String(existingUsernameSnap.data()?.email || '')
          .trim()
          .toLowerCase();
        if (existingEmail && existingEmail === email) {
          return {
            ok: false,
            conflictType: 'both',
            error: `Account already exists: both username "@${usernameLower}" and email "${email}" are already registered. Please sign in instead.`,
          };
        }
        return {
          ok: false,
          conflictType: 'username',
          error: `Account already exists: username "@${usernameLower}" is already taken. Please sign in or pick a different username.`,
        };
      }
    } catch {
      // Proceed to Firebase Auth & batch check if offline cache read fails
    }

    // 2. If optional 6-digit admin access code was provided, verify it server-side BEFORE creating account
    if (cleanAdminCode.length > 0) {
      try {
        const checkResp = await fetch('/api/auth/check-admin-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: cleanAdminCode }),
        });
        const checkData = (await checkResp.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          error?: string;
        };
        if (!checkResp.ok || !checkData.ok) {
          return {
            ok: false,
            code: checkData.code || 'INVALID_ADMIN_CODE',
            error:
              checkData.error ||
              'Invalid 6-digit admin access code. Clear the Admin Code field to create a customer account.',
          };
        }
      } catch {
        return {
          ok: false,
          error: 'Could not verify the admin access code right now. Please try again.',
        };
      }
    }

    let createdUser: User | null = null;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      createdUser = cred.user;
      const fullName = `${firstName} ${lastName}`.trim().slice(0, 120);
      await updateProfile(cred.user, { displayName: fullName });

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid,
        firstName,
        lastName,
        fullName,
        username: usernameLower,
        email,
        phone: cleanPhone,
        studentClass,
        authProvider: 'password',
        emailOtpVerified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'usernames', usernameLower), {
        username: usernameLower,
        email,
        uid: cred.user.uid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      if (cleanAdminCode.length > 0) {
        const idToken = await cred.user.getIdToken();
        const claimResp = await fetch('/api/auth/claim-admin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ code: cleanAdminCode }),
        });
        const claimData = (await claimResp.json().catch(() => ({}))) as {
          ok?: boolean;
          isAdmin?: boolean;
          error?: string;
        };
        if (claimResp.ok && claimData.ok && claimData.isAdmin) {
          setIsServerAdmin(true);
          setIsLocalAdmin(true);
        } else {
          setIsServerAdmin(false);
          setIsLocalAdmin(false);
        }
      } else {
        setIsServerAdmin(false);
        setIsLocalAdmin(false);
      }

      setCloudUserProfile({
        uid: cred.user.uid,
        firstName,
        lastName,
        fullName,
        username: usernameLower,
        email,
        phone: cleanPhone,
        studentClass,
        authProvider: 'password',
        emailOtpVerified: false,
      });
      setSavedPhonesByUid((prev) => ({
        ...prev,
        [cred.user.uid]: cleanPhone,
      }));

      const verifyRes = await sendFirebaseVerificationForUser(cred.user);
      setPendingEmailVerification(null);
      setIsAuthModalOpen(false);
      setAuthRefreshTick((v) => v + 1);
      if (verifyRes.ok) {
        showToast(`Verification email sent to ${email}. Please check your inbox.`);
      } else {
        showToast(`Account created! Please verify ${email} to continue.`);
      }
      return {
        ok: true,
        requiresEmailCode: true,
        emailSent: Boolean(verifyRes.ok),
        cooldownSeconds: verifyRes.cooldownSeconds,
        error: verifyRes.ok ? undefined : verifyRes.error,
      };
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      const lower = rawMsg.toLowerCase();

      if (lower.includes('email-already-in-use')) {
        return {
          ok: false,
          conflictType: 'email',
          error: `Account already exists: "${email}" is already registered. Please sign in instead or continue with Google.`,
        };
      }

      if (createdUser) {
        await createdUser.delete().catch(() => {});
      }

      if (lower.includes('operation-not-allowed')) {
        return {
          ok: false,
          conflictType: 'operation-not-allowed',
          error: formatLiveSyncError(err),
        };
      }

      if (lower.includes('already-exists') || lower.includes('permission')) {
        return {
          ok: false,
          conflictType: 'username',
          error: `Account already exists with username "@${usernameLower}" or this email. Please sign in instead.`,
        };
      }

      return {
        ok: false,
        error: formatLiveSyncError(err, 'Could not create your account right now.'),
      };
    }
  };

  const loginCustomerWithCredentials = async (
    identifier: string,
    password: string
  ): Promise<AuthActionResult> => {
    const cleanId = identifier.trim();
    if (!cleanId) {
      return { ok: false, error: 'Please enter your email or username.' };
    }
    if (!password) {
      return { ok: false, error: 'Please enter your password.' };
    }

    let resolvedEmail = '';
    if (cleanId.includes('@')) {
      resolvedEmail = cleanId.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
    } else {
      const usernameLower = cleanId.replace(/^@+/, '').toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(usernameLower)) {
        return {
          ok: false,
          error: 'Please enter a valid email address or username (3–24 letters, numbers, or _).',
        };
      }
      try {
        const unameSnap = await getDoc(doc(db, 'usernames', usernameLower));
        if (!unameSnap.exists()) {
          return {
            ok: false,
            error: `No account found for username "@${usernameLower}". Please double-check or create an account.`,
          };
        }
        resolvedEmail = String(unameSnap.data()?.email || '')
          .trim()
          .toLowerCase();
        if (!resolvedEmail) {
          return { ok: false, error: 'Could not find the email linked to that username.' };
        }
      } catch (err) {
        return {
          ok: false,
          error: formatLiveSyncError(err, 'Unable to look up username right now.'),
        };
      }
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, resolvedEmail, password);
      const activeUser = cred.user;
      await activeUser.reload().catch(() => {});
      if (activeUser.emailVerified) {
        await activeUser.getIdToken(true).catch(() => {});
      }

      try {
        const userRef = doc(db, 'users', activeUser.uid);
        const profileSnap = await getDoc(userRef);
        if (profileSnap.exists()) {
          const pdata = profileSnap.data() as Record<string, unknown>;
          const sClass = String(pdata.studentClass || '');
          setCloudUserProfile({
            uid: activeUser.uid,
            firstName: String(pdata.firstName || ''),
            lastName: String(pdata.lastName || ''),
            fullName: String(pdata.fullName || activeUser.displayName || ''),
            username: typeof pdata.username === 'string' ? pdata.username : undefined,
            email: String(pdata.email || activeUser.email || ''),
            phone: typeof pdata.phone === 'string' ? pdata.phone : undefined,
            studentClass:
              sClass === '5' || sClass === '6' || sClass === '7' || sClass === '8'
                ? (sClass as StudentClassLevel)
                : undefined,
            authProvider: pdata.authProvider === 'google' ? 'google' : 'password',
            emailOtpVerified: Boolean(activeUser.emailVerified),
          });
        }
      } catch {
        // Non-blocking profile fetch
      }

      setAuthRefreshTick((v) => v + 1);

      if (!activeUser.emailVerified) {
        setIsLocalAdmin(false);
        setIsServerAdmin(false);
        setIsAuthModalOpen(false);
        const canAutoSend = Date.now() >= emailVerificationCooldownUntilMs;
        const sendRes = canAutoSend
          ? await sendFirebaseVerificationForUser(activeUser)
          : { ok: false, emailSent: false };
        showToast(
          sendRes.ok
            ? `Verification email sent to ${activeUser.email}. Please verify to continue.`
            : `Please verify ${activeUser.email} to access the website.`
        );
        return {
          ok: true,
          requiresEmailCode: true,
          emailSent: Boolean(sendRes.ok),
        };
      }

      setIsLocalAdmin(false);
      void syncServerAdminSession(activeUser);
      setIsAuthModalOpen(false);
      showToast(`Signed in as ${activeUser.displayName || activeUser.email}`);
      return { ok: true };
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      return {
        ok: false,
        conflictType: rawMsg.toLowerCase().includes('operation-not-allowed')
          ? 'operation-not-allowed'
          : undefined,
        error: formatLiveSyncError(err, 'Invalid email/username or password.'),
      };
    }
  };

  const loginCustomerWithGoogle = async (
    phone?: string,
    options?: { isSignUp?: boolean; adminCode?: string }
  ): Promise<AuthActionResult> => {
    const isSignUp = Boolean(options?.isSignUp);
    const cleanAdminCode = isSignUp ? (options?.adminCode || '').trim() : '';

    if (cleanAdminCode.length > 0) {
      if (!/^\d{6}$/.test(cleanAdminCode)) {
        return {
          ok: false,
          code: 'INVALID_ADMIN_CODE',
          error: 'Admin access code must be 6 digits (or uncheck You Are Admin?).',
        };
      }
      try {
        const checkResp = await fetch('/api/auth/check-admin-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: cleanAdminCode }),
        });
        const checkData = (await checkResp.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          error?: string;
        };
        if (!checkResp.ok || !checkData.ok) {
          return {
            ok: false,
            code: checkData.code || 'INVALID_ADMIN_CODE',
            error:
              checkData.error ||
              'Invalid 6-digit admin access code. Uncheck You Are Admin? to sign up as a customer.',
          };
        }
      } catch {
        return {
          ok: false,
          error: 'Could not verify the admin access code right now. Please try again.',
        };
      }
    }

    googleAuthInProgressRef.current = true;
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const cleanPhone = phone && phone.trim().length >= 8 ? phone.trim().slice(0, 20) : '';
      if (user && cleanPhone) {
        setSavedPhonesByUid((prev) => ({
          ...prev,
          [user.uid]: cleanPhone,
        }));
      }

      let profileVerified = Boolean(user.emailVerified);
      if (user && user.email) {
        try {
          const userRef = doc(db, 'users', user.uid);
          const existingSnap = await getDoc(userRef);
          if (!existingSnap.exists()) {
            const nameParts = (user.displayName || user.email.split('@')[0] || 'Customer')
              .trim()
              .split(/\s+/);
            const firstName = (nameParts[0] || 'Customer').slice(0, 60);
            const lastName = (nameParts.slice(1).join(' ') || 'Member').slice(0, 60);
            const fullName = `${firstName} ${lastName}`.trim().slice(0, 120);
            profileVerified = Boolean(user.emailVerified);

            const batch = writeBatch(db);
            batch.set(userRef, {
              uid: user.uid,
              firstName,
              lastName,
              fullName,
              email: user.email.toLowerCase(),
              ...(cleanPhone ? { phone: cleanPhone } : {}),
              authProvider: 'google',
              emailOtpVerified: Boolean(user.emailVerified),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await batch.commit();

            setCloudUserProfile({
              uid: user.uid,
              firstName,
              lastName,
              fullName,
              email: user.email.toLowerCase(),
              phone: cleanPhone || undefined,
              authProvider: 'google',
              emailOtpVerified: Boolean(user.emailVerified),
            });
          } else {
            const pdata = existingSnap.data() as Record<string, unknown>;
            profileVerified = Boolean(user.emailVerified);
            if (cleanPhone && cleanPhone !== pdata.phone) {
              await updateDoc(userRef, {
                phone: cleanPhone,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
            const sClass = String(pdata.studentClass || '');
            setCloudUserProfile({
              uid: user.uid,
              firstName: String(pdata.firstName || ''),
              lastName: String(pdata.lastName || ''),
              fullName: String(pdata.fullName || user.displayName || ''),
              username: typeof pdata.username === 'string' ? pdata.username : undefined,
              email: String(pdata.email || user.email || ''),
              phone: cleanPhone || (typeof pdata.phone === 'string' ? pdata.phone : undefined),
              studentClass:
                sClass === '5' || sClass === '6' || sClass === '7' || sClass === '8'
                  ? (sClass as StudentClassLevel)
                  : undefined,
              authProvider: pdata.authProvider === 'google' ? 'google' : 'password',
              emailOtpVerified: profileVerified,
            });
          }
        } catch {
          // Non-blocking profile fetch/create
        }
      }

      if (cleanAdminCode.length > 0 && user) {
        try {
          const idToken = await user.getIdToken();
          const claimResp = await fetch('/api/auth/claim-admin', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ code: cleanAdminCode }),
          });
          const claimData = (await claimResp.json().catch(() => ({}))) as {
            ok?: boolean;
            isAdmin?: boolean;
          };
          if (claimResp.ok && claimData.ok && claimData.isAdmin) {
            setIsServerAdmin(true);
            setIsLocalAdmin(true);
          } else {
            setIsLocalAdmin(false);
          }
        } catch {
          setIsLocalAdmin(false);
        }
      } else if (user) {
        if (!isAuthorizedAdminEmail(user.email)) {
          setIsLocalAdmin(false);
        }
        await syncServerAdminSession(user);
      }

      const askAdminAfterGoogleSignUp = isSignUp && cleanAdminCode.length === 0;
      if (askAdminAfterGoogleSignUp && user.emailVerified) {
        setPendingGoogleAdminPrompt(true);
        setIsAuthModalOpen(true);
        return { ok: true };
      }

      if (!user.emailVerified) {
        const sendRes = await sendFirebaseVerificationForUser(user);
        setIsAuthModalOpen(false);
        return {
          ok: true,
          requiresEmailCode: true,
          emailSent: Boolean(sendRes.ok),
        };
      }

      setIsAuthModalOpen(false);
      showToast(`Signed in as ${user.displayName || user.email}`);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatLiveSyncError(err, 'Google sign-in failed.') };
    } finally {
      googleAuthInProgressRef.current = false;
    }
  };

  const completeGoogleAdminPrompt = (choice: 'customer' | 'admin') => {
    setPendingGoogleAdminPrompt(false);
    setIsAuthModalOpen(false);
    if (choice === 'admin') {
      showToast('Admin account activated!');
    } else {
      showToast('Customer account ready!');
    }
  };

  const deleteUnverifiedUserAccount = async (
    targetUser: User | null,
    usernameHint?: string
  ): Promise<boolean> => {
    if (!targetUser || targetUser.isAnonymous) return false;

    let resolvedUsername = (usernameHint || cloudUserProfile?.username || '')
      .trim()
      .toLowerCase();
    if (!resolvedUsername) {
      try {
        const profileSnap = await getDoc(doc(db, 'users', targetUser.uid));
        if (profileSnap.exists()) {
          const rawUser = profileSnap.data()?.username;
          if (typeof rawUser === 'string') {
            resolvedUsername = rawUser.trim().toLowerCase();
          }
        }
      } catch {
        // Best-effort lookup before deleting profile
      }
    }

    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', targetUser.uid));
      if (/^[a-z0-9_]{3,24}$/.test(resolvedUsername)) {
        batch.delete(doc(db, 'usernames', resolvedUsername));
      }
      await batch.commit();
    } catch {
      await deleteDoc(doc(db, 'users', targetUser.uid)).catch(() => {});
      if (/^[a-z0-9_]{3,24}$/.test(resolvedUsername)) {
        await deleteDoc(doc(db, 'usernames', resolvedUsername)).catch(() => {});
      }
    }

    let deletedAuthUser = false;
    try {
      await targetUser.delete();
      deletedAuthUser = true;
    } catch {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut fallback error
      }
    }

    if (activeVerifyTokenIdRef.current) {
      void consumeAuthActionToken(activeVerifyTokenIdRef.current);
      activeVerifyTokenIdRef.current = null;
    }
    try {
      localStorage.removeItem(STORAGE_KEYS.verifyLinkMeta);
    } catch {
      // ignore
    }
    setEmailVerificationExpiresAtMs(0);
    setCloudUserProfile(null);
    setPendingEmailVerification(null);
    setPendingGoogleAdminPrompt(false);
    setLinkedProviderIds([]);
    setEmailOtpCooldownUntilMs(0);
    setIsServerAdmin(false);
    setIsLocalAdmin(false);
    setAuthRefreshTick((v) => v + 1);
    return deletedAuthUser;
  };

  const cancelEmailVerification = async () => {
    const targetUser = auth.currentUser || firebaseUser;
    if (targetUser && !targetUser.emailVerified) {
      await deleteUnverifiedUserAccount(targetUser);
      setIsAuthModalOpen(false);
      showToast('Unverified account removed');
      return;
    }

    setPendingEmailVerification(null);
    setPendingGoogleAdminPrompt(false);
    setEmailOtpCooldownUntilMs(0);
    setIsServerAdmin(false);
    setIsLocalAdmin(false);
    try {
      await signOut(auth);
    } catch {
      // Ignore signOut error cleanly
    }
    setIsAuthModalOpen(false);
    showToast('Signed out');
  };

  const loginDemoUser = async (_name: string, _email: string, phone: string) => {
    return loginCustomerWithGoogle(phone);
  };

  const updateCustomerProfile: StoreContextValue['updateCustomerProfile'] = async (input) => {
    const targetUser = auth.currentUser || firebaseUser;
    if (!targetUser || targetUser.isAnonymous || !targetUser.email) {
      return { ok: false, error: 'Please sign in first to edit your profile.' };
    }

    const firstName = input.firstName.trim().slice(0, 60);
    const lastName = input.lastName.trim().slice(0, 60);
    const studentClass = input.studentClass;

    if (firstName.length < 1) {
      return { ok: false, error: 'Please enter your first name.' };
    }
    if (lastName.length < 1) {
      return { ok: false, error: 'Please enter your last name.' };
    }
    if (!['5', '6', '7', '8'].includes(studentClass)) {
      return { ok: false, error: 'Please select Class 5, 6, 7, or 8.' };
    }

    const fullName = `${firstName} ${lastName}`.trim().slice(0, 120);

    try {
      await updateProfile(targetUser, { displayName: fullName }).catch(() => {});

      const userRef = doc(db, 'users', targetUser.uid);
      const existingSnap = await getDoc(userRef);

      if (existingSnap.exists()) {
        await updateDoc(userRef, {
          firstName,
          lastName,
          fullName,
          studentClass,
          updatedAt: serverTimestamp(),
        });
      } else {
        const authProvider: 'password' | 'google' = targetUser.providerData.some(
          (p) => p.providerId === 'google.com'
        )
          ? 'google'
          : 'password';
        await setDoc(userRef, {
          uid: targetUser.uid,
          firstName,
          lastName,
          fullName,
          email: targetUser.email.toLowerCase(),
          authProvider,
          studentClass,
          emailOtpVerified: Boolean(targetUser.emailVerified),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setCloudUserProfile((prev) => {
        const fallbackAuthProvider: 'password' | 'google' = targetUser.providerData.some(
          (p) => p.providerId === 'google.com'
        )
          ? 'google'
          : 'password';
        return {
          uid: targetUser.uid,
          firstName,
          lastName,
          fullName,
          username: prev?.username,
          email: prev?.email || targetUser.email || '',
          phone: prev?.phone,
          studentClass,
          authProvider: prev?.authProvider || fallbackAuthProvider,
          emailOtpVerified: prev?.emailOtpVerified ?? Boolean(targetUser.emailVerified),
        };
      });

      showToast('Profile updated');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: formatLiveSyncError(err, 'Could not update your profile right now.'),
      };
    }
  };

  const addPasswordToGoogleAccount = async (password: string): Promise<AuthActionResult> => {
    const targetUser = auth.currentUser || firebaseUser;
    if (!targetUser || targetUser.isAnonymous || !targetUser.email) {
      return { ok: false, error: 'Please sign in first to add a password.' };
    }
    if (
      linkedProviderIds.includes('password') ||
      targetUser.providerData.some((p) => p.providerId === 'password')
    ) {
      return { ok: false, error: 'A password is already linked to this account.' };
    }
    if (password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters long.' };
    }
    if (password.length > 128) {
      return { ok: false, error: 'Password must be 128 characters or fewer.' };
    }

    const credential = EmailAuthProvider.credential(targetUser.email, password);
    try {
      await linkWithCredential(targetUser, credential);
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
      if (msg.includes('requires-recent-login')) {
        try {
          await reauthenticateWithPopup(targetUser, googleProvider);
          await linkWithCredential(targetUser, credential);
        } catch (reauthErr) {
          return {
            ok: false,
            error: formatLiveSyncError(
              reauthErr,
              'Please confirm with Google Sign-In again to add your password.'
            ),
          };
        }
      } else if (msg.includes('provider-already-linked')) {
        setLinkedProviderIds((prev) => Array.from(new Set([...prev, 'password'])));
        return { ok: false, error: 'A password is already linked to this account.' };
      } else {
        return {
          ok: false,
          error: formatLiveSyncError(err, 'Could not add a password right now. Please try again.'),
        };
      }
    }

    await targetUser.reload().catch(() => {});
    const updatedProviders = Array.from(
      new Set([...targetUser.providerData.map((p) => p.providerId), 'password'])
    );
    setLinkedProviderIds(updatedProviders);
    showToast('Password added! You can now also sign in with email & password.');
    return { ok: true };
  };

  const logoutDemoUser = async () => {
    try {
      const currentUser = auth.currentUser || firebaseUser;
      if (currentUser) {
        try {
          const idToken = await currentUser.getIdToken();
          await fetch('/api/auth/admin-session', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${idToken}` },
          });
        } catch {
          // Ignore server session cleanup errors
        }
      }
      await signOut(auth);
      setFirebaseUser(null);
      setCloudUserProfile(null);
      setPendingEmailVerification(null);
      setPendingGoogleAdminPrompt(false);
      setLinkedProviderIds([]);
      setEmailOtpCooldownUntilMs(0);
      setEmailVerificationExpiresAtMs(0);
      activeVerifyTokenIdRef.current = null;
      setIsServerAdmin(false);
      setIsLocalAdmin(false);
      setAuthRefreshTick((v) => v + 1);
      showToast('Signed out');
    } catch (err) {
      showToast(formatLiveSyncError(err, 'Could not sign out right now.'));
    }
  };

  const loginAdmin = (_email: string, _password: string) => {
    setIsLocalAdmin(false);
    return {
      ok: false,
      error:
        'Use Google Admin Sign-In above, or sign into your customer account and unlock Admin Access with the 6-digit Admin Access Code.',
    };
  };

  const loginAdminWithGoogle = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      if (!user || !user.emailVerified) {
        await signOut(auth);
        return { ok: false, error: 'A verified Google account is required.' };
      }
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/auth/admin-session', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await resp.json().catch(() => ({}))) as { isAdmin?: boolean };
      const allowed = Boolean((resp.ok && data.isAdmin) || isAuthorizedAdminEmail(user.email));
      if (!allowed) {
        setIsLocalAdmin(false);
        setIsServerAdmin(false);
        setCloudAdminAllowed(false);
        return {
          ok: false,
          error:
            'This Google account does not have admin access yet. Sign in as a customer and enter the 6-digit Admin Access Code under Admin Access.',
        };
      }
      setIsServerAdmin(true);
      showToast('Admin signed in');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatLiveSyncError(err) };
    }
  };

  const logoutAdmin = async () => {
    const currentUser = auth.currentUser || firebaseUser;
    if (currentUser) {
      try {
        const idToken = await currentUser.getIdToken();
        await fetch('/api/auth/admin-session', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${idToken}` },
        });
      } catch {
        // Ignore server session cleanup errors
      }
    }
    setIsLocalAdmin(false);
    setIsServerAdmin(false);
    setCloudAdminAllowed(false);
    if (firebaseUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut errors cleanly
      }
    }
    showToast('Admin signed out');
  };

  const setupSignupAdminCode = async (code: string): Promise<AuthActionResult> => {
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      return { ok: false, error: 'Admin access code must be an exact 6-digit number.' };
    }
    const targetUser = auth.currentUser || firebaseUser;
    if (!targetUser || !isAdmin) {
      return {
        ok: false,
        error: 'Sign in as an Admin first to set or update the 6-digit Admin Access Code.',
      };
    }
    try {
      const idToken = await targetUser.getIdToken();
      const resp = await fetch('/api/auth/setup-admin-code', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ code: cleanCode }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        return { ok: false, error: data.error || 'Could not save admin access code.' };
      }
      await refreshAdminCodeStatus();
      showToast('6-digit Admin Access Code saved');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach server to save admin access code.' };
    }
  };

  const claimAdminAccessWithCode = async (code: string): Promise<AuthActionResult> => {
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      return { ok: false, error: 'Enter a valid 6-digit numeric Admin Access Code.' };
    }
    const targetUser = auth.currentUser || firebaseUser;
    if (!targetUser) {
      return { ok: false, error: 'Please sign in first to unlock admin access.' };
    }
    try {
      const idToken = await targetUser.getIdToken();
      const resp = await fetch('/api/auth/claim-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ code: cleanCode }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        isAdmin?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.isAdmin) {
        return { ok: false, error: data.error || 'Invalid 6-digit admin access code.' };
      }
      setIsServerAdmin(true);
      setIsLocalAdmin(true);
      showToast('Admin access unlocked');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach server to verify admin access code.' };
    }
  };

  const findOrder = async (
    orderId: string,
    phone: string
  ): Promise<TrackedOrder | undefined> => {
    if (!isCustomerSignedIn) return undefined;
    const cleanId = orderId.trim().replace(/^#+/, '').toUpperCase();
    const cleanPhone = phone.replace(/[\s-]/g, '').trim();

    const localMatch = orders.find((o) => {
      const idMatch = o.orderId.trim().replace(/^#+/, '').toUpperCase() === cleanId;
      if (!idMatch) return false;
      if (!cleanPhone) return true;
      return o.phone.replace(/[\s-]/g, '').endsWith(cleanPhone.slice(-8));
    });
    if (localMatch) return localMatch;

    const serial = parseSerialNumber(orderId);
    if (!serial) return undefined;

    try {
      const snap = await getDoc(doc(db, 'orders', `order-${serial}`));
      if (!snap.exists()) return undefined;
      const ord = normalizeTrackedOrderFromFirestore(
        snap.data() as Record<string, unknown>,
        snap.id
      );
      if (cleanPhone && !ord.phone.replace(/[\s-]/g, '').endsWith(cleanPhone.slice(-8))) {
        return undefined;
      }
      return ord;
    } catch {
      return undefined;
    }
  };

  return (
    <StoreContext.Provider
      value={{
        route,
        selectedCategory,
        selectedProductSlug,
        infoTopic,
        searchQuery,
        setSearchQuery,
        navigate,
        cart,
        cartCount,
        cartSubtotal,
        isCartDrawerOpen,
        setIsCartDrawerOpen,
        addToCart,
        updateCartQuantity,
        updateCartItemVariant,
        removeFromCart,
        clearCart,
        wishlist,
        toggleWishlist,
        isWishlisted,
        preferences,
        toggleTheme,
        updatePreferences,
        isSettingsOpen,
        setIsSettingsOpen,
        products,
        isCatalogLoading:
          cloudProducts === null &&
          (cachedCloudProducts === null || cachedCloudProducts.length === 0),
        isCloudSynced: isCloudCatalogActive,
        hasUnpublishedProductChanges,
        exportLiveProductsJson,
        syncWithLiveCatalog,
        addAdminProduct,
        updateAdminProduct,
        toggleProductOutOfStock,
        toggleProductColorStock,
        updateFeaturedProductsOrder,
        deleteAdminProduct,
        productRatings: cloudRatings,
        submitProductRating,
        deleteProductRating,
        orders,
        adminOrders,
        nextOrderId,
        createOrder,
        findOrder,
        updateOrderStage,
        deleteOrder,
        demoUser,
        isCustomerSignedIn,
        authLoading,
        isAuthModalOpen,
        setIsAuthModalOpen,
        loginDemoUser,
        registerCustomerWithEmail,
        loginCustomerWithCredentials,
        checkUsernameAvailability,
        loginCustomerWithGoogle,
        updateCustomerProfile,
        hasPasswordAuth,
        isGoogleAuthUser,
        addPasswordToGoogleAccount,
        logoutDemoUser,
        isEmailOtpVerified,
        emailOtpServiceConfigured,
        pendingEmailVerification,
        emailOtpCooldownUntilMs,
        isUnverifiedBlocked,
        unverifiedUserEmail,
        emailVerificationCooldownUntilMs,
        emailVerificationExpiresAtMs,
        passwordResetCooldownUntilMs,
        passwordResetExpiresAtMs,
        activeAuthAction,
        dismissAuthAction,
        authModalRequestedMode,
        clearAuthModalRequestedMode,
        openForgotPasswordFlow,
        resendFirebaseVerificationEmail,
        refreshFirebaseEmailVerification,
        sendPasswordReset,
        sendEmailVerificationCode,
        verifyEmailCode,
        cancelEmailVerification,
        isAdmin,
        isFirebaseAdmin,
        adminEmail: isFirebaseAdmin
          ? firebaseUser?.email || null
          : isAdmin
          ? demoUser?.email || firebaseUser?.email || null
          : null,
        adminCodeStatus,
        setupSignupAdminCode,
        claimAdminAccessWithCode,
        pendingGoogleAdminPrompt,
        completeGoogleAdminPrompt,
        isAdminModalOpen,
        setIsAdminModalOpen,
        isSearchOpen,
        setIsSearchOpen,
        chatWidgetConfig,
        updateChatWidgetConfig,
        loginAdmin,
        loginAdminWithGoogle,
        logoutAdmin,
        toast,
        showToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
