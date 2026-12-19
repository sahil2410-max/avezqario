import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Copy,
  CreditCard,
  Download,
  FileText,
  Gauge,
  Globe,
  Home,
  Image,
  Inbox,
  LogOut,
  Menu,
  Percent,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  SIZES,
  type AnalyticsSession,
  type Category,
  type DiscountCode,
  type GlobalSellingConfig,
  type InventoryLog,
  type NavigationConfig,
  type NavigationItem,
  type OrderItemRecord,
  type OrderRecord,
  type OrderStatus,
  type PaymentStatus,
  type PdpFaqConfig,
  type PdpFaqItem,
  type PdpFaqStyleSettings,
  type Product,
  type ProductReview,
  type ReviewContact,
  type SiteSettings,
  type SizeCode,
  type Subscriber,
  type UserProfile,
} from '../types';
import { DEFAULT_SITE_SETTINGS } from '../data/defaultSettings';
import {
  downloadCsvFile,
  formatINR,
  formatOrderStatusLabel,
  getDateRangeBounds,
  getTotalStock,
  isWithinDateRange,
  ORDER_STATUS_LIST,
  slugify,
  type DateRangePreset,
} from '../utils/commerce';
import {
  COUNTRY_META,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
} from '../utils/globalSelling';
import { SafeImage } from './SafeImage';
import { ProductEditor } from './admin/ProductEditor';
import { CollectionEditor } from './admin/CollectionEditor';
import { OrderDetailModal } from './admin/OrderDetailModal';
import { CustomerDetailDrawer } from './admin/CustomerDetailDrawer';
import { AnalyticsView } from './admin/AnalyticsView';
import { ReportsView } from './admin/ReportsView';
import { PaymentMethodsView } from './admin/PaymentMethodsView';
import { SettingsView, type SettingsTab } from './admin/SettingsView';
import { AiToolsView } from './admin/AiToolsView';
import { ReviewsManagerView } from './admin/ReviewsManagerView';
import { PdpFaqManagerView } from './admin/PdpFaqManagerView';
import { GlobalSellingView } from './admin/GlobalSellingView';
import { InternationalPricingView } from './admin/InternationalPricingView';

interface AdminDashboardViewProps {
  isAdmin: boolean;
  products: Product[];
  categories: Category[];
  orders: OrderRecord[];
  customers: UserProfile[];
  subscribers: Subscriber[];
  discounts: DiscountCode[];
  sessions: AnalyticsSession[];
  inventoryLogs: InventoryLog[];
  reviews: ProductReview[];
  reviewContacts: Record<string, ReviewContact>;
  siteSettings: SiteSettings;
  navigationConfig: NavigationConfig;
  pdpFaqConfig: PdpFaqConfig;
  globalConfig?: GlobalSellingConfig;
  onSaveProduct: (product: Product, isNew: boolean) => Promise<void>;
  onSaveProductsBatch?: (updatedProducts: Product[]) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onSaveCategory: (cat: Category) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onUpdateOrder: (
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
  ) => Promise<void>;
  onRetryOrderEmail: (order: OrderRecord, items: OrderItemRecord[]) => Promise<void>;
  onLoadOrderItems: (orderId: string) => Promise<OrderItemRecord[]>;
  onAdjustStock: (productId: string, size: SizeCode, delta: number, reason: string) => Promise<void>;
  onRefreshAnalytics: () => void;
  onAddSubscriber: (email: string, name?: string) => Promise<'created' | 'exists'>;
  onDeleteSubscriber: (id: string) => Promise<void>;
  onSaveDiscount: (discount: DiscountCode) => Promise<void>;
  onDeleteDiscount: (id: string) => Promise<void>;
  onModerateReview: (
    reviewId: string,
    patch: {
      status?: 'published' | 'hidden';
      verifiedBuyer?: boolean;
      adminReply?: string;
    },
  ) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
  onSaveSiteSettings: (settings: SiteSettings) => Promise<void>;
  onSaveNavigation: (
    nextItems: NavigationItem[],
    mode: 'draft' | 'published',
  ) => Promise<void>;
  onSavePdpFaq: (
    next: {
      enabled: boolean;
      items: PdpFaqItem[];
      style: PdpFaqStyleSettings;
    },
    mode: 'draft' | 'published',
  ) => Promise<void>;
  onSaveGlobalConfig?: (next: GlobalSellingConfig) => Promise<void>;
  onSeedCatalog: () => Promise<void>;
  onExitToStore: () => void;
  onAdminLogout: () => Promise<void>;
  firestoreAdminLinked?: boolean;
  adminEmail?: string | null;
  onLinkGoogleAdmin?: () => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type AdminSection =
  | 'home'
  | 'orders'
  | 'products'
  | 'collections'
  | 'inventory'
  | 'pdp-faq'
  | 'international-pricing'
  | 'customers'
  | 'segments'
  | 'growth'
  | 'discounts'
  | 'content'
  | 'markets'
  | 'analytics'
  | 'reports'
  | 'live-view'
  | 'payments'
  | 'online-store'
  | 'ai-tools'
  | 'reviews'
  | 'settings';

const ORDER_STATUSES: OrderStatus[] = ORDER_STATUS_LIST;

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function AdminDashboardView({
  isAdmin,
  products,
  categories,
  orders,
  customers,
  subscribers,
  discounts,
  sessions,
  inventoryLogs,
  reviews,
  reviewContacts,
  siteSettings,
  navigationConfig,
  pdpFaqConfig,
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onSaveProduct,
  onSaveProductsBatch,
  onDeleteProduct,
  onSaveCategory,
  onDeleteCategory,
  onUpdateOrderStatus,
  onUpdateOrder,
  onRetryOrderEmail,
  onLoadOrderItems,
  onAdjustStock,
  onRefreshAnalytics,
  onAddSubscriber,
  onDeleteSubscriber,
  onSaveDiscount,
  onDeleteDiscount,
  onModerateReview,
  onDeleteReview,
  onSaveSiteSettings,
  onSaveNavigation,
  onSavePdpFaq,
  onSaveGlobalConfig,
  onSeedCatalog,
  onExitToStore,
  onAdminLogout,
  firestoreAdminLinked = true,
  adminEmail,
  onLinkGoogleAdmin,
  onToast,
}: AdminDashboardViewProps) {
  const [section, setSection] = useState<AdminSection>('home');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  // Nested full-page Shopify editors
  const [editingProduct, setEditingProduct] = useState<Product | null | 'new'>(null);
  const [editingCollection, setEditingCollection] = useState<Category | null | 'new'>(null);

  // Order detail modal & Customer drawer
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [activeOrderItems, setActiveOrderItems] = useState<OrderItemRecord[]>([]);
  const [loadingOrderItems, setLoadingOrderItems] = useState(false);
  const [activeCustomer, setActiveCustomer] = useState<UserProfile | null>(null);

  // List filters
  const [productQuery, setProductQuery] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState<'all' | 'active' | 'draft'>('all');
  const [collectionQuery, setCollectionQuery] = useState('');
  const [orderQuery, setOrderQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [orderDatePreset, setOrderDatePreset] = useState<DateRangePreset>('all');
  const [orderMarketFilter, setOrderMarketFilter] = useState<'all' | 'domestic' | 'international'>('all');
  const [customerQuery, setCustomerQuery] = useState('');
  const [memberQuery, setMemberQuery] = useState('');

  const openOrderModal = async (order: OrderRecord) => {
    setActiveOrderId(order.id);
    setActiveOrderItems([]);
    setLoadingOrderItems(true);
    try {
      const loaded = await onLoadOrderItems(order.id);
      setActiveOrderItems(loaded);
    } finally {
      setLoadingOrderItems(false);
    }
  };

  const activeOrder = useMemo(
    () => (activeOrderId ? orders.find((o) => o.id === activeOrderId) || null : null),
    [orders, activeOrderId],
  );

  // Inner circle manual add
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  // Discount create form
  const [showDiscountForm, setShowDiscountForm] = useState(false);
  const [discCode, setDiscCode] = useState('');
  const [discTitle, setDiscTitle] = useState('');
  const [discType, setDiscType] = useState<'percentage' | 'fixed'>('percentage');
  const [discValue, setDiscValue] = useState('10');
  const [discMinOrder, setDiscMinOrder] = useState('1999');

  // Storefront settings draft
  const [draft, setDraft] = useState<SiteSettings>(siteSettings);
  const [marqueeText, setMarqueeText] = useState(siteSettings.marqueePhrases.join('\n'));
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setDraft(siteSettings);
    setMarqueeText(siteSettings.marqueePhrases.join('\n'));
  }, [siteSettings]);

  const metrics = useMemo(() => {
    const totalUnits = products.reduce((sum, p) => sum + getTotalStock(p), 0);
    const activeProducts = products.filter((p) => (p.status || 'active') === 'active').length;
    const lowStock = products.filter((p) => getTotalStock(p) <= 10);
    const nonCancelled = orders.filter((o) => o.orderStatus !== 'cancelled');
    const revenue = nonCancelled.reduce((sum, o) => sum + (o.inrTotalAmount ?? o.totalAmount), 0);
    const aov = nonCancelled.length > 0 ? revenue / nonCancelled.length : 0;
    const inventoryValue = products.reduce(
      (sum, p) => sum + (p.salePrice || p.regularPrice) * getTotalStock(p),
      0,
    );
    const avgPrice =
      products.length > 0
        ? products.reduce((sum, p) => sum + (p.salePrice || p.regularPrice), 0) / products.length
        : 0;
    return {
      totalUnits,
      activeProducts,
      lowStock,
      revenue,
      aov,
      inventoryValue,
      avgPrice,
    };
  }, [products, orders]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const st = p.status || 'active';
      if (productStatusFilter !== 'all' && st !== productStatusFilter) return false;
      const q = (productQuery || globalSearch).trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        (p.vendor || 'AVEZQARIO').toLowerCase().includes(q)
      );
    });
  }, [products, productQuery, productStatusFilter, globalSearch]);

  const filteredCollections = useMemo(() => {
    const q = (collectionQuery || globalSearch).trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) => c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q),
    );
  }, [categories, collectionQuery, globalSearch]);

  const filteredOrders = useMemo(() => {
    const bounds = getDateRangeBounds(orderDatePreset);
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.orderStatus !== orderStatusFilter) return false;
      const isIntl = Boolean(
        o.isInternational ||
          (o.currency && o.currency !== 'INR') ||
          (o.shippingCountry && o.shippingCountry !== 'IN'),
      );
      if (orderMarketFilter === 'domestic' && isIntl) return false;
      if (orderMarketFilter === 'international' && !isIntl) return false;
      if (!isWithinDateRange(o.createdAt, bounds)) return false;
      const q = orderQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        o.shippingAddress.city.toLowerCase().includes(q) ||
        (o.shippingCountryName || '').toLowerCase().includes(q) ||
        (o.currency || '').toLowerCase().includes(q)
      );
    });
  }, [orders, orderQuery, orderStatusFilter, orderDatePreset, orderMarketFilter]);

  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q),
    );
  }, [customers, customerQuery]);

  const filteredSubscribers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter(
      (s) =>
        s.email.toLowerCase().includes(q) ||
        (s.name || '').toLowerCase().includes(q) ||
        (s.source || '').toLowerCase().includes(q),
    );
  }, [subscribers, memberQuery]);

  if (!isAdmin) {
    return null;
  }

  const selectSection = (next: AdminSection) => {
    setSection(next);
    setEditingProduct(null);
    setEditingCollection(null);
    setMobileNavOpen(false);
  };

  const handleManualMemberSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newMemberEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      onToast('Please enter a valid email address.', 'error');
      return;
    }
    setAddingMember(true);
    try {
      const result = await onAddSubscriber(cleaned, newMemberName.trim() || undefined);
      if (result === 'exists') {
        onToast('That email is already in the Inner Circle.', 'info');
      } else {
        setNewMemberEmail('');
        setNewMemberName('');
      }
    } finally {
      setAddingMember(false);
    }
  };

  const handleCopyEmails = async () => {
    if (subscribers.length === 0) return;
    try {
      await navigator.clipboard.writeText(subscribers.map((s) => s.email).join(', '));
      onToast(`Copied ${subscribers.length} email(s).`, 'success');
    } catch {
      onToast('Could not copy automatically. Use Export CSV.', 'error');
    }
  };

  const handleExportCsv = () => {
    if (subscribers.length === 0) return;
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ['Email', 'Name', 'Source', 'Status', 'Joined Date'],
      ...subscribers.map((s) => [
        s.email,
        s.name || '',
        s.source || 'inner-circle',
        s.status || 'active',
        formatDate(s.createdAt),
      ]),
    ];
    const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `avezqario-members-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Exported members CSV.', 'success');
  };

  const handleDiscountSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const code = discCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const val = Number(discValue);
    const minOrd = Math.max(0, Number(discMinOrder) || 0);
    if (code.length < 2 || !Number.isFinite(val) || val <= 0) {
      onToast('Enter a valid promo code and discount value.', 'error');
      return;
    }
    if (discType === 'percentage' && val > 90) {
      onToast('Percentage discount cannot exceed 90%.', 'error');
      return;
    }
    await onSaveDiscount({
      id: `disc-${slugify(code)}`,
      code,
      title: discTitle.trim() || `${discType === 'percentage' ? `${val}% off` : `₹${val} off`} orders`,
      type: discType,
      value: val,
      minOrderAmount: minOrd,
      active: true,
      usageCount: 0,
    });
    setDiscCode('');
    setDiscTitle('');
    setDiscValue('10');
    setDiscMinOrder('1999');
    setShowDiscountForm(false);
  };

  const handleSaveSettingsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const phrases = marqueeText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 12);
    if (phrases.length === 0) {
      onToast('Add at least one marquee phrase.', 'error');
      return;
    }
    setSavingSettings(true);
    try {
      await onSaveSiteSettings({
        ...draft,
        freeShippingThreshold: Math.max(0, Number(draft.freeShippingThreshold) || 0),
        marqueePhrases: phrases,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetSettings = () => {
    setDraft(DEFAULT_SITE_SETTINGS);
    setMarqueeText(DEFAULT_SITE_SETTINGS.marqueePhrases.join('\n'));
    onToast('Draft reset to defaults. Click Save to publish.', 'info');
  };

  const productsSubActive =
    section === 'products' ||
    section === 'collections' ||
    section === 'inventory' ||
    section === 'pdp-faq' ||
    section === 'international-pricing';
  const customersSubActive = section === 'customers' || section === 'segments';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#111111] text-[#E6E3DC]">
      {/* Brand / Search */}
      <div className="p-3.5 space-y-3 border-b border-[#232323]">
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => selectSection('home')}
            className="font-display text-sm font-bold tracking-[0.2em] text-white"
          >
            AVEZQARIO
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 text-[#A1A1AA] hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#8A8A8E] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={globalSearch}
            onChange={(e) => {
              setGlobalSearch(e.target.value);
              if (e.target.value.trim() && section !== 'products' && section !== 'collections') {
                setSection('products');
              }
            }}
            placeholder="Search"
            className="w-full h-8 pl-8 pr-10 rounded-lg bg-[#222222] border border-[#2E2E2E] text-xs text-white placeholder:text-[#8A8A8E] outline-none focus:border-[#B5A58D]"
          />
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-[#77777C] px-1 rounded bg-[#1A1A1A]">
            ⌘K
          </span>
        </div>
      </div>

      {/* Main Nav */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5 text-[13px] font-medium">
        <NavButton icon={Home} label="Home" active={section === 'home'} onClick={() => selectSection('home')} />
        <NavButton icon={Inbox} label="Orders" badge={orders.length || undefined} active={section === 'orders'} onClick={() => selectSection('orders')} />

        {/* Products Group */}
        <NavButton
          icon={Tag}
          label="Products"
          active={section === 'products' && !editingProduct}
          onClick={() => selectSection('products')}
        />
        {productsSubActive && (
          <div className="pl-7 pr-1 py-0.5 space-y-0.5">
            <SubNavButton label="Collections" active={section === 'collections'} onClick={() => selectSection('collections')} />
            <SubNavButton label="Inventory" active={section === 'inventory'} onClick={() => selectSection('inventory')} />
            <SubNavButton label="International Pricing" active={section === 'international-pricing'} onClick={() => selectSection('international-pricing')} />
            <SubNavButton label="Product FAQ / Accordion" active={section === 'pdp-faq'} onClick={() => selectSection('pdp-faq')} />
          </div>
        )}

        {/* Customers Group */}
        <NavButton
          icon={Users}
          label="Customers"
          active={section === 'customers'}
          onClick={() => selectSection('customers')}
        />
        {customersSubActive && (
          <div className="pl-7 pr-1 py-0.5 space-y-0.5">
            <SubNavButton
              label={`Segments (${subscribers.length})`}
              active={section === 'segments'}
              onClick={() => selectSection('segments')}
            />
          </div>
        )}

        <NavButton icon={Gauge} label="Growth" active={section === 'growth'} onClick={() => selectSection('growth')} />
        <NavButton icon={Percent} label="Discounts" active={section === 'discounts'} onClick={() => selectSection('discounts')} />
        <NavButton icon={Image} label="Content" active={section === 'content'} onClick={() => selectSection('content')} />
        <NavButton icon={Globe} label="Markets" active={section === 'markets'} onClick={() => selectSection('markets')} />
        <NavButton icon={BarChart3} label="Analytics" active={section === 'analytics'} onClick={() => selectSection('analytics')} />
        {(section === 'analytics' || section === 'reports' || section === 'live-view') && (
          <div className="pl-7 pr-1 py-0.5 space-y-0.5">
            <SubNavButton label="Reports" active={section === 'reports'} onClick={() => selectSection('reports')} />
            <SubNavButton label="Live View" active={section === 'live-view'} onClick={() => selectSection('live-view')} />
          </div>
        )}
        <NavButton icon={CreditCard} label="Payment Methods" active={section === 'payments'} onClick={() => selectSection('payments')} />

        <div className="pt-3.5 pb-1 px-2.5 text-[11px] font-medium text-[#7E7E83]">
          Sales channels
        </div>
        <NavButton
          icon={Store}
          label="Online Store"
          active={section === 'online-store'}
          onClick={() => selectSection('online-store')}
        />

        <div className="pt-3.5 pb-1 px-2.5 text-[11px] font-medium text-[#7E7E83]">
          Apps
        </div>
        <NavButton
          icon={Sparkles}
          label="AI Tools"
          active={section === 'ai-tools'}
          onClick={() => selectSection('ai-tools')}
        />
        <NavButton
          icon={Star}
          label="Reviews"
          badge={reviews.length}
          active={section === 'reviews'}
          onClick={() => selectSection('reviews')}
        />
      </nav>

      {/* Footer Navigation */}
      <div className="p-2.5 border-t border-[#232323] space-y-1 bg-[#0E0E0E]">
        <NavButton
          icon={Settings}
          label="Website Settings"
          active={section === 'settings'}
          onClick={() => {
            setSettingsTab('general');
            selectSection('settings');
          }}
        />
        <button
          type="button"
          onClick={onExitToStore}
          className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-[#B5A58D] hover:bg-[#1E1E1E] hover:text-white transition-colors"
        >
          <span className="flex items-center gap-2 font-medium">
            <span className="w-5 h-5 rounded bg-[#B5A58D] text-[#111111] font-bold text-[10px] flex items-center justify-center">
              AZ
            </span>
            View Storefront
          </span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onAdminLogout}
          className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-[#E8B4B4] hover:bg-[#291717] hover:text-white transition-colors"
        >
          <span className="flex items-center gap-2 font-medium">
            <LogOut className="w-3.5 h-3.5" />
            Admin Sign Out
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F2EE] text-[#1F1F1F]">
      {/* Desktop Obsidian Sidebar */}
      <aside className="hidden lg:block w-[240px] shrink-0 sticky top-0 h-screen border-r border-[#1F1F1F]">
        {SidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[260px] h-full shadow-2xl">{SidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setMobileNavOpen(false)}
            className="flex-1 bg-black/50"
          />
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar (Mobile menu + Quick Store Link) */}
        <div className="h-14 px-4 md:px-8 border-b border-[#E3DDD2] bg-[#FAF9F6] flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-[#D4CEC2] text-[#111111]"
              aria-label="Open admin menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <p className="text-xs font-medium text-[#666666] capitalize truncate">
              {section.replace('-', ' ')}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onSeedCatalog}
              className="hidden sm:inline-flex items-center justify-center h-8 px-3 rounded-lg border border-[#D4CEC2] bg-white text-[11px] font-medium text-[#333333] hover:bg-[#F1EFE9] whitespace-nowrap"
            >
              Sync Catalog
            </button>
            <button
              type="button"
              onClick={onExitToStore}
              className="h-8 px-3 rounded-lg bg-[#111111] text-[#F4F1EA] text-[11px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#2a2a2a] whitespace-nowrap"
            >
              <span>View Store</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onAdminLogout}
              className="h-8 px-3 rounded-lg border border-[#D4CEC2] bg-white text-[11px] font-medium text-[#9E2A2B] inline-flex items-center gap-1.5 hover:bg-[#FEF2F2] whitespace-nowrap"
            >
              <LogOut className="w-3 h-3" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Workspace Content Area */}
        <div className="p-4 sm:p-6 max-w-[1360px] w-full mx-auto flex-1 min-w-0">
          {!firestoreAdminLinked && onLinkGoogleAdmin && (
            <div className="mb-5 rounded-xl border border-[#E5B885] bg-[#FFF8EB] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#7A4B11]">
              <div>
                <span className="font-semibold text-[#5E380B]">
                  Authenticated as {adminEmail || 'Administrator'}.
                </span>{' '}
                Connect your Google admin account to enable live Firestore database sync & writes.
              </div>
              <button
                type="button"
                onClick={onLinkGoogleAdmin}
                className="px-3.5 py-1.5 rounded-lg bg-[#111111] text-[#F4F1EA] font-medium hover:bg-[#2a2a2a]"
              >
                Connect Google Admin Sync
              </button>
            </div>
          )}
          {/* NESTED PRODUCT EDITOR */}
          {editingProduct !== null && (
            <ProductEditor
              product={editingProduct === 'new' ? null : editingProduct}
              categories={categories}
              globalConfig={globalConfig}
              onSave={onSaveProduct}
              onDelete={onDeleteProduct}
              onCancel={() => setEditingProduct(null)}
              onToast={onToast}
            />
          )}

          {/* NESTED COLLECTION EDITOR */}
          {editingProduct === null && editingCollection !== null && (
            <CollectionEditor
              category={editingCollection === 'new' ? null : editingCollection}
              products={products}
              onSave={onSaveCategory}
              onDelete={onDeleteCategory}
              onSelectProduct={(p) => {
                setEditingCollection(null);
                setSection('products');
                setEditingProduct(p);
              }}
              onCancel={() => setEditingCollection(null)}
              onToast={onToast}
            />
          )}

          {/* REGULAR SECTION VIEWS */}
          {editingProduct === null && editingCollection === null && (
            <>
              {/* HOME */}
              {section === 'home' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-semibold text-[#111111]">
                        Welcome back, AVEZQARIO
                      </h1>
                      <p className="text-xs text-[#666666] mt-0.5">
                        Here is what is happening across your storefront today.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSection('products');
                        setEditingProduct('new');
                      }}
                      className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add product
                    </button>
                  </div>

                  {/* Metric Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'Total Sales', value: formatINR(metrics.revenue), note: `${orders.length} orders` },
                      { label: 'Active Products', value: String(metrics.activeProducts), note: `${metrics.totalUnits} units in stock` },
                      { label: 'Inner Circle Emails', value: String(subscribers.length), note: 'Live subscribers' },
                      { label: 'Avg. Order Value', value: formatINR(metrics.aov), note: `${discounts.filter((d) => d.active).length} active promos` },
                    ].map((card) => (
                      <div key={card.label} className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                        <p className="text-xs text-[#666666]">{card.label}</p>
                        <p className="font-display text-2xl font-semibold text-[#111111] mt-1 tabular-nums">
                          {card.value}
                        </p>
                        <p className="text-[11px] text-[#8A857C] mt-1">{card.note}</p>
                      </div>
                    ))}
                  </div>

                  <div className="grid lg:grid-cols-3 gap-5">
                    <div className="lg:col-span-2 bg-white border border-[#E3DDD2] rounded-xl p-5">
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="text-sm font-semibold text-[#111111]">Latest Inner Circle Signups</h2>
                        <button
                          type="button"
                          onClick={() => setSection('segments')}
                          className="text-xs underline underline-offset-4 text-[#444444]"
                        >
                          View Segments
                        </button>
                      </div>
                      {subscribers.length === 0 ? (
                        <p className="text-xs text-[#666666] py-6">
                          New newsletter emails will appear here automatically.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#EFECE4]">
                          {subscribers.slice(0, 5).map((sub) => (
                            <div key={sub.id} className="py-3 flex items-center justify-between text-sm">
                              <div>
                                <p className="font-medium text-[#111111]">{sub.email}</p>
                                <p className="text-[11px] text-[#777777]">{sub.source || 'inner-circle'}</p>
                              </div>
                              <span className="text-xs text-[#777777]">{formatDate(sub.createdAt)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-[#161616] text-[#F4F1EA] rounded-xl p-5 flex flex-col justify-between gap-5">
                      <div>
                        <p className="text-[10px] tracking-[0.2em] text-[#B5A58D] uppercase mb-2">
                          Quick Access
                        </p>
                        <h2 className="font-display text-lg font-semibold mb-1.5">Customize Storefront</h2>
                        <p className="text-xs text-[#B8B4AC] leading-relaxed">
                          Update hero banners, announcement bar, story copy, newsletter messaging, and social links live.
                        </p>
                      </div>
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => setSection('ai-tools')}
                          className="w-full py-2.5 rounded-lg bg-[#B5A58D] text-[#111111] text-xs font-semibold hover:bg-[#F4F1EA] transition-colors inline-flex items-center justify-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Open AI Tools &amp; SEO Engine
                        </button>
                        <button
                          type="button"
                          onClick={() => setSection('online-store')}
                          className="w-full py-2.5 rounded-lg bg-[#F4F1EA] text-[#111111] text-xs font-semibold hover:bg-[#B5A58D] transition-colors"
                        >
                          Open Online Store Editor
                        </button>
                        <button
                          type="button"
                          onClick={() => setSection('discounts')}
                          className="w-full py-2.5 rounded-lg border border-[#333333] text-xs font-medium text-white hover:border-[#B5A58D]"
                        >
                          Create Discount Code
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* PRODUCTS LIST (like Screenshot 2) */}
              {section === 'products' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="font-display text-2xl font-semibold text-[#111111]">Products</h1>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectSection('international-pricing')}
                        className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-[#111111] text-xs font-medium hover:bg-[#F1EFE9]"
                      >
                        International Pricing
                      </button>
                      <button
                        type="button"
                        onClick={() => selectSection('pdp-faq')}
                        className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-[#111111] text-xs font-medium hover:bg-[#F1EFE9]"
                      >
                        Product FAQ / Accordion Settings
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingProduct('new')}
                        className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add product
                      </button>
                    </div>
                  </div>

                  {/* Top Analytics Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E3DDD2] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#EAE6DE]">
                    <div className="p-4">
                      <p className="text-xs text-[#666666]">Active catalog pieces</p>
                      <p className="text-lg font-semibold text-[#111111] mt-0.5 tabular-nums">
                        {metrics.activeProducts} / {products.length}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#666666]">Total inventory value</p>
                      <p className="text-lg font-semibold text-[#111111] mt-0.5 tabular-nums">
                        {formatINR(metrics.inventoryValue)}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#666666]">Average selling price</p>
                      <p className="text-lg font-semibold text-[#111111] mt-0.5 tabular-nums">
                        {formatINR(metrics.avgPrice)}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    {/* Search & Filter Row */}
                    <div className="p-3 border-b border-[#EAE6DE] flex flex-col sm:flex-row gap-2.5">
                      <div className="flex gap-1.5">
                        {(['all', 'active', 'draft'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setProductStatusFilter(st)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${
                              productStatusFilter === st
                                ? 'bg-[#EFECE4] text-[#111111]'
                                : 'text-[#666666] hover:bg-[#FAF9F6]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={productQuery}
                          onChange={(e) => setProductQuery(e.target.value)}
                          placeholder="Search and filter products..."
                          className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#DDD7CB] bg-[#FAF9F6] text-xs outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left border-collapse tabular-nums">
                        <thead>
                          <tr className="border-b border-[#EAE6DE] text-xs font-medium text-[#666666] bg-[#FAF9F6]">
                            <th className="py-3 px-4">Product</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4">Inventory</th>
                            <th className="py-3 px-4">Category</th>
                            <th className="py-3 px-4">Product type</th>
                            <th className="py-3 px-4">Vendor</th>
                            <th className="py-3 px-4 text-right">Price</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredProducts.map((p) => {
                            const stock = getTotalStock(p);
                            const st = p.status || 'active';
                            return (
                              <tr
                                key={p.id}
                                onClick={() => setEditingProduct(p)}
                                className="border-b border-[#F0ECE4] hover:bg-[#FAF9F6] cursor-pointer transition-colors"
                              >
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-11 rounded-md border border-[#E3DDD2] overflow-hidden bg-[#EAE5DB] shrink-0">
                                      <SafeImage
                                        src={p.images[0] || ''}
                                        alt={p.name}
                                        fallbackTitle="AVZ"
                                        className="w-full h-full object-cover object-top"
                                      />
                                    </div>
                                    <span className="font-medium text-[#111111]">{p.name}</span>
                                  </div>
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${
                                      st === 'active'
                                        ? 'bg-[#DCFCE7] text-[#166534]'
                                        : 'bg-[#F3F4F6] text-[#4B5563]'
                                    }`}
                                  >
                                    {st}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-xs">
                                  <span className={stock === 0 ? 'text-[#9E2A2B] font-medium' : 'text-[#444444]'}>
                                    {stock} in stock for {p.sizes.length} sizes
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-xs text-[#555555]">{p.categoryName}</td>
                                <td className="py-3 px-4 text-xs text-[#555555]">{p.productType || 'Streetwear'}</td>
                                <td className="py-3 px-4 text-xs text-[#555555]">{p.vendor || 'AVEZQARIO'}</td>
                                <td className="py-3 px-4 text-right font-medium text-[#111111]">
                                  {formatINR(p.salePrice || p.regularPrice)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* PRODUCT FAQ / ACCORDION SETTINGS */}
              {section === 'pdp-faq' && (
                <PdpFaqManagerView
                  config={pdpFaqConfig}
                  products={products}
                  onSavePdpFaq={onSavePdpFaq}
                  onSaveProduct={onSaveProduct}
                  onToast={onToast}
                />
              )}

              {/* COUNTRY-WISE INTERNATIONAL PRICING */}
              {section === 'international-pricing' && (
                <InternationalPricingView
                  products={products}
                  globalConfig={globalConfig}
                  onSaveProductsBatch={
                    onSaveProductsBatch ||
                    (async (updatedProducts) => {
                      for (const prod of updatedProducts) {
                        await onSaveProduct(prod, false);
                      }
                    })
                  }
                  onSaveGlobalConfig={
                    onSaveGlobalConfig ||
                    (async () => {
                      onToast('Global selling config handler unavailable.', 'error');
                    })
                  }
                  onEditProduct={(prod) => setEditingProduct(prod)}
                  onToast={onToast}
                />
              )}

              {/* COLLECTIONS LIST (like Screenshot 3) */}
              {section === 'collections' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="font-display text-2xl font-semibold text-[#111111]">Collections</h1>
                    <button
                      type="button"
                      onClick={() => setEditingCollection('new')}
                      className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Create collection
                    </button>
                  </div>

                  <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="p-3 border-b border-[#EAE6DE]">
                      <div className="relative max-w-md">
                        <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={collectionQuery}
                          onChange={(e) => setCollectionQuery(e.target.value)}
                          placeholder="Search collections..."
                          className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#DDD7CB] bg-[#FAF9F6] text-xs outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#EAE6DE] text-xs font-medium text-[#666666] bg-[#FAF9F6]">
                            <th className="py-3 px-4">Title</th>
                            <th className="py-3 px-4 text-right">Products</th>
                            <th className="py-3 px-4">Conditions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredCollections.map((cat) => {
                            const items = products.filter((p) => p.categoryId === cat.id);
                            return (
                              <tr
                                key={cat.id}
                                onClick={() => setEditingCollection(cat)}
                                className="border-b border-[#F0ECE4] hover:bg-[#FAF9F6] cursor-pointer transition-colors"
                              >
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-md border border-[#E3DDD2] overflow-hidden bg-[#EAE5DB] shrink-0">
                                      <SafeImage
                                        src={cat.image || items[0]?.images[0] || ''}
                                        alt={cat.name}
                                        fallbackTitle="AVZ"
                                        className="w-full h-full object-cover object-top"
                                      />
                                    </div>
                                    <span className="font-medium text-[#111111]">{cat.name}</span>
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-right tabular-nums font-medium">
                                  {items.length}
                                </td>
                                <td className="py-3 px-4 text-xs text-[#666666]">
                                  {cat.conditionText || `Category is equal to ${cat.name}`}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* INVENTORY MATRIX + ADJUSTMENT HISTORY */}
              {section === 'inventory' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-semibold text-[#111111]">Inventory</h1>
                      <p className="text-xs text-[#666666] mt-0.5">
                        Size-wise stock levels, low-stock alerts, and audit log. Click +/- to adjust stock.
                      </p>
                    </div>
                    <div className="flex gap-2 text-xs tabular-nums">
                      <span className="px-3 py-1.5 rounded-lg bg-[#FEF3C7] text-[#92400E] font-medium">
                        Low Stock: {metrics.lowStock.length}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg bg-[#FEE2E2] text-[#991B1B] font-medium">
                        Out of Stock: {products.filter((p) => getTotalStock(p) === 0).length}
                      </span>
                    </div>
                  </div>
                  <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-sm text-left border-collapse tabular-nums">
                      <thead>
                        <tr className="border-b border-[#EAE6DE] text-xs font-medium text-[#666666] bg-[#FAF9F6]">
                          <th className="py-3 px-4">Product</th>
                          <th className="py-3 px-4">SKU</th>
                          {SIZES.map((sz) => (
                            <th key={sz} className="py-3 px-2 text-center">
                              {sz}
                            </th>
                          ))}
                          <th className="py-3 px-4 text-right">Total</th>
                          <th className="py-3 px-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {products.map((p) => {
                          const total = getTotalStock(p);
                          const lowThreshold = siteSettings.notifications?.lowStockThreshold ?? 5;
                          return (
                            <tr key={p.id} className="border-b border-[#F0ECE4] hover:bg-[#FAF9F6]">
                              <td
                                onClick={() => setEditingProduct(p)}
                                className="py-3 px-4 font-medium text-[#111111] cursor-pointer hover:underline"
                              >
                                {p.name}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-[#666666]">{p.sku}</td>
                              {SIZES.map((sz) => {
                                const qty = p.inventory[sz] ?? 0;
                                return (
                                  <td key={sz} className="py-2 px-1 text-center text-xs">
                                    <div className="inline-flex items-center gap-1 border border-[#E3DDD2] rounded-md px-1 py-0.5 bg-white">
                                      <button
                                        type="button"
                                        aria-label={`Decrease ${p.name} ${sz}`}
                                        onClick={() => onAdjustStock(p.id, sz, -1, 'Manual admin decrement')}
                                        className="w-4 h-4 rounded hover:bg-[#EFECE4] text-[#555555]"
                                      >
                                        −
                                      </button>
                                      <span className="w-5 text-center font-medium">{qty}</span>
                                      <button
                                        type="button"
                                        aria-label={`Increase ${p.name} ${sz}`}
                                        onClick={() => onAdjustStock(p.id, sz, 1, 'Manual admin restock')}
                                        className="w-4 h-4 rounded hover:bg-[#EFECE4] text-[#555555]"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </td>
                                );
                              })}
                              <td className="py-3 px-4 text-right font-semibold">{total}</td>
                              <td className="py-3 px-4 text-right">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                    total === 0
                                      ? 'bg-[#FEE2E2] text-[#991B1B]'
                                      : total <= lowThreshold
                                        ? 'bg-[#FEF3C7] text-[#92400E]'
                                        : 'bg-[#DCFCE7] text-[#166534]'
                                  }`}
                                >
                                  {total === 0 ? 'Out of stock' : total <= lowThreshold ? 'Low stock' : 'In stock'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Stock Adjustment History */}
                  <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#EAE6DE] font-semibold text-sm text-[#111111]">
                      Stock Adjustment History
                    </div>
                    {inventoryLogs.length === 0 ? (
                      <p className="text-xs text-[#666666] py-8 text-center">
                        Stock adjustments made above will be logged here automatically.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left border-collapse tabular-nums">
                          <thead>
                            <tr className="border-b border-[#EAE6DE] bg-[#FAF9F6] text-[#666666]">
                              <th className="py-2.5 px-4">Date</th>
                              <th className="py-2.5 px-4">Product</th>
                              <th className="py-2.5 px-4">Size</th>
                              <th className="py-2.5 px-4 text-right">Change</th>
                              <th className="py-2.5 px-4">Reason</th>
                              <th className="py-2.5 px-4">By</th>
                            </tr>
                          </thead>
                          <tbody>
                            {inventoryLogs.slice(0, 30).map((log) => (
                              <tr key={log.id} className="border-b border-[#F0ECE4]">
                                <td className="py-2.5 px-4 text-[#666666]">{formatDate(log.createdAt)}</td>
                                <td className="py-2.5 px-4 font-medium text-[#111111]">{log.productName}</td>
                                <td className="py-2.5 px-4 font-mono">{log.size}</td>
                                <td
                                  className={`py-2.5 px-4 text-right font-semibold ${
                                    log.delta >= 0 ? 'text-[#166534]' : 'text-[#991B1B]'
                                  }`}
                                >
                                  {log.delta >= 0 ? `+${log.delta}` : log.delta} ({log.previousQty} → {log.newQty})
                                </td>
                                <td className="py-2.5 px-4 text-[#555555]">{log.reason}</td>
                                <td className="py-2.5 px-4 text-[#666666]">{log.actorEmail}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ORDERS */}
              {section === 'orders' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-semibold text-[#111111]">Orders</h1>
                      <p className="text-xs text-[#666666] mt-0.5">
                        Click any order to view full details, update tracking, retry confirmation email, or print its invoice.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={filteredOrders.length === 0}
                      onClick={() => {
                        downloadCsvFile(
                          `avezqario-orders-${new Date().toISOString().slice(0, 10)}.csv`,
                          ['Order #', 'Date', 'Customer', 'Email', 'Phone', 'Country', 'City', 'Currency', 'Subtotal', 'Shipping', 'Total', 'Total (INR Base)', 'Payment Method', 'Payment Status', 'Order Status'],
                          filteredOrders.map((o) => [
                            o.orderNumber,
                            (o.createdAt || '').slice(0, 10),
                            o.customerName,
                            o.customerEmail,
                            o.customerPhone,
                            o.shippingCountry || o.shippingAddress.country || 'IN',
                            o.shippingAddress.city,
                            o.currency || 'INR',
                            o.subtotal,
                            o.shippingFee,
                            o.totalAmount,
                            o.inrTotalAmount ?? o.totalAmount,
                            o.paymentMethod,
                            o.paymentStatus,
                            o.orderStatus,
                          ]),
                        );
                        onToast('Exported orders CSV.', 'success');
                      }}
                      className="h-9 px-4 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export CSV
                    </button>
                  </div>
                  <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
                    <div className="p-3 border-b border-[#EAE6DE] flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={orderQuery}
                          onChange={(e) => setOrderQuery(e.target.value)}
                          placeholder="Search order #, customer, email, city, or country..."
                          className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#DDD7CB] bg-[#FAF9F6] text-xs outline-none"
                        />
                      </div>
                      <select
                        value={orderMarketFilter}
                        onChange={(e) =>
                          setOrderMarketFilter(e.target.value as 'all' | 'domestic' | 'international')
                        }
                        className="h-8 px-3 rounded-lg border border-[#DDD7CB] bg-white text-xs"
                      >
                        <option value="all">All markets</option>
                        <option value="domestic">Domestic (India · INR)</option>
                        <option value="international">International Exports</option>
                      </select>
                      <select
                        value={orderDatePreset}
                        onChange={(e) => setOrderDatePreset(e.target.value as DateRangePreset)}
                        className="h-8 px-3 rounded-lg border border-[#DDD7CB] bg-white text-xs"
                      >
                        <option value="all">All dates</option>
                        <option value="today">Today</option>
                        <option value="7d">Last 7 days</option>
                        <option value="30d">Last 30 days</option>
                        <option value="this_month">This month</option>
                      </select>
                      <select
                        value={orderStatusFilter}
                        onChange={(e) => setOrderStatusFilter(e.target.value as OrderStatus | 'all')}
                        className="h-8 px-3 rounded-lg border border-[#DDD7CB] bg-white text-xs"
                      >
                        <option value="all">All statuses</option>
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {formatOrderStatusLabel(st)}
                          </option>
                        ))}
                      </select>
                    </div>
                    {filteredOrders.length === 0 ? (
                      <p className="text-sm text-[#666666] py-12 text-center">No orders matching your filters.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left border-collapse tabular-nums">
                          <thead>
                            <tr className="border-b border-[#EAE6DE] text-xs font-medium text-[#666666] bg-[#FAF9F6]">
                              <th className="py-3 px-4">Order</th>
                              <th className="py-3 px-4">Date</th>
                              <th className="py-3 px-4">Customer</th>
                              <th className="py-3 px-4">Market</th>
                              <th className="py-3 px-4">Total</th>
                              <th className="py-3 px-4">Payment</th>
                              <th className="py-3 px-4">Status</th>
                              <th className="py-3 px-4 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredOrders.map((order) => {
                              const ordCurrency = order.currency || 'INR';
                              const ordCountry = order.shippingCountry || order.shippingAddress.country || 'IN';
                              const meta = COUNTRY_META[ordCountry] || COUNTRY_META.IN;
                              const isIntl = Boolean(order.isInternational || ordCurrency !== 'INR' || ordCountry !== 'IN');
                              return (
                              <tr key={order.id} className="border-b border-[#F0ECE4] hover:bg-[#FAF9F6]">
                                <td className="py-3 px-4 font-mono text-xs font-semibold">
                                  <button
                                    type="button"
                                    onClick={() => openOrderModal(order)}
                                    className="hover:underline text-[#111111]"
                                  >
                                    {order.orderNumber}
                                  </button>
                                </td>
                                <td className="py-3 px-4 text-xs text-[#666666]">
                                  {formatDate(order.createdAt)}
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-medium text-[#111111] text-xs">{order.customerName}</p>
                                  <p className="text-[11px] text-[#777777]">{order.customerEmail}</p>
                                </td>
                                <td className="py-3 px-4 text-xs">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                                      isIntl ? 'bg-[#DBEAFE] text-[#1E40AF]' : 'bg-[#F3F4F6] text-[#374151]'
                                    }`}
                                  >
                                    <span>{meta.flag}</span>
                                    <span>{ordCountry}</span>
                                    <span className="font-mono">· {ordCurrency}</span>
                                  </span>
                                </td>
                                <td className="py-3 px-4 font-medium text-xs">
                                  <p>{formatCurrencyPrice(order.totalAmount, ordCurrency)}</p>
                                  {isIntl && order.inrTotalAmount ? (
                                    <p className="text-[10px] text-[#777777] font-mono">
                                      ≈ {formatINR(order.inrTotalAmount)}
                                    </p>
                                  ) : null}
                                </td>
                                <td className="py-3 px-4 text-[11px] uppercase">
                                  <span
                                    className={`px-2 py-0.5 rounded font-medium ${
                                      order.paymentStatus === 'paid'
                                        ? 'bg-[#DCFCE7] text-[#166534]'
                                        : 'bg-[#FEF3C7] text-[#92400E]'
                                    }`}
                                  >
                                    {order.paymentStatus}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <select
                                    value={order.orderStatus}
                                    onChange={(e) =>
                                      onUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                                    }
                                    className="h-8 px-2 rounded-lg border border-[#DDD7CB] bg-white text-xs"
                                  >
                                    {ORDER_STATUSES.map((st) => (
                                      <option key={st} value={st}>
                                        {formatOrderStatusLabel(st)}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => openOrderModal(order)}
                                    className="h-7 px-2.5 rounded-md border border-[#D4CEC2] bg-white text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[#EFECE4]"
                                  >
                                    <FileText className="w-3 h-3" />
                                    Details & Invoice
                                  </button>
                                </td>
                              </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* CUSTOMERS */}
              {section === 'customers' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="font-display text-2xl font-semibold text-[#111111]">Customers</h1>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={customers.length === 0}
                        onClick={() => {
                          downloadCsvFile(
                            `avezqario-customers-${new Date().toISOString().slice(0, 10)}.csv`,
                            ['Name', 'Email', 'Phone', 'Orders', 'Total Spend (INR)', 'Registered'],
                            customers.map((c) => {
                              const co = orders.filter((o) => o.userId === c.uid || o.customerEmail.toLowerCase() === c.email.toLowerCase());
                              const spend = co.filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded').reduce((s, o) => s + (o.inrTotalAmount ?? o.totalAmount), 0);
                              return [c.name, c.email, c.phone || '', co.length, spend, formatDate(c.createdAt)];
                            }),
                          );
                          onToast('Exported customers CSV.', 'success');
                        }}
                        className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection('segments')}
                        className="h-9 px-4 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium text-[#111111]"
                      >
                        Segments ({subscribers.length})
                      </button>
                    </div>
                  </div>
                  <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
                    <div className="p-3 border-b border-[#EAE6DE]">
                      <div className="relative max-w-md">
                        <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={customerQuery}
                          onChange={(e) => setCustomerQuery(e.target.value)}
                          placeholder="Search customers by name, email, or phone..."
                          className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#DDD7CB] bg-[#FAF9F6] text-xs outline-none"
                        />
                      </div>
                    </div>
                    {filteredCustomers.length === 0 ? (
                      <p className="text-sm text-[#666666] py-12 text-center">
                        No registered customers yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left border-collapse tabular-nums">
                          <thead>
                            <tr className="border-b border-[#EAE6DE] text-xs font-medium text-[#666666] bg-[#FAF9F6]">
                              <th className="py-3 px-4">Customer</th>
                              <th className="py-3 px-4">Phone</th>
                              <th className="py-3 px-4 text-right">Orders</th>
                              <th className="py-3 px-4 text-right">Total Spent</th>
                              <th className="py-3 px-4">Last Order</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredCustomers.map((c) => {
                              const custOrders = orders.filter(
                                (o) => o.userId === c.uid || o.customerEmail.toLowerCase() === c.email.toLowerCase(),
                              );
                              const spent = custOrders
                                .filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded')
                                .reduce((s, o) => s + (o.inrTotalAmount ?? o.totalAmount), 0);
                              const lastOrder = custOrders
                                .slice()
                                .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
                              return (
                                <tr
                                  key={c.uid}
                                  onClick={() => setActiveCustomer(c)}
                                  className="border-b border-[#F0ECE4] hover:bg-[#FAF9F6] cursor-pointer"
                                >
                                  <td className="py-3 px-4">
                                    <p className="font-medium text-[#111111]">{c.name}</p>
                                    <p className="text-xs text-[#777777]">{c.email}</p>
                                  </td>
                                  <td className="py-3 px-4 text-xs text-[#555555]">
                                    {c.phone || lastOrder?.customerPhone || '—'}
                                  </td>
                                  <td className="py-3 px-4 text-right">{custOrders.length}</td>
                                  <td className="py-3 px-4 text-right font-medium">{formatINR(spent)}</td>
                                  <td className="py-3 px-4 text-xs text-[#666666]">
                                    {lastOrder ? formatDate(lastOrder.createdAt) : '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SEGMENTS (Inner Circle Members & Emails) */}
              {section === 'segments' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-semibold text-[#111111]">
                        Customer Segments · Inner Circle
                      </h1>
                      <p className="text-xs text-[#666666]">
                        All newsletter emails captured from your storefront are stored here in Firestore.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleCopyEmails}
                        disabled={subscribers.length === 0}
                        className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy All
                      </button>
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={subscribers.length === 0}
                        className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export CSV
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={handleManualMemberSubmit}
                    className="bg-[#161616] text-white rounded-xl p-5 flex flex-col md:flex-row gap-3"
                  >
                    <input
                      type="email"
                      required
                      value={newMemberEmail}
                      onChange={(e) => setNewMemberEmail(e.target.value)}
                      placeholder="member@domain.com"
                      className="flex-1 h-10 px-3 rounded-lg bg-[#111111] border border-[#333333] text-sm text-white placeholder:text-[#777777] outline-none focus:border-[#B5A58D]"
                    />
                    <input
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder="Name (optional)"
                      className="md:w-52 h-10 px-3 rounded-lg bg-[#111111] border border-[#333333] text-sm text-white placeholder:text-[#777777] outline-none focus:border-[#B5A58D]"
                    />
                    <button
                      type="submit"
                      disabled={addingMember}
                      className="h-10 px-5 rounded-lg bg-[#F4F1EA] text-[#111111] text-xs font-semibold hover:bg-[#B5A58D] transition-colors whitespace-nowrap"
                    >
                      {addingMember ? 'Saving...' : 'Add member'}
                    </button>
                  </form>

                  <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
                    <div className="p-3 border-b border-[#EAE6DE]">
                      <div className="relative max-w-md">
                        <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={memberQuery}
                          onChange={(e) => setMemberQuery(e.target.value)}
                          placeholder="Search member emails..."
                          className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#DDD7CB] bg-[#FAF9F6] text-xs outline-none"
                        />
                      </div>
                    </div>
                    {filteredSubscribers.length === 0 ? (
                      <p className="text-sm text-[#666666] py-12 text-center">
                        No Inner Circle subscribers saved yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[#EAE6DE] text-xs font-medium text-[#666666] bg-[#FAF9F6]">
                              <th className="py-3 px-4">Email</th>
                              <th className="py-3 px-4">Name</th>
                              <th className="py-3 px-4">Source</th>
                              <th className="py-3 px-4">Joined</th>
                              <th className="py-3 px-4 text-right">Remove</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredSubscribers.map((sub) => (
                              <tr key={sub.id} className="border-b border-[#F0ECE4]">
                                <td className="py-3 px-4 font-medium text-[#111111]">{sub.email}</td>
                                <td className="py-3 px-4 text-xs text-[#555555]">{sub.name || '—'}</td>
                                <td className="py-3 px-4 text-xs text-[#555555]">
                                  {sub.source || 'inner-circle'}
                                </td>
                                <td className="py-3 px-4 text-xs text-[#666666]">
                                  {formatDate(sub.createdAt)}
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => onDeleteSubscriber(sub.id)}
                                    aria-label={`Remove ${sub.email}`}
                                    className="p-1.5 text-[#777777] hover:text-[#9E2A2B]"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* DISCOUNTS (like Screenshot 6) */}
              {section === 'discounts' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="font-display text-2xl font-semibold text-[#111111]">Discounts</h1>
                    <button
                      type="button"
                      onClick={() => setShowDiscountForm((v) => !v)}
                      className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Create discount
                    </button>
                  </div>

                  {showDiscountForm && (
                    <form
                      onSubmit={handleDiscountSubmit}
                      className="bg-white border border-[#111111] rounded-xl p-6 space-y-4"
                    >
                      <h2 className="text-sm font-semibold text-[#111111]">New Promo Code</h2>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        <input
                          required
                          value={discCode}
                          onChange={(e) => setDiscCode(e.target.value.toUpperCase())}
                          placeholder="CODE (e.g. DROP10)"
                          className="h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm font-mono uppercase"
                        />
                        <input
                          value={discTitle}
                          onChange={(e) => setDiscTitle(e.target.value)}
                          placeholder="Title (optional)"
                          className="h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                        />
                        <select
                          value={discType}
                          onChange={(e) => setDiscType(e.target.value as 'percentage' | 'fixed')}
                          className="h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm"
                        >
                          <option value="percentage">Percentage (%)</option>
                          <option value="fixed">Fixed Amount (₹)</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={discValue}
                          onChange={(e) => setDiscValue(e.target.value)}
                          placeholder="Value"
                          className="h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm tabular-nums"
                        />
                        <input
                          type="number"
                          min={0}
                          value={discMinOrder}
                          onChange={(e) => setDiscMinOrder(e.target.value)}
                          placeholder="Min order ₹"
                          className="h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm tabular-nums"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="h-9 px-5 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold"
                        >
                          Save discount
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDiscountForm(false)}
                          className="h-9 px-4 rounded-lg border border-[#D4CEC2] text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {discounts.length === 0 ? (
                    <div className="bg-white border border-[#E3DDD2] rounded-xl py-20 px-6 text-center">
                      <div className="w-14 h-14 mx-auto rounded-full bg-[#EFECE4] flex items-center justify-center mb-4">
                        <Percent className="w-6 h-6 text-[#111111]" />
                      </div>
                      <h2 className="font-display text-lg font-semibold text-[#111111] mb-1.5">
                        Manage discounts and promotions
                      </h2>
                      <p className="text-xs text-[#666666] max-w-sm mx-auto mb-6">
                        Create promo codes for drops, seasonal sales, and Inner Circle early access.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowDiscountForm(true)}
                        className="h-9 px-5 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold"
                      >
                        Create discount
                      </button>
                    </div>
                  ) : (
                    <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden overflow-x-auto">
                      <table className="w-full text-sm text-left border-collapse tabular-nums">
                        <thead>
                          <tr className="border-b border-[#EAE6DE] text-xs font-medium text-[#666666] bg-[#FAF9F6]">
                            <th className="py-3 px-4">Code</th>
                            <th className="py-3 px-4">Offer</th>
                            <th className="py-3 px-4">Min Order</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {discounts.map((d) => (
                            <tr key={d.id} className="border-b border-[#F0ECE4]">
                              <td className="py-3 px-4 font-mono text-xs font-bold text-[#111111]">
                                {d.code}
                              </td>
                              <td className="py-3 px-4 text-xs text-[#444444]">
                                {d.type === 'percentage' ? `${d.value}% off` : `${formatINR(d.value)} off`} · {d.title}
                              </td>
                              <td className="py-3 px-4 text-xs">{formatINR(d.minOrderAmount)}</td>
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  onClick={() => onSaveDiscount({ ...d, active: !d.active })}
                                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                    d.active
                                      ? 'bg-[#DCFCE7] text-[#166534]'
                                      : 'bg-[#F3F4F6] text-[#555555]'
                                  }`}
                                >
                                  {d.active ? 'Active' : 'Paused'}
                                </button>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => onDeleteDiscount(d.id)}
                                  aria-label={`Delete discount ${d.code}`}
                                  className="p-1.5 text-[#777777] hover:text-[#9E2A2B]"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* GROWTH & ATTRIBUTION (like Screenshot 5) */}
              {section === 'growth' && (
                <div className="space-y-5">
                  <h1 className="font-display text-2xl font-semibold text-[#111111]">
                    Growth · Attribution
                  </h1>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'Total sales', value: formatINR(metrics.revenue) },
                      { label: 'Orders', value: String(orders.length) },
                      { label: 'Average order value', value: formatINR(metrics.aov) },
                      { label: 'Inner Circle leads', value: String(subscribers.length) },
                    ].map((kpi) => (
                      <div key={kpi.label} className="bg-white border border-[#E3DDD2] rounded-xl p-5">
                        <p className="text-xs text-[#666666]">{kpi.label}</p>
                        <p className="font-display text-2xl font-semibold text-[#111111] mt-1 tabular-nums">
                          {kpi.value}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden overflow-x-auto">
                    <div className="px-5 py-3.5 border-b border-[#EAE6DE] font-semibold text-sm text-[#111111]">
                      Acquisition & retention channels
                    </div>
                    <table className="w-full text-sm text-left border-collapse tabular-nums">
                      <thead>
                        <tr className="border-b border-[#EAE6DE] text-xs font-medium text-[#666666] bg-[#FAF9F6]">
                          <th className="py-3 px-4">Channel</th>
                          <th className="py-3 px-4">Type</th>
                          <th className="py-3 px-4 text-right">Records</th>
                          <th className="py-3 px-4 text-right">Revenue</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-[#F0ECE4]">
                          <td className="py-3 px-4 font-medium">Inner Circle Newsletter</td>
                          <td className="py-3 px-4 text-xs text-[#666666]">Owned Email</td>
                          <td className="py-3 px-4 text-right">{subscribers.length}</td>
                          <td className="py-3 px-4 text-right">—</td>
                        </tr>
                        <tr className="border-b border-[#F0ECE4]">
                          <td className="py-3 px-4 font-medium">Direct Online Store</td>
                          <td className="py-3 px-4 text-xs text-[#666666]">Organic</td>
                          <td className="py-3 px-4 text-right">{orders.length}</td>
                          <td className="py-3 px-4 text-right">{formatINR(metrics.revenue)}</td>
                        </tr>
                        <tr>
                          <td className="py-3 px-4 font-medium">Registered Members</td>
                          <td className="py-3 px-4 text-xs text-[#666666]">Account</td>
                          <td className="py-3 px-4 text-right">{customers.length}</td>
                          <td className="py-3 px-4 text-right">—</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ANALYTICS / LIVE VIEW */}
              {(section === 'analytics' || section === 'live-view') && (
                <AnalyticsView
                  key={section}
                  orders={orders}
                  products={products}
                  sessions={sessions}
                  initialTab={section === 'live-view' ? 'live' : 'overview'}
                  onRefresh={onRefreshAnalytics}
                />
              )}

              {/* REPORTS */}
              {section === 'reports' && (
                <ReportsView
                  orders={orders}
                  products={products}
                  customers={customers}
                  sessions={sessions}
                  onToast={onToast}
                />
              )}

              {/* PAYMENT METHODS */}
              {section === 'payments' && (
                <PaymentMethodsView
                  siteSettings={siteSettings}
                  onSaveSiteSettings={onSaveSiteSettings}
                />
              )}

              {/* AI TOOLS APP */}
              {section === 'ai-tools' && (
                <AiToolsView
                  products={products}
                  categories={categories}
                  orders={orders}
                  discounts={discounts}
                  subscribersCount={subscribers.length}
                  customersCount={customers.length}
                  siteSettings={siteSettings}
                  onSaveProduct={onSaveProduct}
                  onSaveSiteSettings={onSaveSiteSettings}
                  onUpdateOrder={onUpdateOrder}
                  onRetryOrderEmail={onRetryOrderEmail}
                  onLoadOrderItems={onLoadOrderItems}
                  onAdjustStock={onAdjustStock}
                  onSaveDiscount={onSaveDiscount}
                  onToast={onToast}
                />
              )}

              {/* CUSTOMER REVIEWS APP */}
              {section === 'reviews' && (
                <ReviewsManagerView
                  reviews={reviews}
                  reviewContacts={reviewContacts}
                  products={products}
                  onModerateReview={onModerateReview}
                  onDeleteReview={onDeleteReview}
                />
              )}

              {/* SETTINGS */}
              {section === 'settings' && (
                <SettingsView
                  siteSettings={siteSettings}
                  navigationConfig={navigationConfig}
                  categories={categories}
                  products={products}
                  initialTab={settingsTab}
                  onSaveSiteSettings={onSaveSiteSettings}
                  onSaveNavigation={onSaveNavigation}
                  onToast={onToast}
                />
              )}

              {/* MARKETS & INTERNATIONAL SELLING */}
              {section === 'markets' && (
                <GlobalSellingView
                  config={globalConfig}
                  orders={orders}
                  onSaveConfig={
                    onSaveGlobalConfig ||
                    (async () => {
                      onToast('Global selling config handler unavailable.', 'error');
                    })
                  }
                  onOpenInternationalPricing={() => selectSection('international-pricing')}
                  onToast={onToast}
                />
              )}

              {/* CONTENT / ONLINE STORE (Live Storefront Customizer) */}
              {(section === 'online-store' || section === 'content') && (
                <form onSubmit={handleSaveSettingsSubmit} className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-semibold text-[#111111]">
                        {section === 'online-store'
                          ? 'Online Store · Live Theme Customizer'
                          : 'Content · Editorial & Copy'}
                      </h1>
                      <p className="text-xs text-[#666666] mt-0.5">
                        Changes publish to Firestore and update the live storefront immediately.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleResetSettings}
                        className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset
                      </button>
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="h-9 px-5 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {savingSettings ? 'Publishing...' : 'Publish changes'}
                      </button>
                    </div>
                  </div>

                  <div className="grid lg:grid-cols-2 gap-5">
                    {section === 'online-store' && (
                      <div className="lg:col-span-2 bg-[#161616] text-[#F4F1EA] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="text-[10px] tracking-[0.2em] text-[#B5A58D] uppercase mb-1">
                            Header &amp; Menu Architecture
                          </p>
                          <h2 className="text-sm font-semibold">Dynamic Storefront Navigation</h2>
                          <p className="text-xs text-[#BFB9AE] mt-0.5">
                            Add top-level links, nest unlimited submenus, reorder via drag &amp; drop, and publish live menu updates.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsTab('navigation');
                            setSection('settings');
                          }}
                          className="h-9 px-4 rounded-lg bg-[#F4F1EA] text-[#111111] text-xs font-semibold hover:bg-[#B5A58D] transition-colors shrink-0"
                        >
                          Manage Navigation Menus →
                        </button>
                      </div>
                    )}

                    {section === 'online-store' && (
                      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
                        <h2 className="text-sm font-semibold text-[#111111] border-b border-[#EAE6DE] pb-2">
                          Announcement & Brand Info
                        </h2>
                        <label className="flex items-center gap-2 text-xs font-medium">
                          <input
                            type="checkbox"
                            checked={draft.announcementEnabled}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, announcementEnabled: e.target.checked }))
                            }
                          />
                          Show top announcement bar
                        </label>
                        <div>
                          <label className="block text-xs font-medium text-[#555555] mb-1">
                            Announcement Bar Text
                          </label>
                          <input
                            value={draft.announcementText}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, announcementText: e.target.value }))
                            }
                            className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#555555] mb-1">
                            Brand Tagline
                          </label>
                          <input
                            value={draft.brandTagline}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, brandTagline: e.target.value }))
                            }
                            className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                          />
                        </div>
                        <div className="grid sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[#555555] mb-1">
                              WhatsApp Number (91...)
                            </label>
                            <input
                              value={draft.whatsappNumber}
                              onChange={(e) =>
                                setDraft((d) => ({ ...d, whatsappNumber: e.target.value }))
                              }
                              className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#555555] mb-1">
                              Free Shipping Threshold (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={draft.freeShippingThreshold}
                              onChange={(e) =>
                                setDraft((d) => ({
                                  ...d,
                                  freeShippingThreshold: Number(e.target.value) || 0,
                                }))
                              }
                              className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm tabular-nums"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {(section === 'online-store' || section === 'content') && (
                      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
                        <h2 className="text-sm font-semibold text-[#111111] border-b border-[#EAE6DE] pb-2">
                          Hero Banner
                        </h2>
                        <input
                          value={draft.heroEyebrow}
                          onChange={(e) => setDraft((d) => ({ ...d, heroEyebrow: e.target.value }))}
                          placeholder="Eyebrow"
                          className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                        />
                        <input
                          value={draft.heroHeadline}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, heroHeadline: e.target.value }))
                          }
                          placeholder="Main Headline"
                          className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm font-medium"
                        />
                        <input
                          value={draft.heroSubtitle}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, heroSubtitle: e.target.value }))
                          }
                          placeholder="Serif Subtitle"
                          className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                        />
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            value={draft.heroCtaLabel}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, heroCtaLabel: e.target.value }))
                            }
                            placeholder="CTA label"
                            className="h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs"
                          />
                          <input
                            value={draft.heroSeasonTop}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, heroSeasonTop: e.target.value }))
                            }
                            placeholder="Season top"
                            className="h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs"
                          />
                          <input
                            value={draft.heroSeasonBottom}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, heroSeasonBottom: e.target.value }))
                            }
                            placeholder="Season bottom"
                            className="h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs"
                          />
                        </div>
                        <input
                          value={draft.heroImage}
                          onChange={(e) => setDraft((d) => ({ ...d, heroImage: e.target.value }))}
                          placeholder="Hero image URL"
                          className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
                        />
                      </div>
                    )}

                    {(section === 'online-store' || section === 'content') && (
                      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-3">
                        <h2 className="text-sm font-semibold text-[#111111] border-b border-[#EAE6DE] pb-2">
                          Philosophy Story & Marquee
                        </h2>
                        <input
                          value={draft.storyHeadline}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, storyHeadline: e.target.value }))
                          }
                          placeholder="Story Headline"
                          className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                        />
                        <input
                          value={draft.storyQuote}
                          onChange={(e) => setDraft((d) => ({ ...d, storyQuote: e.target.value }))}
                          placeholder="Italic Quote"
                          className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                        />
                        <textarea
                          rows={3}
                          value={draft.storyBody}
                          onChange={(e) => setDraft((d) => ({ ...d, storyBody: e.target.value }))}
                          placeholder="Story body"
                          className="w-full p-3 rounded-lg border border-[#D4CEC2] text-sm"
                        />
                        <div>
                          <label className="block text-xs font-medium text-[#555555] mb-1">
                            Marquee phrases (one per line)
                          </label>
                          <textarea
                            rows={3}
                            value={marqueeText}
                            onChange={(e) => setMarqueeText(e.target.value)}
                            className="w-full p-2.5 rounded-lg border border-[#D4CEC2] text-xs font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {(section === 'online-store' || section === 'content') && (
                      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-3">
                        <h2 className="text-sm font-semibold text-[#111111] border-b border-[#EAE6DE] pb-2">
                          Inner Circle Newsletter Section
                        </h2>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            value={draft.newsletterEyebrow}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, newsletterEyebrow: e.target.value }))
                            }
                            placeholder="Eyebrow"
                            className="h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
                          />
                          <input
                            value={draft.newsletterCtaLabel}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, newsletterCtaLabel: e.target.value }))
                            }
                            placeholder="Button text"
                            className="h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
                          />
                        </div>
                        <input
                          value={draft.newsletterHeadline}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, newsletterHeadline: e.target.value }))
                          }
                          placeholder="Headline"
                          className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                        />
                        <input
                          value={draft.newsletterSubtitle}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, newsletterSubtitle: e.target.value }))
                          }
                          placeholder="Serif subtitle"
                          className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                        />
                        <textarea
                          rows={2}
                          value={draft.newsletterBody}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, newsletterBody: e.target.value }))
                          }
                          placeholder="Description"
                          className="w-full p-2.5 rounded-lg border border-[#D4CEC2] text-xs"
                        />
                        <input
                          value={draft.newsletterSuccessText}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, newsletterSuccessText: e.target.value }))
                          }
                          placeholder="Success confirmation text"
                          className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
                        />
                      </div>
                    )}

                    {section === 'online-store' && (
                      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-3 lg:col-span-2">
                        <h2 className="text-sm font-semibold text-[#111111] border-b border-[#EAE6DE] pb-2">
                          Social Media Links
                        </h2>
                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <input
                            value={draft.instagramHandle}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, instagramHandle: e.target.value }))
                            }
                            placeholder="@avezqario"
                            className="h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
                          />
                          <input
                            value={draft.instagramUrl}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, instagramUrl: e.target.value }))
                            }
                            placeholder="Instagram URL"
                            className="h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
                          />
                          <input
                            value={draft.twitterUrl}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, twitterUrl: e.target.value }))
                            }
                            placeholder="X / Twitter URL"
                            className="h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
                          />
                          <input
                            value={draft.youtubeUrl}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, youtubeUrl: e.target.value }))
                            }
                            placeholder="YouTube URL"
                            className="h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>

      {/* ORDER DETAIL & INVOICE MODAL */}
      {activeOrder && (
        <OrderDetailModal
          order={activeOrder}
          items={activeOrderItems}
          loadingItems={loadingOrderItems}
          siteSettings={siteSettings}
          globalConfig={globalConfig}
          onClose={() => setActiveOrderId(null)}
          onUpdateOrder={onUpdateOrder}
          onRetryEmail={onRetryOrderEmail}
        />
      )}

      {/* CUSTOMER PROFILE DRAWER */}
      {activeCustomer && (
        <CustomerDetailDrawer
          customer={activeCustomer}
          orders={orders.filter(
            (o) =>
              o.userId === activeCustomer.uid ||
              o.customerEmail.toLowerCase() === activeCustomer.email.toLowerCase(),
          )}
          onClose={() => setActiveCustomer(null)}
          onSelectOrder={(ord) => {
            setActiveCustomer(null);
            openOrderModal(ord);
          }}
        />
      )}
    </div>
  );
}

function NavButton({
  icon: Icon,
  label,
  active,
  badge,
  onClick,
}: {
  icon: typeof Home;
  label: string;
  active?: boolean;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg transition-colors ${
        active
          ? 'bg-[#262626] text-white font-semibold'
          : 'text-[#C8C5BE] hover:bg-[#1C1C1C] hover:text-white'
      }`}
    >
      <span className="flex items-center gap-2.5 truncate">
        <Icon className="w-4 h-4 shrink-0" />
        <span className="truncate">{label}</span>
      </span>
      {typeof badge === 'number' && badge > 0 && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2E2E2E] text-[#E6E3DC] tabular-nums">
          {badge}
        </span>
      )}
    </button>
  );
}

function SubNavButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
        active
          ? 'bg-[#2A2A2A] text-white font-medium'
          : 'text-[#9E9B94] hover:text-white hover:bg-[#1B1B1B]'
      }`}
    >
      {label}
    </button>
  );
}
