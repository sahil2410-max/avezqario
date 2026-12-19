import { GoogleGenAI } from '@google/genai';

export interface GroundedSource {
  url: string;
  title?: string;
}

export interface SeoKeywordSuggestion {
  keyword: string;
  searchIntent: 'transactional' | 'commercial' | 'informational' | 'trending';
  estimatedDemand: 'High' | 'Rising' | 'Niche';
  targetCategory: string;
  placement: string;
}

export interface ProductSeoRecommendation {
  productId: string;
  productName: string;
  seoTitle: string;
  seoDescription: string;
  tags: string[];
  reason: string;
}

export interface SeoResearchResult {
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

export interface AiCopilotOrderSummary {
  id: string;
  orderNumber: string;
  customerName: string;
  city: string;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  emailStatus?: string;
  trackingNumber?: string;
  carrier?: string;
  createdAt: string;
}

export interface AiCopilotProductSummary {
  id: string;
  name: string;
  sku: string;
  categoryName: string;
  price: number;
  totalStock: number;
  inventory: Record<string, number>;
  status: string;
  seoTitle?: string;
  tags?: string[];
}

export interface AiCopilotDiscountSummary {
  id: string;
  code: string;
  title: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrderAmount: number;
  active: boolean;
  usageCount: number;
}

export interface AiCopilotStoreContext {
  orders: AiCopilotOrderSummary[];
  products: AiCopilotProductSummary[];
  discounts: AiCopilotDiscountSummary[];
  siteSettings: {
    brandTagline: string;
    announcementEnabled: boolean;
    announcementText: string;
    freeShippingThreshold: number;
    seoTitle?: string;
    seoDescription?: string;
    seoKeywords?: string[];
  };
  metrics: {
    revenue: number;
    ordersCount: number;
    activeProducts: number;
    lowStockCount: number;
    subscribersCount: number;
    customersCount: number;
  };
}

export type AdminCopilotAction =
  | {
      id: string;
      type: 'update_order_status';
      title: string;
      description: string;
      orderId: string;
      orderNumber: string;
      orderStatus:
        | 'placed'
        | 'pending'
        | 'confirmed'
        | 'processing'
        | 'packed'
        | 'shipped'
        | 'out_for_delivery'
        | 'delivered'
        | 'cancelled'
        | 'refunded';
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
      size: 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';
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

export interface AdminCopilotResult {
  reply: string;
  highlights: string[];
  actions: AdminCopilotAction[];
}

const VALID_ORDER_STATUSES = new Set([
  'placed',
  'pending',
  'confirmed',
  'processing',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'refunded',
]);

const VALID_SIZES = new Set(['XS', 'S', 'M', 'L', 'XL', 'XXL']);

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function extractGoogleSearchCitations(steps: unknown): GroundedSource[] {
  if (!Array.isArray(steps)) return [];
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!block || block.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann?.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
          if (!seen.has(ann.url)) {
            seen.add(ann.url);
            sources.push({
              url: ann.url,
              title: typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim() : undefined,
            });
          }
        }
      }
    }
  }
  return sources.slice(0, 12);
}

export function parseJsonFromModelOutput<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate) as T;
}

export function normalizeSeoTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-\s]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

export function normalizeSeoResearchResult(
  raw: Record<string, unknown>,
  validProducts: Array<{ id: string; name: string; tags?: string[] }>,
  sources: GroundedSource[],
): SeoResearchResult {
  const productMap = new Map(validProducts.map((p) => [p.id, p]));
  const rawSite = (raw.siteSeo && typeof raw.siteSeo === 'object' ? raw.siteSeo : {}) as Record<
    string,
    unknown
  >;

  const seenKw = new Set<string>();
  const rawKeywordsList = Array.isArray(rawSite.seoKeywords) ? rawSite.seoKeywords : [];
  const siteKeywords: string[] = [];
  for (const item of rawKeywordsList) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().slice(0, 70);
    const key = cleaned.toLowerCase();
    if (cleaned.length >= 2 && !seenKw.has(key)) {
      seenKw.add(key);
      siteKeywords.push(cleaned);
    }
    if (siteKeywords.length >= 20) break;
  }

  const keywordSuggestions: SeoKeywordSuggestion[] = [];
  if (Array.isArray(raw.keywords)) {
    for (const item of raw.keywords) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const kw = typeof obj.keyword === 'string' ? obj.keyword.trim().slice(0, 80) : '';
      if (!kw) continue;
      const intentRaw = typeof obj.searchIntent === 'string' ? obj.searchIntent : 'commercial';
      const searchIntent = (
        ['transactional', 'commercial', 'informational', 'trending'].includes(intentRaw)
          ? intentRaw
          : 'commercial'
      ) as SeoKeywordSuggestion['searchIntent'];
      const demandRaw = typeof obj.estimatedDemand === 'string' ? obj.estimatedDemand : 'High';
      const estimatedDemand = (
        ['High', 'Rising', 'Niche'].includes(demandRaw) ? demandRaw : 'High'
      ) as SeoKeywordSuggestion['estimatedDemand'];
      keywordSuggestions.push({
        keyword: kw,
        searchIntent,
        estimatedDemand,
        targetCategory:
          typeof obj.targetCategory === 'string' && obj.targetCategory.trim()
            ? obj.targetCategory.trim().slice(0, 60)
            : 'All Streetwear',
        placement:
          typeof obj.placement === 'string' && obj.placement.trim()
            ? obj.placement.trim().slice(0, 80)
            : 'Homepage & Product Meta',
      });
      if (keywordSuggestions.length >= 16) break;
    }
  }

  // Ensure siteKeywords also inherits top suggested keywords if sparse
  for (const k of keywordSuggestions) {
    if (siteKeywords.length >= 20) break;
    const low = k.keyword.toLowerCase();
    if (!seenKw.has(low)) {
      seenKw.add(low);
      siteKeywords.push(k.keyword);
    }
  }

  const productOptimizations: ProductSeoRecommendation[] = [];
  if (Array.isArray(raw.productOptimizations)) {
    for (const item of raw.productOptimizations) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const productId = typeof obj.productId === 'string' ? obj.productId.trim() : '';
      const matched = productMap.get(productId);
      if (!matched) continue;

      const tagsSet = new Set<string>(
        (matched.tags ?? []).map((t) => normalizeSeoTag(t)).filter(Boolean),
      );
      if (Array.isArray(obj.tags)) {
        for (const t of obj.tags) {
          if (typeof t === 'string') {
            const norm = normalizeSeoTag(t);
            if (norm) tagsSet.add(norm);
          }
        }
      }

      const seoTitle =
        typeof obj.seoTitle === 'string' && obj.seoTitle.trim()
          ? obj.seoTitle.trim().slice(0, 140)
          : matched.name.slice(0, 140);
      const seoDescription =
        typeof obj.seoDescription === 'string' && obj.seoDescription.trim()
          ? obj.seoDescription.trim().slice(0, 320)
          : `${matched.name} by AVEZQARIO — heavyweight luxury Indian streetwear.`;

      productOptimizations.push({
        productId: matched.id,
        productName: matched.name,
        seoTitle,
        seoDescription,
        tags: Array.from(tagsSet).slice(0, 15),
        reason:
          typeof obj.reason === 'string' && obj.reason.trim()
            ? obj.reason.trim().slice(0, 160)
            : 'Aligned with high-intent Indian streetwear Google search queries.',
      });
    }
  }

  return {
    websiteAuditSummary:
      typeof raw.websiteAuditSummary === 'string' && raw.websiteAuditSummary.trim()
        ? raw.websiteAuditSummary.trim().slice(0, 900)
        : 'Completed Google Search keyword audit for AVEZQARIO.',
    siteSeo: {
      seoTitle:
        typeof rawSite.seoTitle === 'string' && rawSite.seoTitle.trim()
          ? rawSite.seoTitle.trim().slice(0, 140)
          : 'AVEZQARIO — Heavyweight Oversized Tees & 460 GSM Hoodies India',
      seoDescription:
        typeof rawSite.seoDescription === 'string' && rawSite.seoDescription.trim()
          ? rawSite.seoDescription.trim().slice(0, 320)
          : 'Shop AVEZQARIO luxury Indian streetwear: 280 GSM oversized tees, architectural graphic tees, and 460 GSM French terry hoodies with pan-India express delivery.',
      seoKeywords: siteKeywords,
    },
    keywords: keywordSuggestions,
    productOptimizations,
    sources,
    analyzedAt: new Date().toISOString(),
  };
}

export function normalizeCopilotResult(
  raw: Record<string, unknown>,
  context: AiCopilotStoreContext,
): AdminCopilotResult {
  const orderById = new Map(context.orders.map((o) => [o.id, o]));
  const productById = new Map(context.products.map((p) => [p.id, p]));
  const discountById = new Map(context.discounts.map((d) => [d.id, d]));

  const reply =
    typeof raw.reply === 'string' && raw.reply.trim()
      ? raw.reply.trim()
      : 'Review the suggested store insights and operational actions below.';

  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
        .map((h) => h.trim().slice(0, 220))
        .slice(0, 6)
    : [];

  const actions: AdminCopilotAction[] = [];
  if (Array.isArray(raw.actions)) {
    for (let idx = 0; idx < raw.actions.length; idx += 1) {
      const item = raw.actions[idx];
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const type = typeof obj.type === 'string' ? obj.type : '';
      const id = `act-${Date.now()}-${idx + 1}`;
      const title =
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim().slice(0, 100)
          : 'Recommended Admin Action';
      const description =
        typeof obj.description === 'string' && obj.description.trim()
          ? obj.description.trim().slice(0, 220)
          : '';

      if (type === 'update_order_status') {
        const orderId = typeof obj.orderId === 'string' ? obj.orderId.trim() : '';
        const order = orderById.get(orderId);
        const orderStatus = typeof obj.orderStatus === 'string' ? obj.orderStatus.trim() : '';
        if (order && VALID_ORDER_STATUSES.has(orderStatus)) {
          actions.push({
            id,
            type: 'update_order_status',
            title,
            description,
            orderId: order.id,
            orderNumber: order.orderNumber,
            orderStatus: orderStatus as AdminCopilotAction extends { type: 'update_order_status' }
              ? never
              : any,
          });
        }
      } else if (type === 'update_order_tracking') {
        const orderId = typeof obj.orderId === 'string' ? obj.orderId.trim() : '';
        const order = orderById.get(orderId);
        const carrier = typeof obj.carrier === 'string' ? obj.carrier.trim().slice(0, 80) : '';
        const trackingNumber =
          typeof obj.trackingNumber === 'string' ? obj.trackingNumber.trim().slice(0, 120) : '';
        const trackingUrl =
          typeof obj.trackingUrl === 'string' && obj.trackingUrl.startsWith('http')
            ? obj.trackingUrl.trim().slice(0, 500)
            : undefined;
        if (order && carrier && trackingNumber) {
          actions.push({
            id,
            type: 'update_order_tracking',
            title,
            description,
            orderId: order.id,
            orderNumber: order.orderNumber,
            carrier,
            trackingNumber,
            trackingUrl,
          });
        }
      } else if (type === 'add_order_note') {
        const orderId = typeof obj.orderId === 'string' ? obj.orderId.trim() : '';
        const order = orderById.get(orderId);
        const adminNotes =
          typeof obj.adminNotes === 'string' ? obj.adminNotes.trim().slice(0, 1000) : '';
        if (order && adminNotes) {
          actions.push({
            id,
            type: 'add_order_note',
            title,
            description,
            orderId: order.id,
            orderNumber: order.orderNumber,
            adminNotes,
          });
        }
      } else if (type === 'retry_order_email') {
        const orderId = typeof obj.orderId === 'string' ? obj.orderId.trim() : '';
        const order = orderById.get(orderId);
        if (order) {
          actions.push({
            id,
            type: 'retry_order_email',
            title,
            description,
            orderId: order.id,
            orderNumber: order.orderNumber,
          });
        }
      } else if (type === 'adjust_stock') {
        const productId = typeof obj.productId === 'string' ? obj.productId.trim() : '';
        const product = productById.get(productId);
        const size = typeof obj.size === 'string' ? obj.size.trim().toUpperCase() : '';
        const delta = Math.trunc(Number(obj.delta));
        const reason =
          typeof obj.reason === 'string' && obj.reason.trim()
            ? obj.reason.trim().slice(0, 140)
            : 'AI inventory replenishment';
        if (product && VALID_SIZES.has(size) && Number.isFinite(delta) && delta !== 0 && Math.abs(delta) <= 500) {
          actions.push({
            id,
            type: 'adjust_stock',
            title,
            description,
            productId: product.id,
            productName: product.name,
            size: size as 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL',
            delta,
            reason,
          });
        }
      } else if (type === 'update_product_seo') {
        const productId = typeof obj.productId === 'string' ? obj.productId.trim() : '';
        const product = productById.get(productId);
        const seoTitle =
          typeof obj.seoTitle === 'string' ? obj.seoTitle.trim().slice(0, 140) : '';
        const seoDescription =
          typeof obj.seoDescription === 'string' ? obj.seoDescription.trim().slice(0, 320) : '';
        const tags = Array.isArray(obj.tags)
          ? Array.from(
              new Set(
                obj.tags
                  .filter((t): t is string => typeof t === 'string')
                  .map((t) => normalizeSeoTag(t))
                  .filter(Boolean),
              ),
            ).slice(0, 15)
          : [];
        if (product && seoTitle) {
          actions.push({
            id,
            type: 'update_product_seo',
            title,
            description,
            productId: product.id,
            productName: product.name,
            seoTitle,
            seoDescription: seoDescription || `${product.name} — AVEZQARIO India streetwear.`,
            tags,
          });
        }
      } else if (type === 'apply_site_seo') {
        const seoTitle =
          typeof obj.seoTitle === 'string' ? obj.seoTitle.trim().slice(0, 140) : '';
        const seoDescription =
          typeof obj.seoDescription === 'string' ? obj.seoDescription.trim().slice(0, 320) : '';
        const seoKeywords = Array.isArray(obj.seoKeywords)
          ? obj.seoKeywords
              .filter((k): k is string => typeof k === 'string' && k.trim().length > 1)
              .map((k) => k.trim().slice(0, 70))
              .slice(0, 20)
          : [];
        if (seoTitle || seoKeywords.length > 0) {
          actions.push({
            id,
            type: 'apply_site_seo',
            title,
            description,
            seoTitle: seoTitle || context.siteSettings.seoTitle || 'AVEZQARIO — Luxury Indian Streetwear',
            seoDescription:
              seoDescription ||
              context.siteSettings.seoDescription ||
              'Heavyweight 280 GSM oversized tees and 460 GSM hoodies crafted in India.',
            seoKeywords,
          });
        }
      } else if (type === 'create_discount') {
        const code =
          typeof obj.code === 'string'
            ? obj.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30)
            : '';
        const discountType = obj.discountType === 'fixed' ? 'fixed' : 'percentage';
        const value = Math.round(Number(obj.value));
        const minOrderAmount = Math.max(0, Math.round(Number(obj.minOrderAmount) || 0));
        const discountTitle =
          typeof obj.discountTitle === 'string' && obj.discountTitle.trim()
            ? obj.discountTitle.trim().slice(0, 120)
            : `${discountType === 'percentage' ? `${value}% off` : `₹${value} off`} campaign`;
        const validPct = discountType === 'percentage' && value > 0 && value <= 90;
        const validFix = discountType === 'fixed' && value > 0 && value <= 50000;
        if (code.length >= 2 && (validPct || validFix)) {
          actions.push({
            id,
            type: 'create_discount',
            title,
            description,
            code,
            discountTitle,
            discountType,
            value,
            minOrderAmount,
          });
        }
      } else if (type === 'toggle_discount') {
        const discountId = typeof obj.discountId === 'string' ? obj.discountId.trim() : '';
        const disc = discountById.get(discountId);
        if (disc && typeof obj.active === 'boolean') {
          actions.push({
            id,
            type: 'toggle_discount',
            title,
            description,
            discountId: disc.id,
            code: disc.code,
            active: obj.active,
          });
        }
      } else if (type === 'update_announcement') {
        const announcementText =
          typeof obj.announcementText === 'string' ? obj.announcementText.trim().slice(0, 200) : '';
        if (announcementText) {
          actions.push({
            id,
            type: 'update_announcement',
            title,
            description,
            announcementEnabled:
              typeof obj.announcementEnabled === 'boolean' ? obj.announcementEnabled : true,
            announcementText,
          });
        }
      }
      if (actions.length >= 10) break;
    }
  }

  return { reply, highlights, actions };
}

async function withGeminiTimeout<T>(promise: Promise<T>, ms = 40000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Gemini request timed out. Please retry in a moment.'));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const errObj = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : {};
  const dataObj =
    typeof errObj['data$'] === 'object' && errObj['data$'] !== null
      ? (errObj['data$'] as Record<string, unknown>)
      : {};
  const nestedError =
    typeof dataObj.error === 'object' && dataObj.error !== null
      ? (dataObj.error as Record<string, unknown>)
      : {};
  const httpMeta =
    typeof dataObj.httpMeta === 'object' && dataObj.httpMeta !== null
      ? (dataObj.httpMeta as Record<string, unknown>)
      : {};
  const httpResp =
    typeof httpMeta.response === 'object' && httpMeta.response !== null
      ? (httpMeta.response as Record<string, unknown>)
      : {};

  const statusRaw = Number(
    errObj.statusCode ?? errObj.status ?? httpResp.status ?? nestedError.code ?? 502,
  );
  const rawMessage = String(
    nestedError.message ?? (err instanceof Error ? err.message : err ?? 'AI request failed.'),
  );
  const lower = rawMessage.toLowerCase();

  if (
    statusRaw === 429 ||
    lower.includes('exceeded your current quota') ||
    lower.includes('too_many_requests') ||
    lower.includes('resource_exhausted')
  ) {
    return {
      status: 429,
      message:
        'Gemini API quota or rate limit reached right now. Please wait 30 seconds or check your Gemini API plan in Settings > Secrets.',
    };
  }
  if (lower.includes('timed out')) {
    return {
      status: 504,
      message: 'AI request took too long to respond. Please retry.',
    };
  }
  if (statusRaw === 401 || statusRaw === 403 || lower.includes('api key')) {
    return {
      status: 502,
      message: 'Gemini API authentication failed. Verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return {
    status: 502,
    message: rawMessage.slice(0, 240) || 'Unable to complete AI request.',
  };
}

export async function runSeoKeywordResearch(params: {
  focusTopic?: string;
  targetMarket?: string;
  siteSettings: {
    brandTagline?: string;
    heroHeadline?: string;
    storyHeadline?: string;
    seoTitle?: string;
    seoDescription?: string;
    seoKeywords?: string[];
  };
  categories: Array<{ id: string; name: string }>;
  products: Array<{
    id: string;
    name: string;
    categoryName: string;
    gsm?: string;
    fit?: string;
    description: string;
    regularPrice: number;
    salePrice?: number | null;
    seoTitle?: string;
    seoDescription?: string;
    tags?: string[];
  }>;
}): Promise<SeoResearchResult> {
  const ai = getGeminiClient();
  const targetMarket = params.targetMarket?.trim() || 'India';
  const focusTopic = params.focusTopic?.trim() || 'luxury oversized t-shirts, heavyweight graphic tees, and 460 GSM hoodies';

  const catalogDigest = params.products.slice(0, 25).map((p) => ({
    id: p.id,
    name: p.name,
    category: p.categoryName,
    gsm: p.gsm || '',
    fit: p.fit || '',
    priceInr: p.salePrice || p.regularPrice,
    currentSeoTitle: p.seoTitle || '',
    currentTags: p.tags || [],
    summary: p.description.slice(0, 160),
  }));

  // Single fast Google Search grounded interaction returning structured SEO JSON + url_citation sources
  const singlePrompt = `You are AVEZQARIO's senior e-commerce SEO strategist.
First, use Google Search to research current high-volume, high-buyer-intent search keywords in ${targetMarket} for AVEZQARIO (a luxury Indian streetwear label).
Store tagline: ${params.siteSettings.brandTagline || 'BUILT DIFFERENT. WORN DIFFERENT.'}
Hero headline: ${params.siteSettings.heroHeadline || 'DEFINE YOUR OWN STYLE.'}
Categories: ${params.categories.map((c) => c.name).join(', ')}
Owner focus topic: ${focusTopic}

Current Storefront SEO:
${JSON.stringify({
  seoTitle: params.siteSettings.seoTitle || '',
  seoDescription: params.siteSettings.seoDescription || '',
  seoKeywords: params.siteSettings.seoKeywords || [],
})}

AVEZQARIO Catalog (MUST preserve exact productId strings):
${JSON.stringify(catalogDigest)}

Return ONLY valid raw JSON (no markdown commentary outside JSON) matching this exact structure:
{
  "websiteAuditSummary": "3-4 sentence audit of current site SEO & top India search opportunities",
  "siteSeo": {
    "seoTitle": "<=70 chars keyword-rich storefront title",
    "seoDescription": "<=160 chars luxury streetwear meta description with India delivery",
    "seoKeywords": ["12 to 18 natural high-volume India streetwear keywords"]
  },
  "keywords": [
    {
      "keyword": "search term",
      "searchIntent": "transactional" | "commercial" | "informational" | "trending",
      "estimatedDemand": "High" | "Rising" | "Niche",
      "targetCategory": "Oversized T-Shirts | Hoodies | Graphic Tees | All Streetwear",
      "placement": "Homepage Meta & Product Tags"
    }
  ],
  "productOptimizations": [
    {
      "productId": "exact id from catalog above",
      "seoTitle": "<=75 chars keyword-rich title",
      "seoDescription": "<=160 chars compelling description",
      "tags": ["5 to 8 lowercase-kebab-case tags"],
      "reason": "1 sentence explanation"
    }
  ]
}
Include an optimization entry for EVERY product in the catalog JSON above.`;

  const groundedInteraction = await withGeminiTimeout(
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: singlePrompt,
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'low' },
      store: false,
    }),
    42000,
  );

  const citations = extractGoogleSearchCitations(groundedInteraction.steps);
  const parsed = parseJsonFromModelOutput<Record<string, unknown>>(
    groundedInteraction.output_text || '{}',
  );
  return normalizeSeoResearchResult(parsed, params.products, citations);
}

const ADMIN_COPILOT_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    highlights: { type: 'array', items: { type: 'string' } },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: [
              'update_order_status',
              'update_order_tracking',
              'add_order_note',
              'retry_order_email',
              'adjust_stock',
              'update_product_seo',
              'apply_site_seo',
              'create_discount',
              'toggle_discount',
              'update_announcement',
            ],
          },
          title: { type: 'string' },
          description: { type: 'string' },
          orderId: { type: 'string' },
          orderStatus: { type: 'string' },
          carrier: { type: 'string' },
          trackingNumber: { type: 'string' },
          trackingUrl: { type: 'string' },
          adminNotes: { type: 'string' },
          productId: { type: 'string' },
          size: { type: 'string' },
          delta: { type: 'number' },
          reason: { type: 'string' },
          seoTitle: { type: 'string' },
          seoDescription: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          seoKeywords: { type: 'array', items: { type: 'string' } },
          code: { type: 'string' },
          discountTitle: { type: 'string' },
          discountType: { type: 'string', enum: ['percentage', 'fixed'] },
          value: { type: 'number' },
          minOrderAmount: { type: 'number' },
          discountId: { type: 'string' },
          active: { type: 'boolean' },
          announcementEnabled: { type: 'boolean' },
          announcementText: { type: 'string' },
        },
        required: ['type', 'title', 'description'],
      },
    },
  },
  required: ['reply', 'highlights', 'actions'],
};

export async function runAdminCopilot(params: {
  command: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  storeContext: AiCopilotStoreContext;
}): Promise<AdminCopilotResult> {
  const ai = getGeminiClient();

  const historyDigest = (params.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Admin' : 'AI'}: ${m.text.slice(0, 300)}`)
    .join('\n');

  const prompt = `You are the AVEZQARIO AI Operations & Orders Manager Copilot.
You help the store administrator analyze sales, orders, failed confirmation emails, inventory stock levels, promo codes, and website SEO, AND propose exact executable admin actions referencing real IDs from the live store context.

LIVE STORE CONTEXT:
${JSON.stringify({
  metrics: params.storeContext.metrics,
  siteSettings: params.storeContext.siteSettings,
  orders: params.storeContext.orders.slice(0, 30),
  products: params.storeContext.products.slice(0, 30),
  discounts: params.storeContext.discounts.slice(0, 20),
})}

${historyDigest ? `RECENT CONVERSATION:\n${historyDigest}\n` : ''}
ADMIN REQUEST:
${params.command.trim()}

Strict Rules:
- Only cite and emit action payloads using exact orderId, productId, or discountId values present in LIVE STORE CONTEXT.
- Never invent customer names, order numbers, or financial figures not present in LIVE STORE CONTEXT.
- If the admin asks to manage orders (e.g. confirm placed orders, retry failed emails, add tracking, update statuses), include clear, accurate action objects in actions[].
- If the admin asks to fix low stock or run promos or update SEO/keywords/announcements, emit exact adjust_stock, create_discount, toggle_discount, apply_site_seo, update_product_seo, or update_announcement actions.
- If a question only asks for analysis/reporting and no mutation was requested, actions[] can be empty or contain optional helpful next steps.
- Respond in concise, executive English (and match Gujarati/Hinglish clarity if the user writes in Gujarati/Hinglish, while keeping JSON fields clean English).`;

  const interaction = await withGeminiTimeout(
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: ADMIN_COPILOT_SCHEMA,
      },
      store: false,
    }),
    35000,
  );

  const parsed = parseJsonFromModelOutput<Record<string, unknown>>(interaction.output_text || '{}');
  return normalizeCopilotResult(parsed, params.storeContext);
}
