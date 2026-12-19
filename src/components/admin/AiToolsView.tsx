import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Package,
  Play,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Tag,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import type {
  Category,
  DiscountCode,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  Product,
  SiteSettings,
  SizeCode,
} from '../../types';
import { adminFetch } from '../../lib/firebase';
import { formatINR, getTotalStock, slugify } from '../../utils/commerce';

interface GroundedSource {
  url: string;
  title?: string;
}

interface SeoKeywordSuggestion {
  keyword: string;
  searchIntent: 'transactional' | 'commercial' | 'informational' | 'trending';
  estimatedDemand: 'High' | 'Rising' | 'Niche';
  targetCategory: string;
  placement: string;
}

interface ProductSeoRecommendation {
  productId: string;
  productName: string;
  seoTitle: string;
  seoDescription: string;
  tags: string[];
  reason: string;
}

interface SeoResearchResult {
  websiteAuditSummary: string;
  siteSeo: {
    seoTitle: string;
    seoDescription: string;
    seoKeywords: string[];
  };
  keywords: SeoKeywordSuggestion[];
  productOptimizations: ProductSeoRecommendation[];
  sources: GroundedSource[];
  analyzedAt: string;
}

type CopilotAction =
  | {
      id: string;
      type: 'update_order_status';
      title: string;
      description: string;
      orderId: string;
      orderNumber: string;
      orderStatus: OrderStatus;
    }
  | {
      id: string;
      type: 'update_order_tracking';
      title: string;
      description: string;
      orderId: string;
      orderNumber: string;
      carrier: string;
      trackingNumber: string;
      trackingUrl?: string;
    }
  | {
      id: string;
      type: 'add_order_note';
      title: string;
      description: string;
      orderId: string;
      orderNumber: string;
      adminNotes: string;
    }
  | {
      id: string;
      type: 'retry_order_email';
      title: string;
      description: string;
      orderId: string;
      orderNumber: string;
    }
  | {
      id: string;
      type: 'adjust_stock';
      title: string;
      description: string;
      productId: string;
      productName: string;
      size: SizeCode;
      delta: number;
      reason: string;
    }
  | {
      id: string;
      type: 'update_product_seo';
      title: string;
      description: string;
      productId: string;
      productName: string;
      seoTitle: string;
      seoDescription: string;
      tags: string[];
    }
  | {
      id: string;
      type: 'apply_site_seo';
      title: string;
      description: string;
      seoTitle: string;
      seoDescription: string;
      seoKeywords: string[];
    }
  | {
      id: string;
      type: 'create_discount';
      title: string;
      description: string;
      code: string;
      discountTitle: string;
      discountType: 'percentage' | 'fixed';
      value: number;
      minOrderAmount: number;
    }
  | {
      id: string;
      type: 'toggle_discount';
      title: string;
      description: string;
      discountId: string;
      code: string;
      active: boolean;
    }
  | {
      id: string;
      type: 'update_announcement';
      title: string;
      description: string;
      announcementEnabled: boolean;
      announcementText: string;
    };

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  highlights?: string[];
  actions?: CopilotAction[];
}

interface AiToolsViewProps {
  products: Product[];
  categories: Category[];
  orders: OrderRecord[];
  discounts: DiscountCode[];
  subscribersCount: number;
  customersCount: number;
  siteSettings: SiteSettings;
  onSaveProduct: (product: Product, isNew: boolean) => Promise<void>;
  onSaveSiteSettings: (settings: SiteSettings) => Promise<void>;
  onUpdateOrder: (
    orderId: string,
    patch: {
      orderStatus?: OrderStatus;
      paymentStatus?: PaymentStatus;
      trackingNumber?: string;
      trackingUrl?: string;
      carrier?: string;
      adminNotes?: string;
      invoiceNumber?: string;
    },
  ) => Promise<void>;
  onRetryOrderEmail: (order: OrderRecord, items: OrderItemRecord[]) => Promise<void>;
  onLoadOrderItems: (orderId: string) => Promise<OrderItemRecord[]>;
  onAdjustStock: (productId: string, size: SizeCode, delta: number, reason: string) => Promise<void>;
  onSaveDiscount: (discount: DiscountCode) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function AiToolsView({
  products,
  categories,
  orders,
  discounts,
  subscribersCount,
  customersCount,
  siteSettings,
  onSaveProduct,
  onSaveSiteSettings,
  onUpdateOrder,
  onRetryOrderEmail,
  onLoadOrderItems,
  onAdjustStock,
  onSaveDiscount,
  onToast,
}: AiToolsViewProps) {
  const [activeTab, setActiveTab] = useState<'seo' | 'copilot'>('seo');
  const [aiStatus, setAiStatus] = useState<{
    checked: boolean;
    configured: boolean;
    model?: string;
  }>({ checked: false, configured: true });

  // SEO Engine State
  const [focusTopic, setFocusTopic] = useState(
    'oversized t-shirts, heavyweight 280 GSM tees, and 460 GSM hoodies India',
  );
  const [targetMarket, setTargetMarket] = useState('India');
  const [researchingSeo, setResearchingSeo] = useState(false);
  const [seoError, setSeoError] = useState<string | null>(null);
  const [seoResult, setSeoResult] = useState<SeoResearchResult | null>(null);
  const [applyingAllSeo, setApplyingAllSeo] = useState(false);
  const [appliedProductIds, setAppliedProductIds] = useState<Record<string, boolean>>({});
  const [appliedSiteSeo, setAppliedSiteSeo] = useState(false);
  const [manualKeywordInput, setManualKeywordInput] = useState('');

  // Operations & Orders Copilot State
  const [commandInput, setCommandInput] = useState('');
  const [runningCopilot, setRunningCopilot] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>([]);
  const [executedActionIds, setExecutedActionIds] = useState<Record<string, boolean>>({});
  const [executingId, setExecutingId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    adminFetch('/api/admin/ai/status')
      .then((r) => r.json())
      .then((d: { configured?: boolean; model?: string }) => {
        if (!mounted) return;
        setAiStatus({
          checked: true,
          configured: Boolean(d.configured),
          model: d.model,
        });
      })
      .catch(() => {
        if (mounted) setAiStatus({ checked: true, configured: false });
      });
    return () => {
      mounted = false;
    };
  }, []);

  const healthMetrics = useMemo(() => {
    const activeProducts = products.filter((p) => (p.status || 'active') === 'active');
    const missingSeoCount = activeProducts.filter(
      (p) => !p.seoTitle || p.seoTitle.trim() === p.name.trim() || (p.tags?.length ?? 0) < 3,
    ).length;
    const pendingOrders = orders.filter(
      (o) => o.orderStatus === 'placed' || o.orderStatus === 'pending',
    );
    const failedEmails = orders.filter((o) => o.emailStatus === 'failed');
    const lowStockProducts = products.filter((p) => getTotalStock(p) <= 10);
    const nonCancelledRevenue = orders
      .filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded')
      .reduce((sum, o) => sum + o.totalAmount, 0);

    return {
      activeProductsCount: activeProducts.length,
      missingSeoCount,
      siteKeywordsCount: siteSettings.seoKeywords?.length ?? 0,
      pendingOrdersCount: pendingOrders.length,
      failedEmailsCount: failedEmails.length,
      lowStockCount: lowStockProducts.length,
      revenue: nonCancelledRevenue,
    };
  }, [products, orders, siteSettings]);

  const buildStoreContextPayload = () => ({
    orders: orders.slice(0, 30).map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      city: o.shippingAddress.city,
      totalAmount: o.totalAmount,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      orderStatus: o.orderStatus,
      emailStatus: o.emailStatus,
      trackingNumber: o.trackingNumber,
      carrier: o.carrier,
      createdAt: o.createdAt,
    })),
    products: products.slice(0, 30).map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      categoryName: p.categoryName,
      price: p.salePrice || p.regularPrice,
      totalStock: getTotalStock(p),
      inventory: p.inventory as Record<string, number>,
      status: p.status || 'active',
      seoTitle: p.seoTitle,
      tags: p.tags || [],
    })),
    discounts: discounts.slice(0, 20).map((d) => ({
      id: d.id,
      code: d.code,
      title: d.title,
      type: d.type,
      value: d.value,
      minOrderAmount: d.minOrderAmount,
      active: d.active,
      usageCount: d.usageCount,
    })),
    siteSettings: {
      brandTagline: siteSettings.brandTagline,
      announcementEnabled: siteSettings.announcementEnabled,
      announcementText: siteSettings.announcementText,
      freeShippingThreshold: siteSettings.freeShippingThreshold,
      seoTitle: siteSettings.seoTitle,
      seoDescription: siteSettings.seoDescription,
      seoKeywords: siteSettings.seoKeywords || [],
    },
    metrics: {
      revenue: healthMetrics.revenue,
      ordersCount: orders.length,
      activeProducts: healthMetrics.activeProductsCount,
      lowStockCount: healthMetrics.lowStockCount,
      subscribersCount,
      customersCount,
    },
  });

  const handleRunSeoAnalysis = async (autoApplyAfter = false) => {
    setResearchingSeo(true);
    setSeoError(null);
    setAppliedProductIds({});
    setAppliedSiteSeo(false);
    try {
      const res = await adminFetch('/api/admin/ai/seo-research', {
        method: 'POST',
        body: JSON.stringify({
          focusTopic,
          targetMarket,
          siteSettings: {
            brandTagline: siteSettings.brandTagline,
            heroHeadline: siteSettings.heroHeadline,
            storyHeadline: siteSettings.storyHeadline,
            seoTitle: siteSettings.seoTitle,
            seoDescription: siteSettings.seoDescription,
            seoKeywords: siteSettings.seoKeywords || [],
          },
          categories: categories.map((c) => ({ id: c.id, name: c.name })),
          products: products.map((p) => ({
            id: p.id,
            name: p.name,
            categoryName: p.categoryName,
            gsm: p.gsm,
            fit: p.fit,
            description: p.description,
            regularPrice: p.regularPrice,
            salePrice: p.salePrice,
            seoTitle: p.seoTitle,
            seoDescription: p.seoDescription,
            tags: p.tags || [],
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to analyze website and search Google keywords.');
      }
      const result = data as SeoResearchResult;
      setSeoResult(result);

      if (autoApplyAfter) {
        await applyAllSeoToWebsiteAndCatalog(result);
      } else {
        onToast(`Found ${result.keywords.length} Google Search keywords.`, 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SEO analysis failed.';
      setSeoError(msg);
      onToast(msg, 'error');
    } finally {
      setResearchingSeo(false);
    }
  };

  const applySiteMetaOnly = async (result: SeoResearchResult) => {
    await onSaveSiteSettings({
      ...siteSettings,
      seoTitle: result.siteSeo.seoTitle,
      seoDescription: result.siteSeo.seoDescription,
      seoKeywords: result.siteSeo.seoKeywords,
      seoLastAnalyzedAt: result.analyzedAt,
      seoSources: result.sources.slice(0, 8),
    });
    setAppliedSiteSeo(true);
  };

  const applySingleProductSeo = async (rec: ProductSeoRecommendation) => {
    const existing = products.find((p) => p.id === rec.productId);
    if (!existing) return;
    const mergedTags = Array.from(new Set([...(existing.tags || []), ...rec.tags])).slice(0, 20);
    await onSaveProduct(
      {
        ...existing,
        seoTitle: rec.seoTitle,
        seoDescription: rec.seoDescription,
        tags: mergedTags,
      },
      false,
    );
    setAppliedProductIds((prev) => ({ ...prev, [rec.productId]: true }));
  };

  const applyAllSeoToWebsiteAndCatalog = async (result: SeoResearchResult) => {
    setApplyingAllSeo(true);
    try {
      await applySiteMetaOnly(result);
      for (const rec of result.productOptimizations) {
        await applySingleProductSeo(rec);
      }
      onToast(
        `Applied ${result.siteSeo.seoKeywords.length} Google keywords to website & ${result.productOptimizations.length} product(s).`,
        'success',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Partial error applying SEO updates.', 'error');
    } finally {
      setApplyingAllSeo(false);
    }
  };

  const handleAddManualSiteKeyword = async (e: FormEvent) => {
    e.preventDefault();
    const clean = manualKeywordInput.trim();
    if (!clean) return;
    const existing = siteSettings.seoKeywords || [];
    if (existing.some((k) => k.toLowerCase() === clean.toLowerCase())) {
      setManualKeywordInput('');
      return;
    }
    const nextKeywords = [...existing, clean].slice(0, 20);
    await onSaveSiteSettings({ ...siteSettings, seoKeywords: nextKeywords });
    setManualKeywordInput('');
  };

  const handleRemoveSiteKeyword = async (kw: string) => {
    const nextKeywords = (siteSettings.seoKeywords || []).filter((k) => k !== kw);
    await onSaveSiteSettings({ ...siteSettings, seoKeywords: nextKeywords });
  };

  const handleSendCommand = async (customCommand?: string) => {
    const cmd = (customCommand ?? commandInput).trim();
    if (cmd.length < 2) return;

    const userMsg: ChatEntry = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: cmd,
    };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    if (!customCommand) setCommandInput('');
    setRunningCopilot(true);
    setCopilotError(null);

    try {
      const res = await adminFetch('/api/admin/ai/manage', {
        method: 'POST',
        body: JSON.stringify({
          command: cmd,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          storeContext: buildStoreContextPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI Assistant could not process command.');
      setChatHistory((prev) => [
        ...prev,
        {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          text: data.reply || 'Done.',
          highlights: Array.isArray(data.highlights) ? data.highlights : [],
          actions: Array.isArray(data.actions) ? data.actions : [],
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI command failed.';
      setCopilotError(msg);
      onToast(msg, 'error');
    } finally {
      setRunningCopilot(false);
    }
  };

  const executeSingleAction = async (action: CopilotAction) => {
    if (executedActionIds[action.id]) return;
    setExecutingId(action.id);
    try {
      if (action.type === 'update_order_status') {
        await onUpdateOrder(action.orderId, { orderStatus: action.orderStatus });
      } else if (action.type === 'update_order_tracking') {
        await onUpdateOrder(action.orderId, {
          carrier: action.carrier,
          trackingNumber: action.trackingNumber,
          trackingUrl: action.trackingUrl,
        });
      } else if (action.type === 'add_order_note') {
        await onUpdateOrder(action.orderId, { adminNotes: action.adminNotes });
      } else if (action.type === 'retry_order_email') {
        const order = orders.find((o) => o.id === action.orderId);
        if (!order) throw new Error(`Order ${action.orderNumber} not found.`);
        const items = await onLoadOrderItems(order.id);
        await onRetryOrderEmail(order, items);
      } else if (action.type === 'adjust_stock') {
        await onAdjustStock(action.productId, action.size, action.delta, action.reason);
      } else if (action.type === 'update_product_seo') {
        const existing = products.find((p) => p.id === action.productId);
        if (!existing) throw new Error(`Product ${action.productName} not found.`);
        await onSaveProduct(
          {
            ...existing,
            seoTitle: action.seoTitle,
            seoDescription: action.seoDescription,
            tags: Array.from(new Set([...(existing.tags || []), ...action.tags])).slice(0, 20),
          },
          false,
        );
      } else if (action.type === 'apply_site_seo') {
        await onSaveSiteSettings({
          ...siteSettings,
          seoTitle: action.seoTitle,
          seoDescription: action.seoDescription,
          seoKeywords: action.seoKeywords,
          seoLastAnalyzedAt: new Date().toISOString(),
        });
      } else if (action.type === 'create_discount') {
        await onSaveDiscount({
          id: `disc-${slugify(action.code)}`,
          code: action.code,
          title: action.discountTitle,
          type: action.discountType,
          value: action.value,
          minOrderAmount: action.minOrderAmount,
          active: true,
          usageCount: 0,
        });
      } else if (action.type === 'toggle_discount') {
        const existing = discounts.find((d) => d.id === action.discountId);
        if (!existing) throw new Error(`Discount ${action.code} not found.`);
        await onSaveDiscount({ ...existing, active: action.active });
      } else if (action.type === 'update_announcement') {
        await onSaveSiteSettings({
          ...siteSettings,
          announcementEnabled: action.announcementEnabled,
          announcementText: action.announcementText,
        });
      }
      setExecutedActionIds((prev) => ({ ...prev, [action.id]: true }));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action execution failed.', 'error');
    } finally {
      setExecutingId(null);
    }
  };

  const executeAllEntryActions = async (actions: CopilotAction[]) => {
    for (const act of actions) {
      if (!executedActionIds[act.id]) {
        await executeSingleAction(act);
      }
    }
  };

  const quickPrompts = [
    'Analyze pending orders & failed confirmation emails and prepare actions to resolve them',
    'Find low-stock sizes under 5 units and recommend stock replenishment',
    'Review today’s revenue, best products & suggest a 15% promo code campaign',
    'Update website SEO title & announcement bar with top Indian streetwear keywords',
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7A6A52] mb-1">
            <Sparkles className="w-3.5 h-3.5 text-[#B5A58D]" />
            AVEZQARIO Intelligence Suite
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#111111]">
            AI Tools · Google SEO & Operations Manager
          </h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Analyze your storefront, discover high-searching India Google keywords, apply SEO tags automatically, and manage orders & inventory with AI.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-xl bg-[#EAE5DB] border border-[#DDD7CB] gap-1 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('seo')}
            className={`px-3.5 py-2 sm:py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeTab === 'seo'
                ? 'bg-[#111111] text-[#F4F1EA] shadow-sm'
                : 'text-[#444444] hover:text-[#111111] hover:bg-white/50'
            }`}
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>Google SEO Engine</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('copilot')}
            className={`px-3.5 py-2 sm:py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeTab === 'copilot'
                ? 'bg-[#111111] text-[#F4F1EA] shadow-sm'
                : 'text-[#444444] hover:text-[#111111] hover:bg-white/50'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5 shrink-0" />
            <span>AI Orders &amp; Admin</span>
          </button>
        </div>
      </div>

      {aiStatus.checked && !aiStatus.configured && (
        <div className="rounded-xl border border-[#E2B4B4] bg-[#FEF2F2] p-4 flex items-start gap-3 text-xs text-[#7F1D1D]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">GEMINI_API_KEY is not configured on the server.</p>
            <p className="mt-0.5">
              Add <span className="font-mono">GEMINI_API_KEY</span> in Settings &gt; Secrets and restart the server to enable live Google Search keyword research and AI Operations Copilot.
            </p>
          </div>
        </div>
      )}

      {/* Live Website & Operations Pulse Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
          <p className="text-[11px] text-[#666666]">Active Website SEO Keywords</p>
          <p className="font-display text-xl font-semibold text-[#111111] mt-1 tabular-nums">
            {healthMetrics.siteKeywordsCount}
          </p>
          <p className="text-[11px] text-[#777777] mt-0.5">
            {siteSettings.seoLastAnalyzedAt
              ? `Updated ${new Date(siteSettings.seoLastAnalyzedAt).toLocaleDateString('en-IN')}`
              : 'Synced to storefront <meta>'}
          </p>
        </div>
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
          <p className="text-[11px] text-[#666666]">Products Needing SEO Boost</p>
          <p className="font-display text-xl font-semibold text-[#111111] mt-1 tabular-nums">
            {healthMetrics.missingSeoCount} / {healthMetrics.activeProductsCount}
          </p>
          <p className="text-[11px] text-[#777777] mt-0.5">Missing custom title or 3+ tags</p>
        </div>
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
          <p className="text-[11px] text-[#666666]">Orders Attention Queue</p>
          <p className="font-display text-xl font-semibold text-[#111111] mt-1 tabular-nums">
            {healthMetrics.pendingOrdersCount} pending · {healthMetrics.failedEmailsCount} email fail
          </p>
          <p className="text-[11px] text-[#777777] mt-0.5">{orders.length} total orders tracked</p>
        </div>
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
          <p className="text-[11px] text-[#666666]">Low Stock Garments</p>
          <p className="font-display text-xl font-semibold text-[#111111] mt-1 tabular-nums">
            {healthMetrics.lowStockCount}
          </p>
          <p className="text-[11px] text-[#777777] mt-0.5">
            Store sales {formatINR(healthMetrics.revenue)}
          </p>
        </div>
      </div>

      {/* TAB 1: GOOGLE SEARCH KEYWORD ENGINE & AUTO-APPLY SEO */}
      {activeTab === 'seo' && (
        <div className="space-y-5">
          {/* Launchpad Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#111111] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#B5A58D]" />
                  Website Analyzer & Google Search Keyword Finder
                </h2>
                <p className="text-xs text-[#666666] mt-0.5">
                  Uses live Google Search grounding to inspect high-searching India streetwear terms and map them directly to your homepage and every product.
                </p>
              </div>
              {seoResult && (
                <button
                  type="button"
                  disabled={applyingAllSeo}
                  onClick={() => applyAllSeoToWebsiteAndCatalog(seoResult)}
                  className="h-9 px-4 rounded-lg bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#14532D] disabled:opacity-60"
                >
                  {applyingAllSeo ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  Auto-Apply All Keywords to Website & Products
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label htmlFor="ai-seo-focus" className="block text-xs font-medium text-[#555555] mb-1">
                  Collection / Keyword Focus
                </label>
                <input
                  id="ai-seo-focus"
                  value={focusTopic}
                  onChange={(e) => setFocusTopic(e.target.value)}
                  placeholder="e.g. oversized cotton tees, graphic print tees, 460 GSM hoodies India"
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-[#FAF9F6] text-xs outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label htmlFor="ai-seo-market" className="block text-xs font-medium text-[#555555] mb-1">
                  Target Google Market
                </label>
                <select
                  id="ai-seo-market"
                  value={targetMarket}
                  onChange={(e) => setTargetMarket(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs outline-none focus:border-[#111111]"
                >
                  <option value="India">India (Pan-India Google.co.in)</option>
                  <option value="Mumbai, Delhi NCR, Bengaluru India">Indian Tier-1 Metros</option>
                  <option value="India & Global Luxury Streetwear">India + Global Diaspora</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={researchingSeo}
                onClick={() => handleRunSeoAnalysis(false)}
                className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#2a2a2a] disabled:opacity-60"
              >
                {researchingSeo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5 text-[#B5A58D]" />
                )}
                {researchingSeo ? 'Searching Google & Auditing Store...' : 'Analyze Website & Find Google Keywords'}
              </button>

              <button
                type="button"
                disabled={researchingSeo}
                onClick={() => handleRunSeoAnalysis(true)}
                className="h-9 px-4 rounded-lg border border-[#111111] bg-[#FAF9F6] text-[#111111] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#EFECE4] disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#9B8566]" />
                One-Click Analyze & Auto-Add to Website
              </button>
            </div>

            {seoError && (
              <div className="rounded-lg border border-[#E2B4B4] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#9E2A2B]">
                {seoError}
              </div>
            )}
          </div>

          {/* Current Live Storefront SEO Tags Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#666666]" />
                <h3 className="text-sm font-semibold text-[#111111]">
                  Live Storefront SEO Meta & Keywords
                </h3>
              </div>
              <span className="text-[11px] text-[#666666]">
                Automatically injected into storefront HTML &lt;head&gt;
              </span>
            </div>

            <div className="rounded-lg border border-[#EAE6DE] bg-[#FAF9F6] p-3.5 space-y-1">
              <p className="text-xs font-medium text-[#1A0DAB] truncate">
                {siteSettings.seoTitle || 'AVEZQARIO — Built Different. Worn Different.'}
              </p>
              <p className="text-[11px] text-[#006621]">https://avezqario.in</p>
              <p className="text-xs text-[#4D5156] line-clamp-2">
                {siteSettings.seoDescription ||
                  'Shop AVEZQARIO luxury Indian streetwear: 280 GSM oversized tees and 460 GSM hoodies.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(siteSettings.seoKeywords || []).map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EFECE4] text-[#222222] text-[11px] font-medium"
                >
                  <Tag className="w-3 h-3 text-[#7A6A52]" />
                  {kw}
                  <button
                    type="button"
                    aria-label={`Remove site keyword ${kw}`}
                    onClick={() => handleRemoveSiteKeyword(kw)}
                    className="text-[#777777] hover:text-[#9E2A2B]"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <form onSubmit={handleAddManualSiteKeyword} className="flex gap-2 max-w-md pt-1">
              <input
                value={manualKeywordInput}
                onChange={(e) => setManualKeywordInput(e.target.value)}
                placeholder="Add custom Google keyword..."
                className="flex-1 h-8 px-3 rounded-lg border border-[#D4CEC2] text-xs outline-none focus:border-[#111111]"
              />
              <button
                type="submit"
                className="h-8 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium hover:bg-[#EFECE4]"
              >
                Add keyword
              </button>
            </form>
          </div>

          {/* Grounded Research Output */}
          {seoResult && (
            <div className="space-y-5">
              {/* Summary + Citations */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#111111]">
                      Website Audit & Google Search Strategy
                    </h3>
                    <button
                      type="button"
                      onClick={() => applySiteMetaOnly(seoResult)}
                      className="h-8 px-3 rounded-lg border border-[#D4CEC2] bg-[#FAF9F6] text-xs font-semibold text-[#111111] hover:bg-[#EFECE4]"
                    >
                      {appliedSiteSeo ? 'Applied Site Meta ✓' : 'Apply Website Meta'}
                    </button>
                  </div>
                  <p className="text-xs text-[#444444] leading-relaxed">
                    {seoResult.websiteAuditSummary}
                  </p>
                  <div className="rounded-lg border border-[#EAE6DE] bg-[#FAF9F6] p-3.5 space-y-1.5 text-xs">
                    <p>
                      <span className="font-semibold text-[#111111]">Recommended Title:</span>{' '}
                      {seoResult.siteSeo.seoTitle}
                    </p>
                    <p>
                      <span className="font-semibold text-[#111111]">Recommended Description:</span>{' '}
                      {seoResult.siteSeo.seoDescription}
                    </p>
                  </div>
                </div>

                {/* Live Google Search Sources */}
                <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#111111]">
                    Google Search Grounding Sources
                  </h3>
                  {seoResult.sources.length === 0 ? (
                    <p className="text-xs text-[#666666]">
                      Search insights synthesized from live Google query context.
                    </p>
                  ) : (
                    <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {seoResult.sources.map((src) => (
                        <li key={src.url}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-start gap-2 text-xs text-[#111111] hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#8A775C]" />
                            <span className="break-all line-clamp-2">
                              {src.title || src.url}
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* High-Searching Keywords Table */}
              <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#EAE6DE] flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111111]">
                    High-Searching Google Keywords Found ({seoResult.keywords.length})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EAE6DE] bg-[#FAF9F6] text-[#666666]">
                        <th className="py-2.5 px-4">Google Search Keyword</th>
                        <th className="py-2.5 px-4">Demand</th>
                        <th className="py-2.5 px-4">Intent</th>
                        <th className="py-2.5 px-4">Category</th>
                        <th className="py-2.5 px-4">Recommended Placement</th>
                      </tr>
                    </thead>
                    <tbody>
                      {seoResult.keywords.map((kw) => (
                        <tr key={kw.keyword} className="border-b border-[#F0ECE4]">
                          <td className="py-2.5 px-4 font-semibold text-[#111111]">{kw.keyword}</td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                kw.estimatedDemand === 'High'
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : kw.estimatedDemand === 'Rising'
                                    ? 'bg-[#FEF3C7] text-[#92400E]'
                                    : 'bg-[#F3F4F6] text-[#4B5563]'
                              }`}
                            >
                              {kw.estimatedDemand}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 capitalize text-[#555555]">{kw.searchIntent}</td>
                          <td className="py-2.5 px-4 text-[#555555]">{kw.targetCategory}</td>
                          <td className="py-2.5 px-4 text-[#666666]">{kw.placement}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Per-Product Auto-SEO Optimizations */}
              {seoResult.productOptimizations.length > 0 && (
                <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#EAE6DE] flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#111111]">
                      Catalog Product Keyword & Meta Optimizations ({seoResult.productOptimizations.length})
                    </h3>
                  </div>
                  <div className="divide-y divide-[#EFECE4]">
                    {seoResult.productOptimizations.map((rec) => {
                      const done = Boolean(appliedProductIds[rec.productId]);
                      return (
                        <div
                          key={rec.productId}
                          className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                        >
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <Package className="w-3.5 h-3.5 text-[#8A775C] shrink-0" />
                              <p className="text-sm font-semibold text-[#111111] truncate">
                                {rec.productName}
                              </p>
                            </div>
                            <p className="text-xs font-medium text-[#1A0DAB]">{rec.seoTitle}</p>
                            <p className="text-xs text-[#555555]">{rec.seoDescription}</p>
                            <div className="flex flex-wrap gap-1 pt-1">
                              {rec.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="px-2 py-0.5 rounded bg-[#EFECE4] text-[#333333] text-[10px] font-medium"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                            <p className="text-[11px] text-[#777777]">{rec.reason}</p>
                          </div>
                          <button
                            type="button"
                            disabled={done}
                            onClick={() => applySingleProductSeo(rec)}
                            className={`h-8 px-3.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                              done
                                ? 'bg-[#DCFCE7] text-[#166534]'
                                : 'bg-[#111111] text-[#F4F1EA] hover:bg-[#2a2a2a]'
                            }`}
                          >
                            {done ? 'Applied ✓' : 'Apply to Product'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AI ORDERS & ADMIN OPERATIONS COPILOT */}
      {activeTab === 'copilot' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          {/* Conversation & Action Execution Column (2/3) */}
          <div className="lg:col-span-2 min-w-0 bg-white border border-[#E3DDD2] rounded-xl flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EAE6DE] flex items-center justify-between bg-[#FAF9F6]">
              <div>
                <h2 className="text-sm font-semibold text-[#111111]">
                  AI Store & Orders Operations Console
                </h2>
                <p className="text-[11px] text-[#666666]">
                  Ask in plain English, Hinglish, or Gujarati to manage orders, stock, discounts, and SEO.
                </p>
              </div>
              {chatHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setChatHistory([])}
                  className="text-xs text-[#666666] hover:text-[#111111] inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>

            {/* Quick Prompt Chips */}
            <div className="px-5 py-3 border-b border-[#F0ECE4] flex flex-wrap gap-2 bg-white">
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={runningCopilot}
                  onClick={() => handleSendCommand(qp)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#DDD7CB] bg-[#FAF9F6] text-[11px] font-medium text-[#222222] hover:border-[#111111] text-left transition-colors"
                >
                  {qp}
                </button>
              ))}
            </div>

            {/* Chat Messages & Action Cards */}
            <div className="p-5 space-y-4 min-h-[340px] max-h-[540px] overflow-y-auto">
              {chatHistory.length === 0 ? (
                <div className="py-10 text-center max-w-md mx-auto space-y-2">
                  <Sparkles className="w-7 h-7 text-[#B5A58D] mx-auto" />
                  <p className="text-sm font-semibold text-[#111111]">
                    Ready to manage AVEZQARIO orders & storefront
                  </p>
                  <p className="text-xs text-[#666666] leading-relaxed">
                    Try a quick action above or ask things like “Confirm all placed paid orders”, “Retry failed order emails”, “Restock low sizes +10”, or “Create promo code DROP15 for 15% off”.
                  </p>
                </div>
              ) : (
                chatHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-xl p-4 space-y-3 ${
                      entry.role === 'user'
                        ? 'bg-[#111111] text-[#F4F1EA] ml-auto max-w-[85%]'
                        : 'bg-[#FAF9F6] border border-[#E3DDD2] text-[#111111]'
                    }`}
                  >
                    <p className="text-xs leading-relaxed whitespace-pre-wrap">{entry.text}</p>

                    {entry.highlights && entry.highlights.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-[#444444] border-t border-[#E3DDD2] pt-2.5">
                        {entry.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-1.5">
                            <span className="text-[#9B8566] font-bold">•</span>
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {entry.actions && entry.actions.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-[#E3DDD2]">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
                            Executable Admin Actions ({entry.actions.length})
                          </span>
                          {entry.actions.length > 1 && (
                            <button
                              type="button"
                              onClick={() => executeAllEntryActions(entry.actions!)}
                              className="h-7 px-2.5 rounded-md bg-[#166534] text-white text-[11px] font-semibold hover:bg-[#14532D]"
                            >
                              Execute All
                            </button>
                          )}
                        </div>
                        {entry.actions.map((act) => {
                          const done = Boolean(executedActionIds[act.id]);
                          const busy = executingId === act.id;
                          return (
                            <div
                              key={act.id}
                              className="rounded-lg border border-[#DDD7CB] bg-white p-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#111111]">{act.title}</p>
                                {act.description && (
                                  <p className="text-[11px] text-[#666666] mt-0.5">{act.description}</p>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={done || busy}
                                onClick={() => executeSingleAction(act)}
                                className={`h-8 px-3 rounded-lg text-[11px] font-semibold shrink-0 inline-flex items-center gap-1 ${
                                  done
                                    ? 'bg-[#DCFCE7] text-[#166534]'
                                    : 'bg-[#111111] text-[#F4F1EA] hover:bg-[#2a2a2a]'
                                }`}
                              >
                                {busy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : done ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : (
                                  <Play className="w-3 h-3" />
                                )}
                                {done ? 'Executed' : 'Execute'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}

              {copilotError && (
                <div className="rounded-lg border border-[#E2B4B4] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#9E2A2B]">
                  {copilotError}
                </div>
              )}
            </div>

            {/* Command Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendCommand();
              }}
              className="p-4 border-t border-[#EAE6DE] bg-[#FAF9F6] flex gap-2"
            >
              <input
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Tell AI what to manage (e.g. 'Confirm pending orders and create DROP15 code')..."
                className="flex-1 h-10 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs outline-none focus:border-[#111111]"
              />
              <button
                type="submit"
                disabled={runningCopilot || commandInput.trim().length < 2}
                className="h-10 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#2a2a2a] disabled:opacity-60"
              >
                {runningCopilot ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                {runningCopilot ? 'Thinking...' : 'Run'}
              </button>
            </form>
          </div>

          {/* Right Live Context Snapshot (1/3) */}
          <div className="min-w-0 space-y-4 lg:sticky lg:top-20">
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#111111]">What AI Can Manage Live</h3>
              <ul className="space-y-2 text-xs text-[#555555]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                  <span>Update order statuses, courier tracking numbers & admin notes</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                  <span>Retry failed customer confirmation emails in one click</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                  <span>Replenish low-stock sizes with inventory audit logs</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                  <span>Create or toggle promo discount codes & announcement banners</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                  <span>Update product & website Google Search SEO keywords live</span>
                </li>
              </ul>
            </div>

            <div className="bg-[#161616] text-[#F4F1EA] rounded-xl p-4 sm:p-5 space-y-2.5">
              <p className="text-[10px] tracking-[0.2em] uppercase text-[#B5A58D]">
                Live Snapshot Fed to AI
              </p>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-[#222222] p-2.5">
                  <p className="text-[#9E9B94] text-[10px]">Orders</p>
                  <p className="font-semibold tabular-nums mt-0.5">{orders.length}</p>
                </div>
                <div className="rounded-lg bg-[#222222] p-2.5">
                  <p className="text-[#9E9B94] text-[10px]">Products</p>
                  <p className="font-semibold tabular-nums mt-0.5">{products.length}</p>
                </div>
                <div className="rounded-lg bg-[#222222] p-2.5">
                  <p className="text-[#9E9B94] text-[10px]">Discounts</p>
                  <p className="font-semibold tabular-nums mt-0.5">{discounts.length}</p>
                </div>
                <div className="rounded-lg bg-[#222222] p-2.5">
                  <p className="text-[#9E9B94] text-[10px]">Customers</p>
                  <p className="font-semibold tabular-nums mt-0.5">{customersCount}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
