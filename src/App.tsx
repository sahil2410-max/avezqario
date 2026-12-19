import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl } from './lib/apiBase';
import { MessageCircle } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  adminFetch,
  auth,
  authFetch,
  db,
  handleFirestoreError,
  handleGoogleRedirectResult,
  OperationType,
  registerWithEmail,
  reloadCurrentUser,
  resendVerificationEmail,
  resetCustomerPassword,
  signInWithEmail,
  signInAdminWithCustomToken,
  signInWithGoogle,
  signInWithGoogleRedirect,
  signOutUser,
  testConnection,
} from './lib/firebase';
import { getFriendlyAuthError, type FriendlyAuthError } from './utils/customerAuth';
import { captureAttribution, sendSessionHeartbeat } from './lib/analytics';
import { SEED_CATEGORIES, SEED_PRODUCTS } from './data/seedCatalog';
import { DEFAULT_SITE_SETTINGS } from './data/defaultSettings';
import { BLOG_ARTICLES } from './data/editorialContent';
import type {
  Address,
  AnalyticsSession,
  AppView,
  CartItem,
  Category,
  CountryCode,
  CurrencyCode,
  DiscountCode,
  GlobalSellingConfig,
  InventoryLog,
  NavigationConfig,
  NavigationItem,
  NavigationTarget,
  OrderBreakdown,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  PdpFaqConfig,
  PdpFaqItem,
  PdpFaqStyleSettings,
  Product,
  ProductReview,
  ReviewContact,
  ShippingAddressInput,
  SiteSettings,
  SizeCode,
  SortOption,
  Subscriber,
  ToastMessage,
  UserProfile,
} from './types';
import {
  buildCartItemId,
  calculateCartTotals,
  getEffectivePrice,
  getSizeStock,
  isSizeInStock,
} from './utils/commerce';
import {
  calculateOrderBreakdown,
  convertInrAmount,
  COUNTRY_META,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  getMarketForCountry,
  mergeGlobalSellingConfig,
  normalizeCountryCode,
  resolveProductMarketPrice,
  sanitizeCountryPricingMap,
} from './utils/globalSelling';
import {
  DEFAULT_NAVIGATION_CONFIG,
  getVisibleNavigationItems,
  resolveNavigationUrlToRoute,
  validateAndNormalizeNavigationTree,
  viewToPath,
} from './utils/navigation';
import {
  DEFAULT_PDP_FAQ_CONFIG,
  normalizeProductCustomFaq,
  validateAndNormalizePdpFaqConfig,
} from './utils/pdpFaq';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { CatalogView } from './components/CatalogView';
import { ProductDetailView } from './components/ProductDetailView';
import { CartDrawer } from './components/CartDrawer';
import { CartPageView } from './components/CartPageView';
import { CheckoutView } from './components/CheckoutView';
import { AccountView } from './components/AccountView';
const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((mod) => ({
    default: mod.AdminDashboardView,
  })),
);
import { AdminAuthView } from './components/admin/AdminAuthView';
import {
  AboutView,
  BlogsView,
  ContactView,
  FaqView,
  StoreLocationView,
  PolicyView,
} from './components/EditorialPages';
import { SizeGuideContent } from './components/SizeGuideModal';
import { ErrorBoundary } from './components/ErrorBoundary';

const CART_STORAGE_KEY = 'avezqario_cart_v1';
const WISHLIST_STORAGE_KEY = 'avezqario_wishlist_v1';
const NAV_CACHE_STORAGE_KEY = 'avezqario_nav_cache_v1';
const PDP_FAQ_CACHE_STORAGE_KEY = 'avezqario_pdp_faq_cache_v1';
const COUNTRY_STORAGE_KEY = 'avezqario_country_v1';
const GLOBAL_CONFIG_CACHE_STORAGE_KEY = 'avezqario_global_config_v1';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const initialRoute = useMemo(() => {
    if (typeof window === 'undefined') {
      return { view: 'home' as AppView, path: '/' };
    }
    const resolved = resolveNavigationUrlToRoute(window.location.pathname || '/');
    return resolved.external
      ? { view: 'home' as AppView, path: '/' }
      : resolved;
  }, []);

  const [view, setView] = useState<AppView>(initialRoute.view);
  const [currentPath, setCurrentPath] = useState<string>(initialRoute.path);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [pendingProductSlug, setPendingProductSlug] = useState<string | null>(
    'productSlug' in initialRoute ? initialRoute.productSlug || null : null,
  );
  const [pendingCategorySlug, setPendingCategorySlug] = useState<string | null>(
    'categorySlug' in initialRoute ? initialRoute.categorySlug || null : null,
  );
  const [activeBlogSlug, setActiveBlogSlug] = useState<string | null>(
    'blogSlug' in initialRoute ? initialRoute.blogSlug || null : null,
  );

  const [categories, setCategories] = useState<Category[]>(SEED_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSize, setSelectedSize] = useState<SizeCode | 'all'>('all');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const [cart, setCart] = useState<CartItem[]>(() => readStorage<CartItem[]>(CART_STORAGE_KEY, []));
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readStorage<string[]>(WISHLIST_STORAGE_KEY, []),
  );
  const [cartOpen, setCartOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<FriendlyAuthError | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [adminOrders, setAdminOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [discounts, setDiscounts] = useState<DiscountCode[]>([]);
  const [sessions, setSessions] = useState<AnalyticsSession[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewContacts, setReviewContacts] = useState<Record<string, ReviewContact>>({});
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [navigationConfig, setNavigationConfig] = useState<NavigationConfig>(() => {
    const cached = readStorage<NavigationConfig | null>(NAV_CACHE_STORAGE_KEY, null);
    if (cached && Array.isArray(cached.publishedItems) && cached.publishedItems.length > 0) {
      return cached;
    }
    return DEFAULT_NAVIGATION_CONFIG;
  });
  const [navigationLoading, setNavigationLoading] = useState(true);
  const [pdpFaqConfig, setPdpFaqConfig] = useState<PdpFaqConfig>(() => {
    const cached = readStorage<PdpFaqConfig | null>(PDP_FAQ_CACHE_STORAGE_KEY, null);
    if (cached && Array.isArray(cached.publishedItems) && cached.publishedItems.length > 0) {
      const checked = validateAndNormalizePdpFaqConfig(cached);
      return checked.config;
    }
    return DEFAULT_PDP_FAQ_CONFIG;
  });
  const [hasSavedCountryPreference] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(COUNTRY_STORAGE_KEY));
    } catch {
      return false;
    }
  });
  const userSelectedCountryRef = useRef(false);
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>(() => {
    try {
      const raw = localStorage.getItem(COUNTRY_STORAGE_KEY);
      if (!raw) return 'IN';
      if (raw.startsWith('"')) return normalizeCountryCode(JSON.parse(raw));
      return normalizeCountryCode(raw);
    } catch {
      return 'IN';
    }
  });
  const [globalConfig, setGlobalConfig] = useState<GlobalSellingConfig>(() => {
    const cached = readStorage<Partial<GlobalSellingConfig> | null>(
      GLOBAL_CONFIG_CACHE_STORAGE_KEY,
      null,
    );
    return mergeGlobalSellingConfig(DEFAULT_GLOBAL_SELLING_CONFIG, cached);
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [adminAuth, setAdminAuth] = useState<{
    loading: boolean;
    authenticated: boolean;
    setupRequired: boolean;
    setupTokenConfigured: boolean;
    otpSecretConfigured: boolean;
    emailConfigured: boolean;
    firebaseBridgeConfigured: boolean;
    email: string | null;
    expiresAt: number | null;
  }>({
    loading: true,
    authenticated: false,
    setupRequired: false,
    setupTokenConfigured: false,
    otpSecretConfigured: false,
    emailConfigured: false,
    firebaseBridgeConfigured: false,
    email: null,
    expiresAt: null,
  });

  const [adminClaimActive, setAdminClaimActive] = useState(false);
  const firestoreAdminLinked = Boolean(
    adminClaimActive || (user?.emailVerified && user.email === ADMIN_EMAIL),
  );
  const isAdmin = adminAuth.authenticated;

  const refreshAdminSession = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/admin/auth/session'), {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Session check failed.');
      const data = (await res.json()) as {
        authenticated: boolean;
        setupRequired: boolean;
        setupTokenConfigured?: boolean;
        otpSecretConfigured: boolean;
        emailConfigured: boolean;
        firebaseBridgeConfigured?: boolean;
        email: string | null;
        expiresAt: number | null;
      };
      setAdminAuth({
        loading: false,
        authenticated: Boolean(data.authenticated),
        setupRequired: Boolean(data.setupRequired),
        setupTokenConfigured: Boolean(data.setupTokenConfigured),
        otpSecretConfigured: Boolean(data.otpSecretConfigured),
        emailConfigured: Boolean(data.emailConfigured),
        firebaseBridgeConfigured: Boolean(data.firebaseBridgeConfigured),
        email: data.email ?? null,
        expiresAt: data.expiresAt ?? null,
      });
    } catch {
      setAdminAuth((prev) => ({
        ...prev,
        loading: false,
        authenticated: false,
        email: null,
        expiresAt: null,
      }));
    }
  }, []);

  useEffect(() => {
    refreshAdminSession();
  }, [refreshAdminSession]);

  useEffect(() => {
    const onPopState = () => {
      const resolved = resolveNavigationUrlToRoute(window.location.pathname || '/');
      if (resolved.external) return;
      setView(resolved.view);
      setCurrentPath(resolved.path);
      setActiveBlogSlug(resolved.blogSlug || null);
      if (resolved.categorySlug) {
        const matchedCat = categories.find((c) => c.slug === resolved.categorySlug);
        setSelectedCategory(matchedCat ? matchedCat.id : 'all');
      } else if (resolved.view === 'collections' || resolved.view === 'shop') {
        setSelectedCategory('all');
      }
      if (resolved.productSlug) {
        const matchedProd = products.find((p) => p.slug === resolved.productSlug);
        if (matchedProd) setSelectedProductId(matchedProd.id);
        else setPendingProductSlug(resolved.productSlug);
      }
      if (resolved.view === 'admin') {
        refreshAdminSession();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [refreshAdminSession, categories, products]);

  // Resolve pending category or product slug once catalog data finishes loading
  useEffect(() => {
    if (pendingCategorySlug) {
      const cat = categories.find((c) => c.slug === pendingCategorySlug);
      if (cat) setSelectedCategory(cat.id);
      setPendingCategorySlug(null);
    }
  }, [pendingCategorySlug, categories]);

  useEffect(() => {
    if (pendingProductSlug) {
      const prod = products.find((p) => p.slug === pendingProductSlug);
      if (prod) {
        setSelectedProductId(prod.id);
        setPendingProductSlug(null);
      }
    }
  }, [pendingProductSlug, products]);

  useEffect(() => {
    if (view !== 'admin' || !adminAuth.authenticated) return;
    const checkProtected = async () => {
      try {
        const res = await adminFetch('/api/admin/protected-check');
        if (!res.ok) {
          setAdminAuth((prev) => ({
            ...prev,
            authenticated: false,
            email: null,
            expiresAt: null,
          }));
        }
      } catch {
        // transient network error ignored until next verification
      }
    };
    const interval = window.setInterval(checkProtected, 60_000);
    window.addEventListener('focus', checkProtected);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkProtected);
    };
  }, [view, adminAuth.authenticated]);

  const addToast = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.filter((t) => t.message !== message).slice(-1), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const handleAdminLogout = useCallback(async () => {
    try {
      await adminFetch('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // clear local state even if network fails
    }
    setAdminAuth((prev) => ({
      ...prev,
      authenticated: false,
      email: null,
      expiresAt: null,
    }));
    addToast('Admin session terminated.', 'info');
  }, [addToast]);

  // Persist cart & wishlist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore quota errors
    }
  }, [wishlistIds]);

  // Test Firestore connectivity & load public catalog once
  useEffect(() => {
    testConnection();
    const loadCatalog = async () => {
      try {
        const [catSnap, prodSnap, settingsSnap, revSnap] = await Promise.all([
          getDocs(query(collection(db, 'categories'), limit(50))),
          getDocs(query(collection(db, 'products'), limit(100))),
          getDoc(doc(db, 'siteSettings', 'storefront')),
          getDocs(
            query(
              collection(db, 'productReviews'),
              where('status', '==', 'published'),
              limit(250),
            ),
          ).catch(() => null),
        ]);
        if (!catSnap.empty) {
          const loadedCats = catSnap.docs
            .map((d) => d.data() as Category)
            .sort((a, b) => a.sortOrder - b.sortOrder);
          setCategories(loadedCats);
        }
        if (!prodSnap.empty) {
          const loadedProds = prodSnap.docs.map((d) => d.data() as Product);
          setProducts(loadedProds);
        }
        if (settingsSnap.exists()) {
          const remote = settingsSnap.data() as Partial<SiteSettings>;
          setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...remote });
        }
        if (revSnap && !revSnap.empty) {
          const toIso = (val: unknown): string => {
            if (typeof val === 'string') return val;
            if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
              return (val as { toDate: () => Date }).toDate().toISOString();
            }
            return new Date().toISOString();
          };
          setReviews(
            revSnap.docs
              .map((d) => {
                const raw = d.data() as Record<string, unknown>;
                return {
                  ...(raw as unknown as ProductReview),
                  id: d.id,
                  createdAt: toIso(raw.createdAt),
                  updatedAt: toIso(raw.updatedAt),
                };
              })
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
          );
        }
      } catch (err) {
        console.error('Catalog fetch fallback to sample data:', err);
      }
    };
    loadCatalog();
  }, []);

  // Live sync dynamic Navigation menu from Firestore (with versioned localStorage cache)
  useEffect(() => {
    const navRef = doc(db, 'navigation', 'main');
    const unsub = onSnapshot(
      navRef,
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data() as Partial<NavigationConfig>;
          const draftCheck = validateAndNormalizeNavigationTree(raw.items || raw.publishedItems || []);
          const pubCheck = validateAndNormalizeNavigationTree(raw.publishedItems || raw.items || []);
          const nextConfig: NavigationConfig = {
            id: 'main',
            status: raw.status === 'draft' ? 'draft' : 'published',
            version: typeof raw.version === 'number' && raw.version > 0 ? raw.version : 1,
            items: draftCheck.valid && draftCheck.items.length > 0 ? draftCheck.items : DEFAULT_NAVIGATION_CONFIG.items,
            publishedItems:
              pubCheck.valid && pubCheck.items.length > 0
                ? pubCheck.items
                : DEFAULT_NAVIGATION_CONFIG.publishedItems,
            updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
          };
          setNavigationConfig(nextConfig);
          try {
            localStorage.setItem(NAV_CACHE_STORAGE_KEY, JSON.stringify(nextConfig));
          } catch {
            // ignore storage quota errors
          }
        }
        setNavigationLoading(false);
      },
      (err) => {
        console.warn('Navigation Firestore sync fallback to cached/default menu:', err);
        setNavigationLoading(false);
      },
    );
    return () => unsub();
  }, []);

  // Live sync PDP Accordion FAQ configuration from Firestore (with localStorage cache fallback)
  useEffect(() => {
    const faqRef = doc(db, 'pdpFaqConfig', 'main');
    const unsub = onSnapshot(
      faqRef,
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data() as Partial<PdpFaqConfig>;
          const checked = validateAndNormalizePdpFaqConfig(raw);
          setPdpFaqConfig(checked.config);
          try {
            localStorage.setItem(PDP_FAQ_CACHE_STORAGE_KEY, JSON.stringify(checked.config));
          } catch {
            // ignore storage quota errors
          }
        }
      },
      (err) => {
        console.warn('PDP FAQ Firestore sync fallback to cached/default config:', err);
      },
    );
    return () => unsub();
  }, []);

  // Load authoritative Global Selling config & live FX rates from backend, then subscribe to Firestore updates
  useEffect(() => {
    let active = true;
    const loadServerGlobalConfig = async () => {
      try {
        const res = await fetch(apiUrl('/api/global/config'), { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          config?: Partial<GlobalSellingConfig>;
          fxSync?: { rates?: GlobalSellingConfig['rates'] };
        };
        if (!active || !data.config) return;
        setGlobalConfig((prev) => {
          const merged = mergeGlobalSellingConfig(prev, {
            ...data.config,
            rates: {
              ...prev.rates,
              ...(data.config?.rates || {}),
              ...(data.fxSync?.rates || {}),
            },
          });
          try {
            localStorage.setItem(GLOBAL_CONFIG_CACHE_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore quota errors
          }
          return merged;
        });
      } catch (err) {
        console.warn('Global config server fetch fallback:', err);
      }
    };
    void loadServerGlobalConfig();

    const globalRef = doc(db, 'globalSellingConfig', 'main');
    const unsub = onSnapshot(
      globalRef,
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data() as Partial<GlobalSellingConfig>;
          setGlobalConfig((prev) => {
            const merged = mergeGlobalSellingConfig(prev, {
              ...raw,
              rates: {
                ...prev.rates,
                ...(raw.rates || {}),
              },
            });
            try {
              localStorage.setItem(GLOBAL_CONFIG_CACHE_STORAGE_KEY, JSON.stringify(merged));
            } catch {
              // ignore quota errors
            }
            return merged;
          });
        }
      },
      (err) => {
        console.warn('Global config Firestore sync fallback:', err);
      },
    );
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Auto-detect visitor country on initial visit when no manual preference exists
  useEffect(() => {
    if (hasSavedCountryPreference) return;
    let cancelled = false;
    const detectCountry = async () => {
      try {
        const res = await fetch(apiUrl('/api/global/detect-country'), { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          countryCode?: string;
          autoDetectEnabled?: boolean;
        };
        if (cancelled || userSelectedCountryRef.current) return;
        if (data.autoDetectEnabled === false) {
          const fallbackCode = normalizeCountryCode(globalConfig.defaultCountry || 'IN');
          setSelectedCountry(fallbackCode);
          return;
        }
        const detected = normalizeCountryCode(data.countryCode || globalConfig.defaultCountry || 'IN');
        const market = globalConfig.markets[detected];
        if (detected === 'IN' || (globalConfig.internationalEnabled && market?.enabled)) {
          setSelectedCountry(detected);
        }
      } catch {
        // Fallback silently to default country
      }
    };
    void detectCountry();
    return () => {
      cancelled = true;
    };
  }, [hasSavedCountryPreference, globalConfig.defaultCountry, globalConfig.internationalEnabled, globalConfig.markets]);

  // Persist country choice & auto-reset to India (INR) if international or selected market is disabled
  useEffect(() => {
    const market = globalConfig.markets[selectedCountry];
    if (
      selectedCountry !== 'IN' &&
      (!globalConfig.internationalEnabled || !market || !market.enabled)
    ) {
      setSelectedCountry('IN');
      try {
        localStorage.setItem(COUNTRY_STORAGE_KEY, JSON.stringify('IN'));
      } catch {
        // ignore
      }
      return;
    }
    try {
      localStorage.setItem(COUNTRY_STORAGE_KEY, JSON.stringify(selectedCountry));
    } catch {
      // ignore
    }
  }, [selectedCountry, globalConfig]);

  // Dynamically sync storefront SEO title, meta description & AI-generated Google keywords
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const currentProduct =
      view === 'product' ? products.find((p) => p.id === selectedProductId) : undefined;
    const currentArticle =
      view === 'blogs' && activeBlogSlug
        ? BLOG_ARTICLES.find((a) => a.slug === activeBlogSlug)
        : undefined;
    const viewTitles: Partial<Record<AppView, string>> = {
      shop: 'Shop All | AVEZQARIO',
      collections: 'Collections | AVEZQARIO',
      blogs: currentArticle ? `${currentArticle.title} | AVEZQARIO Journal` : 'Journal & Blogs | AVEZQARIO',
      about: 'About Us | AVEZQARIO',
      contact: 'Contact | AVEZQARIO',
      faq: 'FAQ | AVEZQARIO',
      'store-location': 'Store Location | AVEZQARIO',
      'privacy-policy': 'Privacy Policy | AVEZQARIO',
      'refund-policy': 'Refund Policy | AVEZQARIO',
      'shipping-return': 'Shipping & Return | AVEZQARIO',
      'terms-and-conditions': 'Terms & Conditions | AVEZQARIO',
      'size-guide': 'Size Guide | AVEZQARIO',
      cart: 'Shopping Bag | AVEZQARIO',
      checkout: 'Checkout | AVEZQARIO',
      account: 'Account | AVEZQARIO',
      admin: 'AVEZQARIO Studio · Admin Console',
    };
    const title =
      currentProduct?.seoTitle ||
      (currentProduct ? `${currentProduct.name} | AVEZQARIO` : '') ||
      viewTitles[view] ||
      siteSettings.seoTitle ||
      'AVEZQARIO — Built Different. Worn Different. | Premium Streetwear India';
    const description =
      currentProduct?.seoDescription ||
      currentArticle?.excerpt ||
      siteSettings.seoDescription ||
      'Shop AVEZQARIO luxury Indian streetwear: 280 GSM oversized tees, architectural printed tees, and 460 GSM hoodies. Pan-India express delivery.';
    const mergedKeywords = Array.from(
      new Set([
        ...(siteSettings.seoKeywords || []),
        ...(currentProduct?.tags || []),
      ]),
    )
      .filter(Boolean)
      .join(', ');

    document.title = title;

    const upsertMeta = (attr: 'name' | 'property', key: string, value: string) => {
      if (!value) return;
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
    };

    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    if (mergedKeywords) {
      upsertMeta('name', 'keywords', mergedKeywords);
    }
  }, [siteSettings, view, selectedProductId, activeBlogSlug, products]);

  // Resolve any Google OAuth redirect sign-in result on mount
  useEffect(() => {
    let active = true;
    handleGoogleRedirectResult()
      .then((result) => {
        if (active && result?.user) {
          setAuthError(null);
          addToast('Signed in with Google successfully.', 'success');
        }
      })
      .catch((err) => {
        if (!active) return;
        const host = typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost';
        const friendly = getFriendlyAuthError(err, host);
        setAuthError(friendly);
        addToast(friendly.message, 'error');
      });
    return () => {
      active = false;
    };
  }, [addToast]);

  // Shared user & optional admin data hydration used by both onAuthStateChanged and email verification refresh
  const hydrateVerifiedUserData = useCallback(async (currentUser: User) => {
    try {
      let hasAdminClaim = false;
      try {
        const tokenRes = await currentUser.getIdTokenResult();
        hasAdminClaim = tokenRes.claims?.admin === true;
      } catch {
        // non-fatal
      }
      setAdminClaimActive(hasAdminClaim);

      const userRef = doc(db, 'users', currentUser.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else {
        const initialProfile = {
          uid: currentUser.uid,
          name: currentUser.displayName || 'AVEZQARIO Member',
          email: currentUser.email || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, initialProfile);
        setProfile({
          uid: currentUser.uid,
          name: initialProfile.name,
          email: initialProfile.email,
        });
      }

      const [addrSnap, ordSnap] = await Promise.all([
        getDocs(query(collection(db, 'users', currentUser.uid, 'addresses'), limit(20))),
        getDocs(
          query(
            collection(db, 'orders'),
            where('userId', '==', currentUser.uid),
            limit(50),
          ),
        ),
      ]);
      const toIsoOrder = (val: unknown): string => {
        if (typeof val === 'string') return val;
        if (
          val &&
          typeof val === 'object' &&
          'toDate' in val &&
          typeof (val as { toDate: () => Date }).toDate === 'function'
        ) {
          return (val as { toDate: () => Date }).toDate().toISOString();
        }
        return '';
      };
      setAddresses(addrSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Address, 'id'>) })));
      setOrders(
        ordSnap.docs
          .map((d) => {
            const raw = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              ...(raw as Omit<OrderRecord, 'id'>),
              createdAt: toIsoOrder(raw.createdAt),
              updatedAt: toIsoOrder(raw.updatedAt),
            };
          })
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      );

      let isFirestoreAdmin = hasAdminClaim || currentUser.email === ADMIN_EMAIL;
      if (!isFirestoreAdmin) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
          if (adminDoc.exists()) {
            isFirestoreAdmin = true;
            setAdminClaimActive(true);
          }
        } catch {
          // non-admin user; expected
        }
      }

      if (isFirestoreAdmin) {
        const [allOrdSnap, allCustSnap, allSubSnap, allDiscSnap, sessSnap, logSnap, allRevSnap, allRevContactSnap] = await Promise.all([
          getDocs(query(collection(db, 'orders'), limit(200))),
          getDocs(query(collection(db, 'users'), limit(200))),
          getDocs(query(collection(db, 'subscribers'), limit(200))),
          getDocs(query(collection(db, 'discounts'), limit(100))),
          getDocs(query(collection(db, 'analyticsSessions'), limit(200))),
          getDocs(query(collection(db, 'inventoryLogs'), limit(100))),
          getDocs(query(collection(db, 'productReviews'), limit(300))),
          getDocs(query(collection(db, 'reviewContacts'), limit(300))),
        ]);
        const toIso = (val: unknown): string => {
          if (typeof val === 'string') return val;
          if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
            return (val as { toDate: () => Date }).toDate().toISOString();
          }
          return '';
        };
        setReviews(
          allRevSnap.docs
            .map((d) => {
              const raw = d.data() as Record<string, unknown>;
              return {
                ...(raw as unknown as ProductReview),
                id: d.id,
                createdAt: toIso(raw.createdAt),
                updatedAt: toIso(raw.updatedAt),
              };
            })
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
        );
        const contactMap: Record<string, ReviewContact> = {};
        for (const d of allRevContactSnap.docs) {
          const raw = d.data() as Record<string, unknown>;
          contactMap[d.id] = {
            ...(raw as unknown as ReviewContact),
            createdAt: toIso(raw.createdAt) || undefined,
          };
        }
        setReviewContacts(contactMap);
        setAdminOrders(
          allOrdSnap.docs
            .map((d) => {
              const raw = d.data() as Record<string, unknown>;
              return {
                id: d.id,
                ...(raw as Omit<OrderRecord, 'id'>),
                createdAt: toIso(raw.createdAt),
                updatedAt: toIso(raw.updatedAt),
              };
            })
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
        );
        setCustomers(
          allCustSnap.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            return {
              ...(raw as unknown as UserProfile),
              createdAt: toIso(raw.createdAt) || undefined,
              updatedAt: toIso(raw.updatedAt) || undefined,
            };
          }),
        );
        setDiscounts(allDiscSnap.docs.map((d) => d.data() as DiscountCode));
        setSessions(
          sessSnap.docs
            .map((d) => d.data() as AnalyticsSession)
            .sort((a, b) => (b.lastSeenAt || '').localeCompare(a.lastSeenAt || '')),
        );
        setInventoryLogs(
          logSnap.docs
            .map((d) => {
              const raw = d.data() as Record<string, unknown>;
              return {
                id: d.id,
                ...(raw as Omit<InventoryLog, 'id'>),
                createdAt: toIso(raw.createdAt),
              };
            })
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
        );
        const loadedSubs: Subscriber[] = allSubSnap.docs
          .map((d) => {
            const raw = d.data() as {
              email: string;
              name?: string;
              source?: string;
              status?: 'active' | 'unsubscribed';
              createdAt?: { toDate?: () => Date } | string;
            };
            const createdIso =
              typeof raw.createdAt === 'string'
                ? raw.createdAt
                : raw.createdAt?.toDate
                  ? raw.createdAt.toDate().toISOString()
                  : undefined;
            return {
              id: d.id,
              email: raw.email,
              name: raw.name,
              source: raw.source || 'inner-circle',
              status: raw.status || 'active',
              createdAt: createdIso,
            };
          })
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setSubscribers(loadedSubs);
      }
    } catch (err) {
      console.error('Account sync error:', err);
    }
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser || !currentUser.emailVerified) {
        setAdminClaimActive(false);
        setProfile(null);
        setAddresses([]);
        setOrders([]);
        setAdminOrders([]);
        setCustomers([]);
        setSubscribers([]);
        setDiscounts([]);
        setSessions([]);
        setInventoryLogs([]);
        return;
      }
      await hydrateVerifiedUserData(currentUser);
    });
    return unsub;
  }, [hydrateVerifiedUserData]);

  // Real storefront analytics session heartbeat (skips admin console)
  useEffect(() => {
    if (view === 'admin') return;
    const currentProd = products.find((p) => p.id === selectedProductId);
    const label =
      view === 'product' && currentProd
        ? currentProd.name
        : view === 'shop' && selectedCategory !== 'all'
          ? categories.find((c) => c.id === selectedCategory)?.name
          : undefined;

    sendSessionHeartbeat({
      currentView: view,
      currentLabel: label,
      cartCount: cart.reduce((sum, i) => sum + i.quantity, 0),
      inCheckout: view === 'checkout',
    });

    const timer = window.setInterval(() => {
      sendSessionHeartbeat({
        currentView: view,
        currentLabel: label,
        cartCount: cart.reduce((sum, i) => sum + i.quantity, 0),
        inCheckout: view === 'checkout',
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [view, selectedProductId, selectedCategory, cart, products, categories]);

  const navigate = useCallback(
    (nextView: AppView, categoryId?: string, extraSlug?: string) => {
      setView(nextView);
      let resolvedPath = viewToPath(nextView, extraSlug);
      if (categoryId) {
        setSelectedCategory(categoryId);
        if (categoryId !== 'all' && nextView === 'collections') {
          const catSlug = categories.find((c) => c.id === categoryId)?.slug;
          if (catSlug) resolvedPath = `/collections/${catSlug}`;
        }
      } else if (nextView === 'collections' && !extraSlug) {
        setSelectedCategory('all');
      }
      if (nextView === 'blogs') {
        setActiveBlogSlug(extraSlug || null);
      } else {
        setActiveBlogSlug(null);
      }
      setCurrentPath(resolvedPath);
      if (typeof window !== 'undefined' && window.location.pathname !== resolvedPath) {
        window.history.pushState({}, '', resolvedPath);
      }
      if (nextView === 'admin') {
        void refreshAdminSession();
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [refreshAdminSession, categories],
  );

  const navigateUrl = useCallback(
    (rawUrl: string, target: NavigationTarget = '_self') => {
      if (target === '_blank' || /^https?:\/\//i.test(rawUrl)) {
        if (target !== '_blank' && typeof window !== 'undefined') {
          window.location.assign(rawUrl);
        }
        return;
      }

      const route = resolveNavigationUrlToRoute(rawUrl);
      if (route.external) {
        if (typeof window !== 'undefined') window.location.assign(route.href);
        return;
      }

      if (route.view === 'product' && route.productSlug) {
        const matchedProd = products.find((p) => p.slug === route.productSlug);
        if (matchedProd) setSelectedProductId(matchedProd.id);
        else setPendingProductSlug(route.productSlug);
      }

      let catId: string | undefined;
      if (route.categorySlug) {
        const matchedCat = categories.find((c) => c.slug === route.categorySlug);
        if (matchedCat) catId = matchedCat.id;
        else setPendingCategorySlug(route.categorySlug);
      } else if (route.view === 'collections' || route.view === 'shop') {
        catId = 'all';
      }

      const extraSlug = route.blogSlug || route.productSlug || route.categorySlug;
      navigate(route.view, catId, extraSlug);
    },
    [navigate, products, categories],
  );

  const handleSelectProduct = useCallback(
    (product: Product) => {
      setSelectedProductId(product.id);
      navigate('product', undefined, product.slug);
    },
    [navigate],
  );

  const handleAddToCart = useCallback(
    (product: Product, size: SizeCode, color: string, quantity: number): boolean => {
      const resolved = resolveProductMarketPrice(product, selectedCountry, globalConfig);
      if (!resolved.availableInMarket || !resolved.priceConfigured) {
        const marketName = COUNTRY_META[resolved.countryCode]?.name || resolved.countryCode;
        addToast(`${product.name} is currently unavailable in ${marketName}.`, 'error');
        return false;
      }
      if (!isSizeInStock(product, size)) {
        addToast(`Size ${size} is currently unavailable.`, 'error');
        return false;
      }
      const stock = getSizeStock(product, size);
      const id = buildCartItemId(product.id, size, color);
      const unitPrice = resolved.inrEquivalent > 0 ? resolved.inrEquivalent : getEffectivePrice(product);

      setCart((prev) => {
        const existing = prev.find((i) => i.id === id);
        if (existing) {
          const nextQty = Math.min(stock, Math.min(20, existing.quantity + quantity));
          return prev.map((i) => (i.id === id ? { ...i, quantity: nextQty, unitPrice } : i));
        }
        return [
          ...prev,
          {
            id,
            productId: product.id,
            productName: product.name,
            productSlug: product.slug,
            sku: product.sku,
            image: product.images[0] || '',
            size,
            color,
            unitPrice,
            quantity: Math.min(stock, Math.max(1, quantity)),
          },
        ];
      });
      setCartOpen(true);
      addToast(`Added ${product.name} (${size}) to bag.`, 'success');
      return true;
    },
    [addToast, selectedCountry, globalConfig],
  );

  const handleBuyNow = useCallback(
    (product: Product, size: SizeCode, color: string, quantity: number) => {
      const added = handleAddToCart(product, size, color, quantity);
      if (!added) return;
      setCartOpen(false);
      navigate('checkout');
    },
    [handleAddToCart, navigate],
  );

  const handleUpdateCartQuantity = useCallback(
    (itemId: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) => prev.filter((i) => i.id !== itemId));
        return;
      }
      setCart((prev) =>
        prev.map((item) => {
          if (item.id !== itemId) return item;
          const prod = products.find((p) => p.id === item.productId);
          const maxStock = prod ? Math.max(1, getSizeStock(prod, item.size)) : 20;
          return { ...item, quantity: Math.min(maxStock, Math.min(20, quantity)) };
        }),
      );
    },
    [products],
  );

  const handleChangeCartVariant = useCallback(
    (itemId: string, nextSize: SizeCode, nextColor: string) => {
      setCart((prev) => {
        const target = prev.find((i) => i.id === itemId);
        if (!target) return prev;
        const prod = products.find((p) => p.id === target.productId);
        if (prod && !isSizeInStock(prod, nextSize)) {
          addToast(`Size ${nextSize} is out of stock.`, 'error');
          return prev;
        }
        const nextId = buildCartItemId(target.productId, nextSize, nextColor);
        return prev.map((i) =>
          i.id === itemId ? { ...i, id: nextId, size: nextSize, color: nextColor } : i,
        );
      });
    },
    [products, addToast],
  );

  const handleRemoveCartItem = useCallback((itemId: string) => {
    setCart((prev) => prev.filter((i) => i.id !== itemId));
  }, []);

  const handleToggleWishlist = useCallback(
    (productId: string) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        addToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.', 'info');
        return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      });
    },
    [addToast],
  );

  const handleSubscribe = useCallback(
    async (rawEmail: string, name?: string, source = 'inner-circle'): Promise<'created' | 'exists'> => {
      const email = rawEmail.trim().toLowerCase();
      const subId = `sub-${email.replace(/[^a-z0-9]/gi, '-').slice(0, 64)}`;
      try {
        await setDoc(doc(db, 'subscribers', subId), {
          email,
          ...(name ? { name: name.trim().slice(0, 120) } : {}),
          source,
          status: 'active',
          createdAt: serverTimestamp(),
        });
        if (isAdmin) {
          setSubscribers((prev) => {
            const exists = prev.some((s) => s.id === subId);
            const record: Subscriber = {
              id: subId,
              email,
              name: name?.trim() || undefined,
              source,
              status: 'active',
              createdAt: new Date().toISOString(),
            };
            return exists ? prev.map((s) => (s.id === subId ? record : s)) : [record, ...prev];
          });
        }
        addToast('Welcome to the AVEZQARIO Inner Circle.', 'success');
        return 'created';
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
          // Existing member doc triggers update rule for non-admins — report cleanly.
          addToast('You are already part of the Inner Circle.', 'info');
          return 'exists';
        }
        handleFirestoreError(err, OperationType.CREATE, `subscribers/${subId}`);
      }
    },
    [addToast, isAdmin],
  );

  const handleDeleteSubscriber = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'subscribers', id));
        setSubscribers((prev) => prev.filter((s) => s.id !== id));
        addToast('Member removed from Inner Circle.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `subscribers/${id}`);
      }
    },
    [addToast],
  );

  const handleSaveSiteSettings = useCallback(
    async (next: SiteSettings) => {
      const { updatedAt: _u, ...clean } = next;
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to publish storefront settings.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      try {
        await setDoc(doc(db, 'siteSettings', 'storefront'), {
          ...clean,
          updatedAt: serverTimestamp(),
        });
        setSiteSettings({ ...clean, updatedAt: new Date().toISOString() });
        addToast('Storefront customization published live.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'siteSettings/storefront');
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleSaveNavigation = useCallback(
    async (nextItems: NavigationItem[], mode: 'draft' | 'published') => {
      const nextVersion =
        mode === 'published' ? (navigationConfig.version || 1) + 1 : navigationConfig.version || 1;
      const nextConfig: NavigationConfig = {
        id: 'main',
        status: mode,
        version: nextVersion,
        items: nextItems,
        publishedItems:
          mode === 'published' ? nextItems : navigationConfig.publishedItems,
        updatedBy: user?.uid || 'admin',
      };

      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to update navigation.';
        addToast(msg, 'error');
        throw new Error(msg);
      }

      try {
        await setDoc(doc(db, 'navigation', 'main'), {
          id: 'main',
          status: mode,
          version: nextVersion,
          items: nextItems,
          publishedItems: nextConfig.publishedItems,
          updatedBy: user?.uid || 'admin',
          updatedAt: serverTimestamp(),
        });
        setNavigationConfig(nextConfig);
        try {
          localStorage.setItem(NAV_CACHE_STORAGE_KEY, JSON.stringify(nextConfig));
        } catch {
          // ignore
        }
        addToast(
          mode === 'published'
            ? `Navigation v${nextVersion} published live.`
            : 'Navigation draft saved to Firestore.',
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'navigation/main');
      }
    },
    [navigationConfig, user?.uid, firestoreAdminLinked, addToast],
  );

  const handleSavePdpFaq = useCallback(
    async (
      next: {
        enabled: boolean;
        items: PdpFaqItem[];
        style: PdpFaqStyleSettings;
      },
      mode: 'draft' | 'published',
    ) => {
      const nextVersion =
        mode === 'published' ? (pdpFaqConfig.version || 1) + 1 : pdpFaqConfig.version || 1;
      const checked = validateAndNormalizePdpFaqConfig({
        id: 'main',
        enabled: next.enabled,
        status: mode,
        version: nextVersion,
        items: next.items,
        publishedItems: mode === 'published' ? next.items : pdpFaqConfig.publishedItems,
        style: next.style,
        publishedStyle: mode === 'published' ? next.style : pdpFaqConfig.publishedStyle,
        updatedBy: user?.uid || 'admin',
      });

      const nextConfig = checked.config;

      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to save PDP FAQ settings.';
        addToast(msg, 'error');
        throw new Error(msg);
      }

      try {
        await setDoc(doc(db, 'pdpFaqConfig', 'main'), {
          id: 'main',
          enabled: nextConfig.enabled,
          status: mode,
          version: nextVersion,
          items: nextConfig.items,
          publishedItems: nextConfig.publishedItems,
          style: nextConfig.style,
          publishedStyle: nextConfig.publishedStyle,
          updatedBy: user?.uid || 'admin',
          updatedAt: serverTimestamp(),
        });
        setPdpFaqConfig(nextConfig);
        try {
          localStorage.setItem(PDP_FAQ_CACHE_STORAGE_KEY, JSON.stringify(nextConfig));
        } catch {
          // ignore storage quota errors
        }
        addToast(
          mode === 'published'
            ? `PDP FAQ & Accordion settings v${nextVersion} published live.`
            : 'PDP FAQ draft saved to Firestore.',
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'pdpFaqConfig/main');
      }
    },
    [pdpFaqConfig, user?.uid, firestoreAdminLinked, addToast],
  );

  const handleSaveGlobalConfig = useCallback(
    async (next: GlobalSellingConfig) => {
      const normalized = mergeGlobalSellingConfig(DEFAULT_GLOBAL_SELLING_CONFIG, {
        ...next,
        id: 'main',
        updatedBy: user?.uid || 'admin',
        updatedAt: new Date().toISOString(),
      });

      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to save global selling rules.';
        addToast(msg, 'error');
        throw new Error(msg);
      }

      try {
        await setDoc(doc(db, 'globalSellingConfig', 'main'), {
          ...normalized,
          updatedBy: user?.uid || 'admin',
          updatedAt: serverTimestamp(),
        });
        setGlobalConfig(normalized);
        try {
          localStorage.setItem(GLOBAL_CONFIG_CACHE_STORAGE_KEY, JSON.stringify(normalized));
        } catch {
          // ignore
        }
        addToast('International markets & currency rules published live.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'globalSellingConfig/main');
      }
    },
    [user?.uid, firestoreAdminLinked, addToast],
  );

  const handleSelectCountry = useCallback(
    (code: CountryCode) => {
      userSelectedCountryRef.current = true;
      const safe = normalizeCountryCode(code);
      const market = globalConfig.markets[safe];
      if (safe !== 'IN' && (!globalConfig.internationalEnabled || !market?.enabled)) {
        addToast('This international market is currently disabled.', 'info');
        setSelectedCountry('IN');
        setMaxPrice(null);
        return;
      }
      setSelectedCountry(safe);
      setMaxPrice(null);
    },
    [globalConfig, addToast],
  );

  const handleClearAuthError = useCallback(() => setAuthError(null), []);

  const handleSignIn = useCallback(
    async (rememberMe = true) => {
      setAuthError(null);
      try {
        await signInWithGoogle(rememberMe);
        setAuthError(null);
        addToast('Signed in successfully.', 'success');
      } catch (err) {
        const host = typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost';
        const friendly = getFriendlyAuthError(err, host);
        setAuthError(friendly);
        addToast(friendly.message, 'error');
        throw err;
      }
    },
    [addToast],
  );

  const handleGoogleRedirectSignIn = useCallback(
    async (rememberMe = true) => {
      setAuthError(null);
      try {
        await signInWithGoogleRedirect(rememberMe);
      } catch (err) {
        const host = typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost';
        const friendly = getFriendlyAuthError(err, host);
        setAuthError(friendly);
        addToast(friendly.message, 'error');
        throw err;
      }
    },
    [addToast],
  );

  const handleEmailSignIn = useCallback(
    async (params: { email: string; password: string; rememberMe: boolean }) => {
      setAuthError(null);
      try {
        const cred = await signInWithEmail(params);
        setUser(cred.user);
        if (!cred.user.emailVerified) {
          addToast('Please verify your email address to unlock your account.', 'info');
        } else {
          addToast('Signed in successfully.', 'success');
        }
      } catch (err) {
        const host = typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost';
        setAuthError(getFriendlyAuthError(err, host));
        throw err;
      }
    },
    [addToast],
  );

  const handleEmailRegister = useCallback(
    async (params: {
      name: string;
      email: string;
      password: string;
      confirmPassword: string;
      rememberMe: boolean;
    }) => {
      setAuthError(null);
      try {
        const cred = await registerWithEmail(params);
        setUser(cred.user);
        addToast('Account created! Please verify your email address from your inbox.', 'success');
      } catch (err) {
        const host = typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost';
        setAuthError(getFriendlyAuthError(err, host));
        throw err;
      }
    },
    [addToast],
  );

  const handleForgotPassword = useCallback(
    async (email: string) => {
      setAuthError(null);
      await resetCustomerPassword(email);
      addToast('If an account exists for that email, a reset link has been sent.', 'info');
    },
    [addToast],
  );

  const handleResendVerification = useCallback(async () => {
    await resendVerificationEmail();
    addToast('Verification email sent. Please check your inbox.', 'success');
  }, [addToast]);

  const handleRefreshVerification = useCallback(async (): Promise<boolean> => {
    const refreshed = await reloadCurrentUser();
    if (refreshed) {
      setUser(refreshed);
      if (refreshed.emailVerified) {
        await hydrateVerifiedUserData(refreshed);
        addToast('Email verified! Welcome to AVEZQARIO.', 'success');
        return true;
      }
    }
    return false;
  }, [addToast, hydrateVerifiedUserData]);

  const handleLinkAdminFirestore = useCallback(async () => {
    if (adminAuth.firebaseBridgeConfigured) {
      try {
        const res = await adminFetch('/api/admin/auth/firebase-token', { method: 'POST' });
        const data = (await res.json()) as { customToken?: string; error?: string };
        if (res.ok && data.customToken) {
          await signInAdminWithCustomToken(data.customToken);
          addToast('Admin Firestore sync connected via verified server token.', 'success');
          return;
        }
        addToast(data.error || 'Server token bridge failed; trying Google admin sign-in.', 'info');
      } catch {
        addToast('Server token bridge unavailable; trying Google admin sign-in.', 'info');
      }
    }
    await handleSignIn(false);
  }, [adminAuth.firebaseBridgeConfigured, addToast, handleSignIn]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    setAuthError(null);
    addToast('Signed out.', 'info');
  }, [addToast]);

  const handleSaveProfile = useCallback(
    async (name: string, phone: string) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          name,
          phone,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, name, phone } : null));
        addToast('Profile updated.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user, addToast],
  );

  const handleAddAddress = useCallback(
    async (addr: Omit<Address, 'id' | 'uid'>) => {
      if (!user) return;
      try {
        const ref = await addDoc(collection(db, 'users', user.uid, 'addresses'), {
          ...addr,
          uid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setAddresses((prev) => [...prev, { id: ref.id, uid: user.uid, ...addr }]);
        addToast('Shipping address saved.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/addresses`);
      }
    },
    [user, addToast],
  );

  const handleDeleteAddress = useCallback(
    async (id: string) => {
      if (!user) return;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'addresses', id));
        setAddresses((prev) => prev.filter((a) => a.id !== id));
        addToast('Address removed.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/addresses/${id}`);
      }
    },
    [user, addToast],
  );

  const handleCreatePendingOrder = useCallback(
    async ({
      shipping,
      razorpayOrderId,
      razorpayPaymentId,
      breakdown: verifiedBreakdown,
      courierName,
      chargeCurrency,
      chargeTotal,
    }: {
      shipping: ShippingAddressInput;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      breakdown?: OrderBreakdown;
      courierName?: string;
      chargeCurrency?: CurrencyCode;
      chargeTotal?: number;
    }) => {
      if (!user || !user.emailVerified) throw new Error('Verified sign-in required to save order.');
      const countryCode = normalizeCountryCode(shipping.country || selectedCountry);
      const breakdown =
        verifiedBreakdown ||
        calculateOrderBreakdown({
          items: cart,
          products,
          countryCode,
          config: globalConfig,
        });
      const settledCurrency: CurrencyCode = chargeCurrency || breakdown.currency;
      const settledInInr = settledCurrency === 'INR';
      const orderId = `ord-${Date.now()}`;
      const orderNumber = `AVZ-${Date.now().toString().slice(-6)}`;
      const batch = writeBatch(db);

      const orderRef = doc(db, 'orders', orderId);
      const attribution = captureAttribution();
      const invoicePrefix = siteSettings.business?.invoicePrefix || 'AVZ-INV';
      const invoiceNumber = `${invoicePrefix}-${orderNumber.replace(/[^A-Z0-9]/gi, '')}`;
      const countryName =
        COUNTRY_META[countryCode]?.name || breakdown.countryName || 'India';
      const shippingSnap = {
        fullName: shipping.fullName.trim(),
        phone: shipping.phone.trim(),
        line1: shipping.line1.trim(),
        ...(shipping.line2.trim() ? { line2: shipping.line2.trim() } : {}),
        city: shipping.city.trim(),
        state: shipping.state.trim(),
        pinCode: shipping.pinCode.trim(),
        country: countryCode,
        countryName,
      };
      const orderData = {
        orderNumber,
        invoiceNumber,
        userId: user.uid,
        customerName: shipping.fullName.trim(),
        customerEmail: shipping.email.trim(),
        customerPhone: shipping.phone.trim(),
        shippingAddress: shippingSnap,
        billingAddress: shippingSnap,
        itemsCount: breakdown.itemCount,
        subtotal: settledInInr ? breakdown.inrSubtotal : breakdown.subtotal,
        discount: settledInInr ? breakdown.inrDiscount : breakdown.discount,
        tax: settledInInr ? breakdown.inrTax : breakdown.tax,
        shippingFee: settledInInr ? breakdown.inrShippingFee : breakdown.shippingFee,
        totalAmount:
          typeof chargeTotal === 'number' && chargeTotal > 0
            ? chargeTotal
            : settledInInr
              ? breakdown.inrTotalAmount
              : breakdown.totalAmount,
        currency: settledCurrency,
        isInternational: breakdown.isInternational,
        shippingCountry: countryCode,
        shippingCountryName: countryName,
        exchangeRate: breakdown.effectiveRate,
        fxMarginPercent: breakdown.fxMarginPercent,
        inrSubtotal: breakdown.inrSubtotal,
        inrShippingFee: breakdown.inrShippingFee,
        inrTax: breakdown.inrTax,
        inrDuty: breakdown.inrDuty,
        inrTotalAmount: breakdown.inrTotalAmount,
        dutyMode: breakdown.dutyMode,
        dutyAmount: settledInInr ? breakdown.inrDuty : breakdown.dutyAmount,
        ...(courierName ? { courierName, carrier: courierName } : {}),
        hsnCode: globalConfig.exportDocs.defaultHsnCode || '61091000',
        paymentGateway: 'razorpay',
        paymentMethod: 'razorpay' as const,
        // Strictly 'pending' on client creation; server updates to 'paid' after cryptographic verification.
        paymentStatus: 'pending' as const,
        razorpayOrderId,
        razorpayPaymentId,
        orderStatus: 'placed' as const,
        emailStatus: 'pending' as const,
        attribution,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(orderRef, orderData);

      const orderItems: OrderItemRecord[] = cart.map((item, idx) => {
        const itemId = `item-${idx + 1}`;
        const prod = products.find((p) => p.id === item.productId);
        const resolvedPrice = prod
          ? resolveProductMarketPrice(prod, countryCode, globalConfig)
          : null;
        const inrUnit =
          resolvedPrice && resolvedPrice.inrEquivalent > 0
            ? resolvedPrice.inrEquivalent
            : item.unitPrice;
        const localUnit = settledInInr
          ? inrUnit
          : resolvedPrice && resolvedPrice.effectivePrice > 0
            ? resolvedPrice.effectivePrice
            : convertInrAmount(item.unitPrice, breakdown.currency, globalConfig);
        const rec: OrderItemRecord = {
          id: itemId,
          orderId,
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          image: item.image,
          size: item.size,
          color: item.color,
          unitPrice: localUnit,
          inrUnitPrice: inrUnit,
          pricingSource: resolvedPrice?.source || 'fx_fallback',
          quantity: item.quantity,
        };
        const { id: _ignored, ...firestoreItem } = rec;
        batch.set(doc(db, 'orders', orderId, 'items', itemId), firestoreItem);
        return rec;
      });

      await batch.commit();
      return { orderId, orderNumber, orderItems };
    },
    [user, cart, products, selectedCountry, globalConfig, siteSettings],
  );

  const handleFinalizeVerifiedOrder = useCallback(
    async ({
      orderId,
      orderNumber,
      orderItems,
      shipping,
      razorpayOrderId,
      razorpayPaymentId,
      breakdown: verifiedBreakdown,
      courierName,
      chargeCurrency,
      chargeTotal,
      authoritativePaymentStatus,
    }: {
      orderId: string;
      orderNumber: string;
      orderItems: OrderItemRecord[];
      shipping: ShippingAddressInput;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      breakdown?: OrderBreakdown;
      courierName?: string;
      chargeCurrency?: CurrencyCode;
      chargeTotal?: number;
      authoritativePaymentStatus: 'paid' | 'pending';
    }) => {
      if (!user || !user.emailVerified) throw new Error('Verified sign-in required.');
      const countryCode = normalizeCountryCode(shipping.country || selectedCountry);
      const breakdown =
        verifiedBreakdown ||
        calculateOrderBreakdown({
          items: cart,
          products,
          countryCode,
          config: globalConfig,
        });
      const settledCurrency: CurrencyCode = chargeCurrency || breakdown.currency;
      const settledInInr = settledCurrency === 'INR';
      const orderRef = doc(db, 'orders', orderId);
      const countryName =
        COUNTRY_META[countryCode]?.name || breakdown.countryName || 'India';
      const shippingSnap = {
        fullName: shipping.fullName.trim(),
        phone: shipping.phone.trim(),
        line1: shipping.line1.trim(),
        ...(shipping.line2.trim() ? { line2: shipping.line2.trim() } : {}),
        city: shipping.city.trim(),
        state: shipping.state.trim(),
        pinCode: shipping.pinCode.trim(),
        country: countryCode,
        countryName,
      };
      const orderSummary = {
        orderNumber,
        userId: user.uid,
        customerName: shipping.fullName.trim(),
        customerEmail: shipping.email.trim(),
        customerPhone: shipping.phone.trim(),
        shippingAddress: shippingSnap,
        itemsCount: breakdown.itemCount,
        subtotal: settledInInr ? breakdown.inrSubtotal : breakdown.subtotal,
        discount: settledInInr ? breakdown.inrDiscount : breakdown.discount,
        tax: settledInInr ? breakdown.inrTax : breakdown.tax,
        shippingFee: settledInInr ? breakdown.inrShippingFee : breakdown.shippingFee,
        totalAmount:
          typeof chargeTotal === 'number' && chargeTotal > 0
            ? chargeTotal
            : settledInInr
              ? breakdown.inrTotalAmount
              : breakdown.totalAmount,
        currency: settledCurrency,
        isInternational: breakdown.isInternational,
        shippingCountry: countryCode,
        shippingCountryName: countryName,
        exchangeRate: breakdown.effectiveRate,
        fxMarginPercent: breakdown.fxMarginPercent,
        inrSubtotal: breakdown.inrSubtotal,
        inrShippingFee: breakdown.inrShippingFee,
        inrTax: breakdown.inrTax,
        inrDuty: breakdown.inrDuty,
        inrTotalAmount: breakdown.inrTotalAmount,
        dutyMode: breakdown.dutyMode,
        dutyAmount: settledInInr ? breakdown.inrDuty : breakdown.dutyAmount,
        ...(courierName ? { courierName, carrier: courierName } : {}),
        hsnCode: globalConfig.exportDocs.defaultHsnCode || '61091000',
        paymentGateway: 'razorpay',
        paymentMethod: 'razorpay' as const,
        paymentStatus: authoritativePaymentStatus,
        razorpayOrderId,
        razorpayPaymentId,
        orderStatus: 'placed' as const,
      };

      // Attempt real transactional confirmation email (server verifies Firestore order ownership)
      let emailStatus: 'sent' | 'failed' | 'not_configured' = 'not_configured';
      let emailSentAt: string | undefined;
      let emailError: string | undefined;
      try {
        const emailRes = await authFetch('/api/emails/order-confirmation', {
          method: 'POST',
          body: JSON.stringify({
            orderId,
            orderNumber,
            customerName: orderSummary.customerName,
            customerEmail: orderSummary.customerEmail,
            customerPhone: orderSummary.customerPhone,
            shippingAddress: orderSummary.shippingAddress,
            items: orderItems,
            subtotal: orderSummary.subtotal,
            discount: orderSummary.discount,
            shippingFee: orderSummary.shippingFee,
            tax: orderSummary.tax,
            dutyAmount: orderSummary.dutyAmount,
            dutyMode: orderSummary.dutyMode,
            dutyDisclosureText: breakdown.dutyDisclosureText,
            totalAmount: orderSummary.totalAmount,
            inrTotalAmount: orderSummary.inrTotalAmount,
            exchangeRate: orderSummary.exchangeRate,
            currency: orderSummary.currency,
            paymentMethod: orderSummary.paymentMethod,
            paymentStatus: orderSummary.paymentStatus,
            notifyAdmin: siteSettings.notifications?.notifyAdminOnNewOrder !== false,
          }),
        });
        const emailData = (await emailRes.json()) as {
          status?: 'sent' | 'failed' | 'not_configured';
          sentAt?: string;
          error?: string;
        };
        emailStatus = emailData.status || (emailRes.ok ? 'sent' : 'failed');
        emailSentAt = emailData.sentAt;
        emailError = emailData.error;
      } catch (err) {
        emailStatus = 'failed';
        emailError = err instanceof Error ? err.message : 'Email request failed.';
      }

      try {
        await updateDoc(orderRef, {
          emailStatus,
          ...(emailSentAt ? { emailSentAt } : {}),
          ...(emailError ? { emailError: emailError.slice(0, 480) } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-blocking
      }

      setCart([]);
      setOrders((prev) => [
        {
          id: orderId,
          ...orderSummary,
          emailStatus,
          emailSentAt,
          emailError,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      addToast(
        authoritativePaymentStatus === 'paid'
          ? `Order ${orderNumber} verified and paid.`
          : `Order ${orderNumber} saved (awaiting server-side payment reconciliation).`,
        'success',
      );
      return orderNumber;
    },
    [user, cart, products, selectedCountry, globalConfig, addToast, siteSettings],
  );

  const handleCancelOrder = useCallback(
    async (orderId: string) => {
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          orderStatus: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, orderStatus: 'cancelled' } : o)),
        );
        addToast('Order cancelled.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [addToast],
  );

  // Admin handlers
  const handleSaveProduct = useCallback(
    async (product: Product, isNew: boolean) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to modify products.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      try {
        const ref = doc(db, 'products', product.id);
        const existingSnap = await getDoc(ref);
        const sanitizedCp = sanitizeCountryPricingMap(product.countryPricing);
        const basePayload = {
          id: product.id,
          name: product.name,
          slug: product.slug,
          sku: product.sku,
          categoryId: product.categoryId,
          categoryName: product.categoryName,
          description: product.description,
          gsm: product.gsm || '',
          fit: product.fit || '',
          status: product.status || 'active',
          productType: product.productType || 'Streetwear',
          vendor: product.vendor || 'AVEZQARIO',
          tags: product.tags || [],
          costPerItem: product.costPerItem ?? null,
          weightKg: product.weightKg ?? null,
          seoTitle: product.seoTitle || product.name,
          seoDescription: product.seoDescription || product.description.slice(0, 160),
          regularPrice: product.regularPrice,
          salePrice: product.salePrice ?? null,
          compareAtPrice: product.compareAtPrice ?? null,
          countryPricing: Object.keys(sanitizedCp).length > 0 ? sanitizedCp : null,
          images: product.images,
          sizes: product.sizes,
          colors: product.colors,
          inventory: product.inventory,
          available: product.available,
          isNewArrival: product.isNewArrival,
          isBestSeller: product.isBestSeller,
          isFeatured: product.isFeatured,
          customFaq: product.customFaq ? normalizeProductCustomFaq(product.customFaq) ?? null : null,
          updatedAt: serverTimestamp(),
        };
        if (existingSnap.exists()) {
          await updateDoc(ref, basePayload);
        } else {
          await setDoc(ref, {
            ...basePayload,
            createdAt: serverTimestamp(),
          });
        }
        setProducts((prev) => {
          const existsInState = prev.some((p) => p.id === product.id);
          return existsInState
            ? prev.map((p) => (p.id === product.id ? product : p))
            : [product, ...prev];
        });
        addToast(isNew && !existingSnap.exists() ? 'Product created.' : 'Product updated.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `products/${product.id}`);
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleSaveProductsBatch = useCallback(
    async (updatedProducts: Product[]) => {
      if (updatedProducts.length === 0) return;
      const sanitizedList = updatedProducts.map((prod) => {
        const cleanCp = sanitizeCountryPricingMap(prod.countryPricing);
        return {
          ...prod,
          compareAtPrice: prod.compareAtPrice ?? null,
          countryPricing: Object.keys(cleanCp).length > 0 ? cleanCp : undefined,
        };
      });
      const byId = new Map(sanitizedList.map((p) => [p.id, p]));

      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to update international pricing.';
        addToast(msg, 'error');
        throw new Error(msg);
      }

      try {
        const existingSnap = await getDocs(query(collection(db, 'products'), limit(300)));
        const existingIds = new Set(existingSnap.docs.map((d) => d.id));
        const chunkSize = 400;
        for (let i = 0; i < sanitizedList.length; i += chunkSize) {
          const chunk = sanitizedList.slice(i, i + chunkSize);
          const batch = writeBatch(db);
          for (const prod of chunk) {
            const ref = doc(db, 'products', prod.id);
            const cleanCp = sanitizeCountryPricingMap(prod.countryPricing);
            const countryPricingVal = Object.keys(cleanCp).length > 0 ? cleanCp : null;
            if (existingIds.has(prod.id)) {
              batch.update(ref, {
                regularPrice: prod.regularPrice,
                salePrice: prod.salePrice ?? null,
                compareAtPrice: prod.compareAtPrice ?? null,
                countryPricing: countryPricingVal,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(ref, {
                id: prod.id,
                name: prod.name,
                slug: prod.slug,
                sku: prod.sku,
                categoryId: prod.categoryId,
                categoryName: prod.categoryName,
                description: prod.description,
                gsm: prod.gsm || '',
                fit: prod.fit || '',
                status: prod.status || 'active',
                productType: prod.productType || 'Streetwear',
                vendor: prod.vendor || 'AVEZQARIO',
                tags: prod.tags || [],
                costPerItem: prod.costPerItem ?? null,
                weightKg: prod.weightKg ?? null,
                seoTitle: prod.seoTitle || prod.name,
                seoDescription: prod.seoDescription || prod.description.slice(0, 160),
                regularPrice: prod.regularPrice,
                salePrice: prod.salePrice ?? null,
                compareAtPrice: prod.compareAtPrice ?? null,
                countryPricing: countryPricingVal,
                images: prod.images,
                sizes: prod.sizes,
                colors: prod.colors,
                inventory: prod.inventory,
                available: prod.available,
                isNewArrival: prod.isNewArrival,
                isBestSeller: prod.isBestSeller,
                isFeatured: prod.isFeatured,
                customFaq: prod.customFaq ? normalizeProductCustomFaq(prod.customFaq) ?? null : null,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        }
        setProducts((prev) => prev.map((p) => byId.get(p.id) ?? p));
        addToast(`Saved international pricing for ${sanitizedList.length} product(s).`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'products');
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleDeleteProduct = useCallback(
    async (id: string) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to delete products.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      try {
        await deleteDoc(doc(db, 'products', id));
        setProducts((prev) => prev.filter((p) => p.id !== id));
        addToast('Product deleted.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleSaveCategory = useCallback(
    async (cat: Category) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to save collections.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      try {
        await setDoc(doc(db, 'categories', cat.id), cat);
        setCategories((prev) => {
          const exists = prev.some((c) => c.id === cat.id);
          return exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
        });
        addToast('Collection saved.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `categories/${cat.id}`);
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleDeleteCategory = useCallback(
    async (id: string) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to delete collections.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      try {
        await deleteDoc(doc(db, 'categories', id));
        setCategories((prev) => prev.filter((c) => c.id !== id));
        addToast('Collection deleted.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleSaveDiscount = useCallback(
    async (discount: DiscountCode) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to manage discounts.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      try {
        const { createdAt: _c, updatedAt: _u, ...clean } = discount;
        await setDoc(doc(db, 'discounts', discount.id), {
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setDiscounts((prev) => {
          const exists = prev.some((d) => d.id === discount.id);
          return exists ? prev.map((d) => (d.id === discount.id ? discount : d)) : [discount, ...prev];
        });
        addToast(`Discount ${discount.code} saved.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `discounts/${discount.id}`);
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleDeleteDiscount = useCallback(
    async (id: string) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to delete discounts.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      try {
        await deleteDoc(doc(db, 'discounts', id));
        setDiscounts((prev) => prev.filter((d) => d.id !== id));
        addToast('Discount deleted.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `discounts/${id}`);
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleUpdateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to update orders.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          orderStatus: status,
          updatedAt: serverTimestamp(),
        });
        setAdminOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, orderStatus: status } : o)),
        );
        addToast(`Order status updated to ${status}.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleUpdateOrder = useCallback(
    async (
      orderId: string,
      patch: {
        orderStatus?: OrderStatus;
        paymentStatus?: PaymentStatus;
        trackingNumber?: string;
        trackingUrl?: string;
        carrier?: string;
        courierName?: string;
        awbCode?: string;
        shipmentStatus?: string;
        exportDocRef?: string;
        hsnCode?: string;
        adminNotes?: string;
        invoiceNumber?: string;
      },
    ) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to update orders.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      try {
        const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        Object.entries(patch).forEach(([k, v]) => {
          if (v !== undefined) payload[k] = v;
        });
        await updateDoc(doc(db, 'orders', orderId), payload);
        setAdminOrders((prev) =>
          prev.map((o) =>
            o.id === orderId ? { ...o, ...patch, updatedAt: new Date().toISOString() } : o,
          ),
        );
        addToast('Order details saved.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [addToast, firestoreAdminLinked],
  );

  const handleLoadOrderItems = useCallback(async (orderId: string): Promise<OrderItemRecord[]> => {
    try {
      const snap = await getDocs(collection(db, 'orders', orderId, 'items'));
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderItemRecord, 'id'>),
      }));
    } catch (err) {
      console.error('Could not load order items:', err);
      return [];
    }
  }, []);

  const handleRetryOrderEmail = useCallback(
    async (order: OrderRecord, items: OrderItemRecord[]) => {
      try {
        const res = await adminFetch('/api/emails/order-confirmation', {
          method: 'POST',
          body: JSON.stringify({
            orderId: order.id,
            orderNumber: order.orderNumber,
            customerName: order.customerName,
            customerEmail: order.customerEmail,
            customerPhone: order.customerPhone,
            shippingAddress: order.shippingAddress,
            items,
            subtotal: order.subtotal,
            discount: order.discount || 0,
            shippingFee: order.shippingFee,
            tax: order.tax || 0,
            dutyAmount: order.dutyAmount || 0,
            dutyMode: order.dutyMode,
            dutyDisclosureText: globalConfig.dutyDisclosureText,
            totalAmount: order.totalAmount,
            inrTotalAmount: order.inrTotalAmount,
            exchangeRate: order.exchangeRate,
            currency: order.currency || 'INR',
            paymentMethod: order.paymentMethod,
            paymentStatus: order.paymentStatus,
            forceRetry: true,
          }),
        });
        const data = (await res.json()) as {
          status?: 'sent' | 'failed' | 'not_configured';
          sentAt?: string;
          error?: string;
        };
        const status = data.status || (res.ok ? 'sent' : 'failed');
        await updateDoc(doc(db, 'orders', order.id), {
          emailStatus: status,
          ...(data.sentAt ? { emailSentAt: data.sentAt } : {}),
          emailError: data.error ? data.error.slice(0, 480) : '',
          updatedAt: serverTimestamp(),
        });
        setAdminOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? { ...o, emailStatus: status, emailSentAt: data.sentAt, emailError: data.error }
              : o,
          ),
        );
        addToast(
          status === 'sent'
            ? `Confirmation email sent to ${order.customerEmail}.`
            : data.error || 'Email could not be sent.',
          status === 'sent' ? 'success' : 'error',
        );
      } catch (err) {
        addToast(err instanceof Error ? err.message : 'Email request failed.', 'error');
      }
    },
    [addToast, globalConfig.dutyDisclosureText],
  );

  const handleAdjustStock = useCallback(
    async (productId: string, size: SizeCode, delta: number, reason: string) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to adjust stock.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      const target = products.find((p) => p.id === productId);
      if (!target) return;
      const previousQty = Math.max(0, Math.floor(target.inventory[size] ?? 0));
      const newQty = Math.max(0, previousQty + delta);
      if (newQty === previousQty) return;
      const nextInventory = { ...target.inventory, [size]: newQty };
      try {
        const logId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const batch = writeBatch(db);
        batch.update(doc(db, 'products', productId), {
          inventory: nextInventory,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'inventoryLogs', logId), {
          id: logId,
          productId: target.id,
          productName: target.name,
          sku: target.sku,
          size,
          previousQty,
          newQty,
          delta: newQty - previousQty,
          reason,
          actorEmail: user?.email || ADMIN_EMAIL,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        setProducts((prev) =>
          prev.map((p) => (p.id === productId ? { ...p, inventory: nextInventory } : p)),
        );
        setInventoryLogs((prev) => [
          {
            id: logId,
            productId: target.id,
            productName: target.name,
            sku: target.sku,
            size,
            previousQty,
            newQty,
            delta: newQty - previousQty,
            reason,
            actorEmail: user?.email || ADMIN_EMAIL,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        addToast(`${target.name} (${size}): ${previousQty} → ${newQty}`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `products/${productId}`);
      }
    },
    [products, user, addToast, firestoreAdminLinked],
  );

  const handleRefreshAnalytics = useCallback(async () => {
    if (!firestoreAdminLinked) return;
    try {
      const [sessSnap, ordSnap] = await Promise.all([
        getDocs(query(collection(db, 'analyticsSessions'), limit(200))),
        getDocs(query(collection(db, 'orders'), limit(200))),
      ]);
      const toIso = (val: unknown): string => {
        if (typeof val === 'string') return val;
        if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
          return (val as { toDate: () => Date }).toDate().toISOString();
        }
        return '';
      };
      setSessions(
        sessSnap.docs
          .map((d) => d.data() as AnalyticsSession)
          .sort((a, b) => (b.lastSeenAt || '').localeCompare(a.lastSeenAt || '')),
      );
      setAdminOrders(
        ordSnap.docs
          .map((d) => {
            const raw = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              ...(raw as Omit<OrderRecord, 'id'>),
              createdAt: toIso(raw.createdAt),
              updatedAt: toIso(raw.updatedAt),
            };
          })
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      );
      addToast('Analytics refreshed.', 'info');
    } catch (err) {
      console.error('Analytics refresh error:', err);
    }
  }, [firestoreAdminLinked, addToast]);

  const handleSeedCatalog = useCallback(async () => {
    if (!firestoreAdminLinked) {
      const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to sync catalog.';
      addToast(msg, 'error');
      throw new Error(msg);
    }
    try {
      const existingProdSnap = await getDocs(query(collection(db, 'products'), limit(200)));
      const existingIds = new Set(existingProdSnap.docs.map((d) => d.id));
      const batch = writeBatch(db);
      for (const cat of SEED_CATEGORIES) {
        batch.set(doc(db, 'categories', cat.id), cat);
      }
      for (const prod of SEED_PRODUCTS) {
        const { isSample: _s, createdAt: _c, updatedAt: _u, ...clean } = prod;
        const cleanCp = sanitizeCountryPricingMap(clean.countryPricing);
        const seedPayload = {
          ...clean,
          compareAtPrice: clean.compareAtPrice ?? null,
          countryPricing: Object.keys(cleanCp).length > 0 ? cleanCp : null,
        };
        const ref = doc(db, 'products', prod.id);
        if (existingIds.has(prod.id)) {
          batch.update(ref, {
            ...seedPayload,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            ...seedPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      setCategories(SEED_CATEGORIES);
      setProducts(SEED_PRODUCTS);
      addToast('Sample catalog synced to Firestore.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  }, [addToast, firestoreAdminLinked]);

  const handleSubmitReview = useCallback(
    async (payload: {
      productId: string;
      productName: string;
      rating: number;
      title: string;
      content: string;
      displayName: string;
      email: string;
      mediaUrls: string[];
      mediaTypes: ('image' | 'video')[];
    }) => {
      const reviewId = `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const nowIso = new Date().toISOString();

      try {
        const batch = writeBatch(db);
        const reviewRef = doc(db, 'productReviews', reviewId);
        const contactRef = doc(db, 'reviewContacts', reviewId);
        batch.set(reviewRef, {
          id: reviewId,
          productId: payload.productId,
          productName: payload.productName.slice(0, 140),
          rating: payload.rating,
          title: payload.title,
          content: payload.content,
          displayName: payload.displayName,
          mediaUrls: payload.mediaUrls.slice(0, 4),
          mediaTypes: payload.mediaTypes.slice(0, 4),
          verifiedBuyer: false,
          status: 'published',
          helpfulCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(contactRef, {
          reviewId,
          productId: payload.productId,
          displayName: payload.displayName,
          email: payload.email,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        console.warn('Firestore review write failed:', err);
        throw new Error('Unable to save your review right now. Please try again.');
      }

      const nextReview: ProductReview = {
        id: reviewId,
        productId: payload.productId,
        productName: payload.productName,
        rating: payload.rating,
        title: payload.title,
        content: payload.content,
        displayName: payload.displayName,
        mediaUrls: payload.mediaUrls.slice(0, 4),
        mediaTypes: payload.mediaTypes.slice(0, 4),
        verifiedBuyer: false,
        status: 'published',
        helpfulCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setReviews((prev) => [nextReview, ...prev]);
      setReviewContacts((prev) => ({
        ...prev,
        [reviewId]: {
          reviewId,
          productId: payload.productId,
          displayName: payload.displayName,
          email: payload.email,
          createdAt: nowIso,
        },
      }));
      addToast('Thank you! Your review has been published.', 'success');
    },
    [addToast],
  );

  const handleMarkHelpfulReview = useCallback(async (reviewId: string) => {
    const existing = reviews.find((r) => r.id === reviewId);
    if (!existing) return;
    const nextCount = (existing.helpfulCount || 0) + 1;
    setReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? { ...r, helpfulCount: nextCount } : r)),
    );
    try {
      await updateDoc(doc(db, 'productReviews', reviewId), {
        helpfulCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Could not persist helpful vote:', err);
    }
  }, [reviews]);

  const handleModerateReview = useCallback(
    async (
      reviewId: string,
      patch: {
        status?: 'published' | 'hidden';
        verifiedBuyer?: boolean;
        adminReply?: string;
      },
    ) => {
      const target = reviews.find((r) => r.id === reviewId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const updated: ProductReview = {
        ...target,
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.verifiedBuyer !== undefined ? { verifiedBuyer: patch.verifiedBuyer } : {}),
        ...(patch.adminReply !== undefined
          ? {
              adminReply: patch.adminReply || undefined,
              adminReplyAt: patch.adminReply ? nowIso : undefined,
            }
          : {}),
        updatedAt: nowIso,
      };
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to moderate reviews.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      setReviews((prev) => prev.map((r) => (r.id === reviewId ? updated : r)));

      try {
        const fsPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (patch.status !== undefined) fsPatch.status = patch.status;
        if (patch.verifiedBuyer !== undefined) fsPatch.verifiedBuyer = patch.verifiedBuyer;
        if (patch.adminReply !== undefined) {
          fsPatch.adminReply = patch.adminReply;
          fsPatch.adminReplyAt = nowIso;
        }
        await updateDoc(doc(db, 'productReviews', reviewId), fsPatch);
        addToast('Review updated.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `productReviews/${reviewId}`);
      }
    },
    [reviews, firestoreAdminLinked, addToast],
  );

  const handleDeleteReview = useCallback(
    async (reviewId: string) => {
      if (!firestoreAdminLinked) {
        const msg = 'Not saved: connect a verified Google Admin account authorized in Firestore to delete reviews.';
        addToast(msg, 'error');
        throw new Error(msg);
      }
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      try {
        await Promise.all([
          deleteDoc(doc(db, 'productReviews', reviewId)),
          deleteDoc(doc(db, 'reviewContacts', reviewId)).catch(() => {}),
        ]);
        addToast('Review deleted.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `productReviews/${reviewId}`);
      }
    },
    [firestoreAdminLinked, addToast],
  );

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId],
  );

  const relatedProducts = useMemo(() => {
    if (!activeProduct) return [];
    return products
      .filter((p) => p.id !== activeProduct.id)
      .sort(
        (a, b) =>
          Number(b.categoryId === activeProduct.categoryId) -
          Number(a.categoryId === activeProduct.categoryId),
      )
      .slice(0, 3);
  }, [products, activeProduct]);

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);
  const wishlistProducts = useMemo(
    () => products.filter((p) => wishlistSet.has(p.id)),
    [products, wishlistSet],
  );

  const cartTotals = useMemo(() => calculateCartTotals(cart), [cart]);

  const activeMarket = useMemo(
    () => getMarketForCountry(globalConfig, selectedCountry),
    [globalConfig, selectedCountry],
  );

  const formatStorePrice = useCallback(
    (inrAmount: number) =>
      formatCurrencyPrice(
        convertInrAmount(inrAmount, activeMarket.currency, globalConfig),
        activeMarket.currency,
      ),
    [activeMarket.currency, globalConfig],
  );

  const visibleNavigationItems = useMemo(
    () => getVisibleNavigationItems(navigationConfig.publishedItems),
    [navigationConfig.publishedItems],
  );

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F4F1EA] text-[#222222]">
        {view !== 'admin' && (
          <Header
            currentView={view}
            currentPath={currentPath}
            cartCount={cartTotals.itemCount}
            wishlistCount={wishlistIds.length}
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin || firestoreAdminLinked}
            announcementEnabled={siteSettings.announcementEnabled}
            announcementText={siteSettings.announcementText}
            navigationItems={visibleNavigationItems}
            navigationLoading={navigationLoading}
            selectedCountry={selectedCountry}
            globalConfig={globalConfig}
            onSelectCountry={handleSelectCountry}
            onNavigate={(nextView, categoryId) => navigate(nextView, categoryId)}
            onNavigateUrl={navigateUrl}
            onOpenCart={() => setCartOpen(true)}
            onOpenSearch={() => {
              navigate('shop', 'all');
              window.setTimeout(() => {
                document.getElementById('catalog-search')?.focus();
              }, 120);
            }}
          />
        )}

        <main className="flex-1">
          {view === 'home' && (
            <HomeView
              products={products}
              categories={categories}
              siteSettings={siteSettings}
              wishlistIds={wishlistSet}
              selectedCountry={selectedCountry}
              globalConfig={globalConfig}
              formatPrice={formatStorePrice}
              onNavigate={navigate}
              onSelectProduct={handleSelectProduct}
              onToggleWishlist={handleToggleWishlist}
              onSubscribe={(email) => handleSubscribe(email, undefined, 'inner-circle')}
            />
          )}

          {(view === 'shop' || view === 'collections') && (
            <CatalogView
              mode={view === 'collections' ? 'collections' : 'shop'}
              products={products}
              categories={categories}
              wishlistIds={wishlistSet}
              selectedCountry={selectedCountry}
              globalConfig={globalConfig}
              search={search}
              selectedCategory={selectedCategory}
              selectedSize={selectedSize}
              maxPrice={maxPrice}
              sortBy={sortBy}
              onSearchChange={setSearch}
              onCategoryChange={setSelectedCategory}
              onSizeChange={setSelectedSize}
              onMaxPriceChange={setMaxPrice}
              onSortChange={setSortBy}
              onResetFilters={() => {
                setSearch('');
                setSelectedCategory('all');
                setSelectedSize('all');
                setMaxPrice(null);
                setSortBy('featured');
              }}
              onSelectProduct={handleSelectProduct}
              onToggleWishlist={handleToggleWishlist}
            />
          )}

          {view === 'blogs' && (
            <BlogsView
              activeSlug={activeBlogSlug}
              onSelectArticle={(slug) => navigate('blogs', undefined, slug)}
              onBackToBlogs={() => navigate('blogs')}
              onNavigate={navigate}
            />
          )}

          {view === 'about' && (
            <AboutView siteSettings={siteSettings} onNavigate={navigate} />
          )}

          {view === 'contact' && (
            <ContactView siteSettings={siteSettings} onNavigate={navigate} />
          )}

          {view === 'faq' && (
            <FaqView siteSettings={siteSettings} onNavigate={navigate} />
          )}

          {view === 'store-location' && (
            <StoreLocationView siteSettings={siteSettings} onNavigate={navigate} />
          )}

          {(view === 'privacy-policy' ||
            view === 'refund-policy' ||
            view === 'shipping-return' ||
            view === 'terms-and-conditions') && (
            <PolicyView policy={view} siteSettings={siteSettings} onNavigate={navigate} />
          )}

          {view === 'product' && activeProduct && (
            <ProductDetailView
              product={activeProduct}
              relatedProducts={relatedProducts}
              reviews={reviews.filter((r) => r.productId === activeProduct.id)}
              pdpFaqConfig={pdpFaqConfig}
              defaultReviewerName={profile?.name || user?.displayName || ''}
              defaultReviewerEmail={profile?.email || user?.email || ''}
              isWishlisted={wishlistSet.has(activeProduct.id)}
              wishlistIds={wishlistSet}
              formatPrice={formatStorePrice}
              selectedCountry={selectedCountry}
              currency={activeMarket.currency}
              globalConfig={globalConfig}
              onBack={() => navigate('shop', activeProduct.categoryId)}
              onNavigateUrl={navigateUrl}
              onAddToCart={handleAddToCart}
              onBuyNow={handleBuyNow}
              onToggleWishlist={handleToggleWishlist}
              onSelectProduct={handleSelectProduct}
              onSubmitReview={handleSubmitReview}
              onMarkHelpfulReview={handleMarkHelpfulReview}
            />
          )}

          {view === 'cart' && (
            <CartPageView
              items={cart}
              products={products}
              selectedCountry={selectedCountry}
              globalConfig={globalConfig}
              onUpdateQuantity={handleUpdateCartQuantity}
              onChangeVariant={handleChangeCartVariant}
              onRemoveItem={handleRemoveCartItem}
              onContinueShopping={() => navigate('shop', 'all')}
              onProceedToCheckout={() => navigate('checkout')}
            />
          )}

          {view === 'checkout' && (
            <CheckoutView
              items={cart}
              products={products}
              user={user}
              savedAddresses={addresses}
              selectedCountry={selectedCountry}
              globalConfig={globalConfig}
              onSelectCountry={handleSelectCountry}
              onBack={() => navigate('shop', 'all')}
              authError={authError}
              onEmailSignIn={handleEmailSignIn}
              onEmailRegister={handleEmailRegister}
              onGoogleSignIn={handleSignIn}
              onGoogleRedirectSignIn={handleGoogleRedirectSignIn}
              onForgotPassword={handleForgotPassword}
              onResendVerification={handleResendVerification}
              onRefreshVerification={handleRefreshVerification}
              onSignOut={handleSignOut}
              onClearAuthError={handleClearAuthError}
              onCreatePendingOrder={handleCreatePendingOrder}
              onFinalizeVerifiedOrder={handleFinalizeVerifiedOrder}
            />
          )}

          {view === 'account' && (
            <AccountView
              user={user}
              profile={profile}
              addresses={addresses}
              orders={orders}
              wishlistProducts={wishlistProducts}
              wishlistIds={wishlistSet}
              isAdmin={isAdmin || firestoreAdminLinked}
              selectedCountry={selectedCountry}
              globalConfig={globalConfig}
              formatPrice={formatStorePrice}
              authError={authError}
              onSignIn={handleSignIn}
              onGoogleRedirectSignIn={handleGoogleRedirectSignIn}
              onEmailSignIn={handleEmailSignIn}
              onEmailRegister={handleEmailRegister}
              onForgotPassword={handleForgotPassword}
              onResendVerification={handleResendVerification}
              onRefreshVerification={handleRefreshVerification}
              onClearAuthError={handleClearAuthError}
              onSignOut={handleSignOut}
              onSaveProfile={handleSaveProfile}
              onAddAddress={handleAddAddress}
              onDeleteAddress={handleDeleteAddress}
              onCancelOrder={handleCancelOrder}
              onSelectProduct={handleSelectProduct}
              onToggleWishlist={handleToggleWishlist}
              onOpenAdmin={() => navigate('admin')}
            />
          )}

          {view === 'admin' && (
            adminAuth.loading ? (
              <section className="min-h-screen flex items-center justify-center bg-[#F4F1EA] px-6">
                <div className="text-center space-y-3">
                  <p className="font-display text-lg tracking-[0.2em] text-[#111111]">AVEZQARIO</p>
                  <p className="text-xs text-[#666666]">Verifying administrator session...</p>
                </div>
              </section>
            ) : !adminAuth.authenticated ? (
              <AdminAuthView
                setupRequired={adminAuth.setupRequired}
                setupTokenConfigured={adminAuth.setupTokenConfigured}
                otpSecretConfigured={adminAuth.otpSecretConfigured}
                emailConfigured={adminAuth.emailConfigured}
                onAuthenticated={(email, expiresAt) => {
                  setAdminAuth((prev) => ({
                    ...prev,
                    loading: false,
                    authenticated: true,
                    email,
                    expiresAt,
                  }));
                  addToast('Admin studio unlocked.', 'success');
                }}
                onRefreshSession={refreshAdminSession}
                onExitToStore={() => navigate('home')}
              />
            ) : (
              <Suspense
                fallback={
                  <section className="min-h-screen flex items-center justify-center bg-[#F4F1EA] px-6">
                    <div className="text-center space-y-3">
                      <p className="font-display text-lg tracking-[0.2em] text-[#111111]">AVEZQARIO</p>
                      <p className="text-xs text-[#666666]">Loading Admin Studio...</p>
                    </div>
                  </section>
                }
              >
                <AdminDashboardView
                isAdmin={adminAuth.authenticated}
                adminEmail={adminAuth.email}
                firestoreAdminLinked={firestoreAdminLinked}
                onLinkGoogleAdmin={handleLinkAdminFirestore}
                onAdminLogout={handleAdminLogout}
                products={products}
                categories={categories}
                orders={adminOrders}
                customers={customers}
                subscribers={subscribers}
                discounts={discounts}
                sessions={sessions}
                inventoryLogs={inventoryLogs}
                reviews={reviews}
                reviewContacts={reviewContacts}
                siteSettings={siteSettings}
                navigationConfig={navigationConfig}
                pdpFaqConfig={pdpFaqConfig}
                globalConfig={globalConfig}
                onSaveProduct={handleSaveProduct}
                onSaveProductsBatch={handleSaveProductsBatch}
                onDeleteProduct={handleDeleteProduct}
                onSaveCategory={handleSaveCategory}
                onDeleteCategory={handleDeleteCategory}
                onUpdateOrderStatus={handleUpdateOrderStatus}
                onUpdateOrder={handleUpdateOrder}
                onRetryOrderEmail={handleRetryOrderEmail}
                onLoadOrderItems={handleLoadOrderItems}
                onAdjustStock={handleAdjustStock}
                onRefreshAnalytics={handleRefreshAnalytics}
                onAddSubscriber={(email, name) => handleSubscribe(email, name, 'admin-added')}
                onDeleteSubscriber={handleDeleteSubscriber}
                onSaveDiscount={handleSaveDiscount}
                onDeleteDiscount={handleDeleteDiscount}
                onModerateReview={handleModerateReview}
                onDeleteReview={handleDeleteReview}
                onSaveSiteSettings={handleSaveSiteSettings}
                onSaveNavigation={handleSaveNavigation}
                onSavePdpFaq={handleSavePdpFaq}
                onSaveGlobalConfig={handleSaveGlobalConfig}
                onSeedCatalog={handleSeedCatalog}
                onExitToStore={() => navigate('home')}
                onToast={addToast}
              />
              </Suspense>
            )
          )}

          {view === 'size-guide' && (
            <section className="max-w-3xl mx-auto px-6 py-16">
              <p className="text-xs text-[#777777] mb-2">AVEZQARIO Fit Reference</p>
              <h1 className="font-display text-3xl font-semibold text-[#111111] mb-8">
                Size Guide
              </h1>
              <SizeGuideContent />
            </section>
          )}
        </main>

        {view !== 'admin' && (
          <Footer
            siteSettings={siteSettings}
            categories={categories}
            selectedCountry={selectedCountry}
            globalConfig={globalConfig}
            onSelectCountry={handleSelectCountry}
            onNavigate={navigate}
          />
        )}

        {/* Persistent Shopping Bag Drawer */}
        <CartDrawer
          open={cartOpen}
          items={cart}
          products={products}
          selectedCountry={selectedCountry}
          globalConfig={globalConfig}
          onClose={() => setCartOpen(false)}
          onUpdateQuantity={handleUpdateCartQuantity}
          onChangeVariant={handleChangeCartVariant}
          onRemoveItem={handleRemoveCartItem}
          onContinueShopping={() => navigate('shop', 'all')}
          onProceedToCheckout={() => navigate('checkout')}
          onOpenFullCart={() => navigate('cart')}
        />

        {/* Floating WhatsApp Concierge Button */}
        {view !== 'admin' && (
          <a
            href={`https://wa.me/${siteSettings.whatsappNumber.replace(/[^0-9]/g, '') || '919876543210'}?text=Hi%20AVEZQARIO%2C%20I%20would%20like%20assistance%20with%20sizing%20or%20an%20order.`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat with AVEZQARIO on WhatsApp"
            className="no-print fixed bottom-5 right-5 z-30 w-12 h-12 rounded-full bg-[#111111] text-[#F4F1EA] flex items-center justify-center shadow-lg hover:bg-[#2a2a2a] transition-colors"
          >
            <MessageCircle className="w-5 h-5" />
          </a>
        )}

        {/* Toast Notifications */}
        <div
          aria-live="polite"
          className="no-print fixed bottom-6 left-5 z-50 flex flex-col gap-2 max-w-xs pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`px-4 py-3 text-xs font-medium shadow-md border ${
                toast.type === 'error'
                  ? 'bg-[#9E2A2B] text-[#F4F1EA] border-[#7F1D1D]'
                  : 'bg-[#111111] text-[#F4F1EA] border-[#262626]'
              }`}
            >
              {toast.message}
            </div>
          ))}
        </div>
      </div>
    </ErrorBoundary>
  );
}
