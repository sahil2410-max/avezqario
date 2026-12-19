import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALLOWED_CURRENCIES,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  FALLBACK_FX_RATES,
  calculateOrderBreakdown,
  createDefaultRates,
  formatCurrencyPrice,
  getEnabledMarkets,
  getMarketForCountry,
  isSupportedCountry,
  mergeGlobalSellingConfig,
  normalizeCountryCode,
  resolveProductMarketPrice,
  sanitizeCountryPricingMap,
} from '../src/utils/globalSelling';
import { SEED_PRODUCTS } from '../src/data/seedCatalog';
import type {
  CountryCode,
  CurrencyCode,
  FxRateEntry,
  GlobalSellingConfig,
  OrderBreakdown,
  Product,
} from '../src/types';

export interface FxSyncResult {
  rates: Record<CurrencyCode, FxRateEntry>;
  source: 'live_api' | 'cached' | 'fallback';
  lastSyncedAt: string;
  nextRefreshAt: string;
  providerName: string;
  warning?: string;
}

export interface AuthoritativeQuoteItem {
  productId: string;
  productName: string;
  sku: string;
  unitPriceInr: number;
  unitPriceLocal: number;
  currency: CurrencyCode;
  pricingSource: 'manual' | 'fx_fallback';
  compareAtPriceLocal?: number | null;
  discountPercent?: number;
  quantity: number;
}

export interface AuthoritativeOrderQuote {
  breakdown: OrderBreakdown;
  items: AuthoritativeQuoteItem[];
  config: GlobalSellingConfig;
}

export interface PendingRazorpayOrderRecord {
  razorpayOrderId: string;
  userId: string;
  countryCode: CountryCode;
  expectedCurrency: CurrencyCode;
  expectedAmountMinor: number;
  expectedTotalLocal: number;
  inrTotalAmount: number;
  exchangeRate: number;
  createdAt: number;
}

export interface AlternativeGatewayInfo {
  name: string;
  bestFor: string;
  currencies: CurrencyCode[];
  requirement: string;
}

export interface RazorpayCapabilities {
  configured: boolean;
  keyId: string | null;
  internationalApproved: boolean;
  approvedCurrencies: CurrencyCode[];
  supportedDomesticCurrencies: CurrencyCode[];
  alternativeGateways: AlternativeGatewayInfo[];
}

export const ALTERNATIVE_GATEWAYS: AlternativeGatewayInfo[] = [
  {
    name: 'Stripe',
    bestFor: 'US, UK, Canada, Australia & UAE cards, Apple Pay, Google Pay',
    currencies: ['USD', 'GBP', 'CAD', 'AUD', 'AED', 'INR'],
    requirement: 'Requires US/UK/UAE/Singapore Stripe entity or Stripe India invite-only export onboarding.',
  },
  {
    name: 'PayPal Commerce Platform',
    bestFor: 'Global buyer trust & wallet checkout in US, UK, CA, AU',
    currencies: ['USD', 'GBP', 'CAD', 'AUD'],
    requirement: 'PayPal Business India account linked with PAN, GSTIN, and export bank account (Note: INR domestic checkout not supported on PayPal).',
  },
  {
    name: 'PayGlocal',
    bestFor: 'Indian D2C apparel exporters accepting multi-currency global cards with FIRC automation',
    currencies: ['USD', 'GBP', 'CAD', 'AUD', 'AED'],
    requirement: 'Indian merchant onboarding with IEC, AD Code, and LUT/GSTIN documentation.',
  },
];

const FX_PROVIDER_URL = 'https://open.er-api.com/v6/latest/INR';
const FX_PROVIDER_NAME = 'ExchangeRate-API (open.er-api.com)';
const FX_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour cache
const CATALOG_CACHE_TTL_MS = 60 * 1000; // 1 minute Firestore sync cache

let fxCache: {
  rates: Record<CurrencyCode, FxRateEntry>;
  lastSyncedAtMs: number;
  lastSyncedAtIso: string;
  source: 'live_api' | 'fallback';
} | null = null;

let catalogCache: {
  byId: Map<string, Product>;
  fetchedAtMs: number;
} | null = null;

let firestoreConfigCache: {
  config: GlobalSellingConfig;
  fetchedAtMs: number;
} | null = null;

const PAYMENT_INTENTS_PATH = path.resolve(process.cwd(), '.data', 'payment-intents.json');
const PAYMENT_INTENT_TTL_MS = 24 * 60 * 60 * 1000;
const pendingRazorpayOrders = new Map<string, PendingRazorpayOrderRecord>();
const verifiedPaymentIds = new Map<string, number>();

function loadPaymentIntentsStore(): void {
  try {
    if (!fs.existsSync(PAYMENT_INTENTS_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(PAYMENT_INTENTS_PATH, 'utf8')) as {
      pending?: Record<string, PendingRazorpayOrderRecord>;
      verified?: Record<string, number>;
    };
    const cutoff = Date.now() - PAYMENT_INTENT_TTL_MS;
    for (const [id, rec] of Object.entries(raw.pending || {})) {
      if (rec && typeof rec.createdAt === 'number' && rec.createdAt >= cutoff) {
        pendingRazorpayOrders.set(id, rec);
      }
    }
    for (const [payId, ts] of Object.entries(raw.verified || {})) {
      if (typeof ts === 'number' && ts >= cutoff) {
        verifiedPaymentIds.set(payId, ts);
      }
    }
  } catch {
    // ignore corrupt store file; start clean
  }
}

function savePaymentIntentsStore(): void {
  try {
    const cutoff = Date.now() - PAYMENT_INTENT_TTL_MS;
    for (const [id, rec] of pendingRazorpayOrders.entries()) {
      if (rec.createdAt < cutoff) pendingRazorpayOrders.delete(id);
    }
    for (const [payId, ts] of verifiedPaymentIds.entries()) {
      if (ts < cutoff) verifiedPaymentIds.delete(payId);
    }
    const dir = path.dirname(PAYMENT_INTENTS_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const tmp = `${PAYMENT_INTENTS_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(
      tmp,
      JSON.stringify(
        {
          pending: Object.fromEntries(pendingRazorpayOrders.entries()),
          verified: Object.fromEntries(verifiedPaymentIds.entries()),
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    fs.renameSync(tmp, PAYMENT_INTENTS_PATH);
  } catch {
    // non-fatal on read-only filesystem
  }
}

loadPaymentIntentsStore();

function readFirebaseProjectConfig(): { projectId: string; databaseId: string } {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
    return {
      projectId: parsed.projectId || '',
      databaseId: parsed.firestoreDatabaseId || '(default)',
    };
  } catch {
    return { projectId: '', databaseId: '(default)' };
  }
}

type FirestoreValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
};

export function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDocument(doc: { fields?: Record<string, FirestoreValue> } | null | undefined): Record<string, unknown> | null {
  if (!doc || !doc.fields) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

async function fetchPublicFirestoreDoc(docPath: string): Promise<Record<string, unknown> | null> {
  const { projectId, databaseId } = readFirebaseProjectConfig();
  if (!projectId) return null;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${docPath}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, FirestoreValue> };
    return decodeFirestoreDocument(json);
  } catch {
    return null;
  }
}

async function fetchPublicFirestoreCollection(collectionName: string, pageSize = 100): Promise<Record<string, unknown>[]> {
  const { projectId, databaseId } = readFirebaseProjectConfig();
  if (!projectId) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${collectionName}?pageSize=${pageSize}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const json = (await res.json()) as { documents?: Array<{ fields?: Record<string, FirestoreValue> }> };
    return (json.documents || [])
      .map((doc) => decodeFirestoreDocument(doc))
      .filter((d): d is Record<string, unknown> => Boolean(d));
  } catch {
    return [];
  }
}

export async function fetchLiveFxRates(forceSync = false): Promise<FxSyncResult> {
  const nowMs = Date.now();
  if (!forceSync && fxCache && nowMs - fxCache.lastSyncedAtMs < FX_CACHE_TTL_MS) {
    return {
      rates: fxCache.rates,
      source: fxCache.source === 'live_api' ? 'cached' : 'fallback',
      lastSyncedAt: fxCache.lastSyncedAtIso,
      nextRefreshAt: new Date(fxCache.lastSyncedAtMs + FX_CACHE_TTL_MS).toISOString(),
      providerName: FX_PROVIDER_NAME,
    };
  }

  try {
    const res = await fetch(FX_PROVIDER_URL, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) {
      throw new Error(`FX API HTTP ${res.status}`);
    }
    const payload = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    const apiRates = payload?.rates;
    if (!apiRates || typeof apiRates !== 'object') {
      throw new Error('Malformed FX rate payload');
    }

    const nowIso = new Date().toISOString();
    const nextRates = createDefaultRates(nowIso);
    for (const cur of ALLOWED_CURRENCIES) {
      if (cur === 'INR') {
        nextRates.INR = {
          currency: 'INR',
          baseRateFromInr: 1,
          manualOverrideRate: null,
          source: 'base',
          lastSyncedAt: nowIso,
        };
        continue;
      }
      const val = Number(apiRates[cur]);
      if (!Number.isFinite(val) || val <= 0) {
        throw new Error(`Missing or invalid rate for ${cur}`);
      }
      nextRates[cur] = {
        currency: cur,
        baseRateFromInr: Number(val.toFixed(6)),
        manualOverrideRate: null,
        source: 'live_api',
        lastSyncedAt: nowIso,
      };
    }

    fxCache = {
      rates: nextRates,
      lastSyncedAtMs: nowMs,
      lastSyncedAtIso: nowIso,
      source: 'live_api',
    };

    return {
      rates: nextRates,
      source: 'live_api',
      lastSyncedAt: nowIso,
      nextRefreshAt: new Date(nowMs + FX_CACHE_TTL_MS).toISOString(),
      providerName: FX_PROVIDER_NAME,
    };
  } catch (err) {
    const fallbackIso = fxCache?.lastSyncedAtIso || new Date().toISOString();
    const fallbackRates = fxCache?.rates || createDefaultRates(fallbackIso);
    const warning =
      err instanceof Error
        ? `Live FX provider unreachable (${err.message}). Using safe cached/fallback rates.`
        : 'Live FX provider unreachable. Using safe fallback rates.';

    if (!fxCache) {
      fxCache = {
        rates: fallbackRates,
        lastSyncedAtMs: nowMs - FX_CACHE_TTL_MS + 5 * 60 * 1000, // Retry after 5 mins on failure
        lastSyncedAtIso: fallbackIso,
        source: 'fallback',
      };
    }

    return {
      rates: fallbackRates,
      source: 'fallback',
      lastSyncedAt: fallbackIso,
      nextRefreshAt: new Date(nowMs + 5 * 60 * 1000).toISOString(),
      providerName: FX_PROVIDER_NAME,
      warning,
    };
  }
}

export async function loadAuthoritativeGlobalConfig(options?: {
  forceFxSync?: boolean;
  bypassCache?: boolean;
}): Promise<{ config: GlobalSellingConfig; fxSync: FxSyncResult }> {
  const fxSync = await fetchLiveFxRates(Boolean(options?.forceFxSync));
  const now = Date.now();

  let baseConfig = DEFAULT_GLOBAL_SELLING_CONFIG;
  if (!options?.bypassCache && firestoreConfigCache && now - firestoreConfigCache.fetchedAtMs < CATALOG_CACHE_TTL_MS) {
    baseConfig = firestoreConfigCache.config;
  } else {
    const remote = await fetchPublicFirestoreDoc('globalSellingConfig/main');
    if (remote) {
      baseConfig = mergeGlobalSellingConfig(DEFAULT_GLOBAL_SELLING_CONFIG, remote as Partial<GlobalSellingConfig>);
    }
    firestoreConfigCache = { config: baseConfig, fetchedAtMs: now };
  }

  // Merge latest live FX base rates while preserving admin manual overrides
  const mergedRates = { ...baseConfig.rates };
  for (const cur of ALLOWED_CURRENCIES) {
    const existing = baseConfig.rates?.[cur];
    const fresh = fxSync.rates[cur];
    mergedRates[cur] = {
      currency: cur,
      baseRateFromInr: fresh?.baseRateFromInr || existing?.baseRateFromInr || FALLBACK_FX_RATES[cur],
      manualOverrideRate: existing?.manualOverrideRate ?? null,
      source:
        typeof existing?.manualOverrideRate === 'number' && existing.manualOverrideRate > 0
          ? 'manual_override'
          : fresh.source,
      lastSyncedAt: fresh.lastSyncedAt,
    };
  }

  return {
    config: {
      ...baseConfig,
      rates: mergedRates,
    },
    fxSync,
  };
}

export async function loadAuthoritativeCatalog(bypassCache = false): Promise<Map<string, Product>> {
  const now = Date.now();
  if (!bypassCache && catalogCache && now - catalogCache.fetchedAtMs < CATALOG_CACHE_TTL_MS) {
    return catalogCache.byId;
  }

  const byId = new Map<string, Product>();
  for (const p of SEED_PRODUCTS) {
    byId.set(p.id, p);
  }

  const remoteProducts = await fetchPublicFirestoreCollection('products', 120);
  for (const doc of remoteProducts) {
    const id = typeof doc.id === 'string' ? doc.id : '';
    const reg = Number(doc.regularPrice);
    if (!id || !Number.isFinite(reg) || reg <= 0) continue;
    const sale = doc.salePrice === null || doc.salePrice === undefined ? null : Number(doc.salePrice);
    const compare =
      doc.compareAtPrice === null || doc.compareAtPrice === undefined
        ? null
        : Number(doc.compareAtPrice);
    const countryPricing = sanitizeCountryPricingMap(
      doc.countryPricing as Product['countryPricing'],
    );
    byId.set(id, {
      id,
      name: String(doc.name || id),
      slug: String(doc.slug || id),
      sku: String(doc.sku || 'AVZ-SKU'),
      categoryId: String(doc.categoryId || 'cat-oversized'),
      categoryName: String(doc.categoryName || 'Oversized T-Shirts'),
      description: String(doc.description || ''),
      gsm: doc.gsm ? String(doc.gsm) : undefined,
      fit: doc.fit ? String(doc.fit) : undefined,
      status: doc.status === 'draft' ? 'draft' : 'active',
      weightKg: typeof doc.weightKg === 'number' && doc.weightKg > 0 ? doc.weightKg : undefined,
      regularPrice: reg,
      salePrice: sale !== null && Number.isFinite(sale) && sale > 0 && sale <= reg ? sale : null,
      compareAtPrice: compare !== null && Number.isFinite(compare) && compare > 0 ? compare : null,
      countryPricing: Object.keys(countryPricing).length > 0 ? countryPricing : undefined,
      images: Array.isArray(doc.images) ? doc.images.map(String) : [],
      sizes: Array.isArray(doc.sizes) ? (doc.sizes as Product['sizes']) : ['M'],
      colors: Array.isArray(doc.colors) ? doc.colors.map(String) : ['Black'],
      inventory: (doc.inventory && typeof doc.inventory === 'object' ? doc.inventory : {}) as Product['inventory'],
      available: doc.available !== false,
      isNewArrival: Boolean(doc.isNewArrival),
      isBestSeller: Boolean(doc.isBestSeller),
      isFeatured: Boolean(doc.isFeatured),
    });
  }

  catalogCache = { byId, fetchedAtMs: now };
  return byId;
}

const geoIpCache = new Map<string, { rawCountry: string | null; expiresAt: number }>();

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '').trim();
  if (!clean || clean === 'unknown' || clean === '::1' || clean === '127.0.0.1' || clean === 'localhost') {
    return true;
  }
  if (/^(10\.|192\.168\.|169\.254\.|0\.)/.test(clean)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(clean)) return true;
  if (/^(fc|fd|fe80):/i.test(clean)) return true;
  return false;
}

export async function detectCountryFromRequest(params: {
  headers: Record<string, string | string[] | undefined>;
  clientIp?: string;
  config: GlobalSellingConfig;
}): Promise<{
  countryCode: CountryCode;
  currency: CurrencyCode;
  marketName: string;
  detectedRawCountry: string | null;
  supported: boolean;
  source: 'proxy_header' | 'ip_geo_api' | 'default_fallback';
}> {
  const enabledMarkets = getEnabledMarkets(params.config);
  const enabledSet = new Set(enabledMarkets.map((m) => m.code));
  const configuredDefault = normalizeCountryCode(params.config.defaultCountry || 'IN');
  const fallbackCountry: CountryCode = enabledSet.has(configuredDefault) ? configuredDefault : 'IN';
  const fallbackMarket = getMarketForCountry(params.config, fallbackCountry);

  if (params.config.autoDetectCountry === false) {
    return {
      countryCode: fallbackCountry,
      currency: fallbackMarket.currency,
      marketName: fallbackMarket.name,
      detectedRawCountry: null,
      supported: true,
      source: 'default_fallback',
    };
  }

  const headerKeys = [
    'cf-ipcountry',
    'x-vercel-ip-country',
    'x-appengine-country',
    'x-country-code',
    'x-geo-country',
  ];
  let rawCountry: string | null = null;
  let source: 'proxy_header' | 'ip_geo_api' | 'default_fallback' = 'default_fallback';

  for (const key of headerKeys) {
    const val = params.headers[key];
    const str = Array.isArray(val) ? val[0] : val;
    if (typeof str === 'string' && /^[A-Za-z]{2}$/.test(str.trim())) {
      const code = str.trim().toUpperCase();
      if (code !== 'XX' && code !== 'T1') {
        rawCountry = code;
        source = 'proxy_header';
        break;
      }
    }
  }

  const ip = (params.clientIp || '').split(',')[0].trim();
  if (!rawCountry && ip && !isPrivateOrLocalIp(ip)) {
    const cached = geoIpCache.get(ip);
    if (cached && cached.expiresAt > Date.now()) {
      rawCountry = cached.rawCountry;
      if (rawCountry) source = 'ip_geo_api';
    } else {
      try {
        const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`, {
          signal: AbortSignal.timeout(2000),
        });
        if (res.ok) {
          const data = (await res.json()) as { success?: boolean; country_code?: string };
          if (data?.success && typeof data.country_code === 'string' && /^[A-Za-z]{2}$/.test(data.country_code)) {
            rawCountry = data.country_code.toUpperCase();
            source = 'ip_geo_api';
          }
        }
      } catch {
        // Safe fallback to default country when geo provider is unreachable
      }
      if (geoIpCache.size >= 500) {
        const firstKey = geoIpCache.keys().next().value;
        if (firstKey) geoIpCache.delete(firstKey);
      }
      geoIpCache.set(ip, { rawCountry, expiresAt: Date.now() + 30 * 60 * 1000 });
    }
  }

  if (rawCountry && isSupportedCountry(rawCountry) && enabledSet.has(rawCountry)) {
    const matched = getMarketForCountry(params.config, rawCountry);
    return {
      countryCode: matched.code,
      currency: matched.currency,
      marketName: matched.name,
      detectedRawCountry: rawCountry,
      supported: true,
      source,
    };
  }

  return {
    countryCode: fallbackCountry,
    currency: fallbackMarket.currency,
    marketName: fallbackMarket.name,
    detectedRawCountry: rawCountry,
    supported: rawCountry ? enabledSet.has(rawCountry as CountryCode) : false,
    source: 'default_fallback',
  };
}

export class QuoteValidationError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function buildAuthoritativeServerOrderQuote(params: {
  items: unknown;
  countryCode: unknown;
  discountId?: unknown;
  overrideShippingInr?: number | null;
  catalogOverride?: Map<string, Product>;
  configOverride?: GlobalSellingConfig;
}): Promise<AuthoritativeOrderQuote> {
  if (!Array.isArray(params.items) || params.items.length === 0 || params.items.length > 50) {
    throw new QuoteValidationError(400, 'EMPTY_CART', 'At least one valid item is required.');
  }

  const normalizedCountry = normalizeCountryCode(params.countryCode);
  const loaded = params.configOverride
    ? { config: params.configOverride }
    : await loadAuthoritativeGlobalConfig();
  const config = loaded.config;

  if (normalizedCountry !== 'IN') {
    const market = config.markets[normalizedCountry];
    if (!config.internationalEnabled || !market?.enabled) {
      throw new QuoteValidationError(
        400,
        'MARKET_DISABLED',
        `Shipping to ${market?.name || normalizedCountry} is currently disabled.`,
      );
    }
  }

  const catalog = params.catalogOverride || (await loadAuthoritativeCatalog());
  const resolvedItems: AuthoritativeQuoteItem[] = [];

  for (const rawItem of params.items) {
    if (!rawItem || typeof rawItem !== 'object') {
      throw new QuoteValidationError(400, 'INVALID_ITEM', 'Malformed cart item payload.');
    }
    const item = rawItem as { productId?: unknown; quantity?: unknown };
    const productId = typeof item.productId === 'string' ? item.productId.trim() : '';
    const quantity = Math.floor(Number(item.quantity));
    if (!productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 20) {
      throw new QuoteValidationError(400, 'INVALID_QUANTITY', 'Each cart item must have quantity between 1 and 20.');
    }
    const product = catalog.get(productId);
    if (!product) {
      throw new QuoteValidationError(400, 'UNKNOWN_PRODUCT', `Product "${productId}" was not found in the active catalog.`);
    }
    const marketInfo = getMarketForCountry(config, normalizedCountry);
    const resolvedPrice = resolveProductMarketPrice(product, normalizedCountry, config);
    if (!product.available || !resolvedPrice.availableInMarket || !resolvedPrice.priceConfigured) {
      throw new QuoteValidationError(
        400,
        'PRODUCT_UNAVAILABLE_IN_MARKET',
        `"${product.name}" is currently unavailable in ${marketInfo.name}.`,
      );
    }
    resolvedItems.push({
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      unitPriceInr: resolvedPrice.inrEquivalent,
      unitPriceLocal: resolvedPrice.effectivePrice,
      currency: resolvedPrice.currency,
      pricingSource: resolvedPrice.source,
      compareAtPriceLocal: resolvedPrice.compareAtPrice,
      discountPercent: resolvedPrice.discountPercent,
      quantity,
    });
  }

  // Optional Firestore discount verification by ID (public get allowed by Firestore rules)
  let discountInr = 0;
  if (typeof params.discountId === 'string' && /^[a-zA-Z0-9_\-]{1,128}$/.test(params.discountId.trim())) {
    const discDoc = await fetchPublicFirestoreDoc(`discounts/${params.discountId.trim()}`);
    if (discDoc && discDoc.active === true) {
      const subtotalInr = resolvedItems.reduce((s, i) => s + i.unitPriceInr * i.quantity, 0);
      const minOrder = Number(discDoc.minOrderAmount) || 0;
      if (subtotalInr >= minOrder) {
        const val = Number(discDoc.value) || 0;
        if (discDoc.type === 'percentage' && val > 0 && val <= 80) {
          discountInr = Math.round((subtotalInr * val) / 100);
        } else if (discDoc.type === 'fixed' && val > 0) {
          discountInr = Math.min(subtotalInr, Math.round(val));
        }
      }
    }
  }

  const productList = Array.from(catalog.values());
  const breakdown = calculateOrderBreakdown({
    items: resolvedItems.map((i) => ({
      productId: i.productId,
      unitPrice: i.unitPriceInr,
      quantity: i.quantity,
    })),
    products: productList,
    countryCode: normalizedCountry,
    config,
    discountInr,
    overrideShippingInr: params.overrideShippingInr,
  });

  // Ensure international breakdowns record exact country metadata
  const market = getMarketForCountry(config, normalizedCountry);
  breakdown.countryCode = market.code;
  breakdown.countryName = market.name;

  return {
    breakdown,
    items: resolvedItems,
    config,
  };
}

export function getRazorpayCapabilities(env: NodeJS.ProcessEnv = process.env): RazorpayCapabilities {
  const keyId = env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = env.RAZORPAY_KEY_SECRET?.trim() || '';
  const configured = Boolean(keyId && keySecret);
  const internationalApproved = configured && env.RAZORPAY_INTERNATIONAL_APPROVED?.trim().toLowerCase() === 'true';

  let approvedForeign: CurrencyCode[] = [];
  if (internationalApproved) {
    const rawList = env.RAZORPAY_APPROVED_CURRENCIES?.trim();
    if (rawList) {
      approvedForeign = rawList
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter((c): c is CurrencyCode => c !== 'INR' && (ALLOWED_CURRENCIES as string[]).includes(c));
    } else {
      approvedForeign = ['USD', 'GBP', 'CAD', 'AUD', 'AED'];
    }
  }

  const approvedCurrencies: CurrencyCode[] = configured ? ['INR', ...approvedForeign] : [];
  return {
    configured,
    keyId: configured ? keyId : null,
    internationalApproved,
    approvedCurrencies,
    supportedDomesticCurrencies: ['INR'],
    alternativeGateways: ALTERNATIVE_GATEWAYS,
  };
}

export function recordPendingRazorpayOrder(record: PendingRazorpayOrderRecord): void {
  pendingRazorpayOrders.set(record.razorpayOrderId, record);
  savePaymentIntentsStore();
}

export function isPaymentIdVerified(razorpayPaymentId: string): boolean {
  return verifiedPaymentIds.has(razorpayPaymentId);
}

export function markPaymentIdVerified(razorpayPaymentId: string, verifiedAt = Date.now()): void {
  verifiedPaymentIds.set(razorpayPaymentId, verifiedAt);
  savePaymentIntentsStore();
}

export function getPendingRazorpayOrder(razorpayOrderId: string): PendingRazorpayOrderRecord | undefined {
  return pendingRazorpayOrders.get(razorpayOrderId);
}

export async function verifyRazorpayAccountCapabilities(params: {
  keyId: string;
  keySecret: string;
  internationalApproved: boolean;
  probeForeignCurrency?: CurrencyCode;
}): Promise<{
  ok: boolean;
  credentialsValid: boolean;
  internationalProbeSupported: boolean | null;
  probedCurrency?: CurrencyCode;
  message: string;
  rawGatewayNote?: string;
}> {
  const authHeader = Buffer.from(`${params.keyId}:${params.keySecret}`).toString('base64');
  try {
    const listRes = await fetch('https://api.razorpay.com/v1/orders?count=1', {
      headers: { Authorization: `Basic ${authHeader}` },
      signal: AbortSignal.timeout(7000),
    });
    if (!listRes.ok) {
      const text = await listRes.text();
      return {
        ok: false,
        credentialsValid: false,
        internationalProbeSupported: null,
        message: 'Razorpay rejected RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET.',
        rawGatewayNote: text.slice(0, 240),
      };
    }

    if (!params.internationalApproved) {
      return {
        ok: true,
        credentialsValid: true,
        internationalProbeSupported: false,
        message:
          'Razorpay domestic INR credentials verified. International checkout stays disabled until RAZORPAY_INTERNATIONAL_APPROVED=true is set after Razorpay approves your export account.',
      };
    }

    const currency = params.probeForeignCurrency && params.probeForeignCurrency !== 'INR' ? params.probeForeignCurrency : 'USD';
    const probeRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: 100,
        currency,
        receipt: `avz_probe_${Date.now()}`,
        notes: { purpose: 'merchant_currency_check', brand: 'AVEZQARIO' },
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (!probeRes.ok) {
      const errText = await probeRes.text();
      return {
        ok: false,
        credentialsValid: true,
        internationalProbeSupported: false,
        probedCurrency: currency,
        message: `Razorpay rejected test order in ${currency}. Your Razorpay merchant account does not yet have ${currency} international processing enabled.`,
        rawGatewayNote: errText.slice(0, 260),
      };
    }

    return {
      ok: true,
      credentialsValid: true,
      internationalProbeSupported: true,
      probedCurrency: currency,
      message: `Razorpay credentials and live ${currency} multi-currency order creation verified.`,
    };
  } catch (err) {
    return {
      ok: false,
      credentialsValid: false,
      internationalProbeSupported: null,
      message: err instanceof Error ? `Unable to reach Razorpay API: ${err.message}` : 'Unable to reach Razorpay API.',
    };
  }
}

export async function verifyRazorpaySignatureAndPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  userId: string;
  keyId: string;
  keySecret: string;
}): Promise<
  | {
      verified: true;
      alreadyVerified?: boolean;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      amount: number;
      amountMinor: number;
      currency: CurrencyCode;
      paymentStatus: string;
    }
  | {
      verified: false;
      status: number;
      error: string;
    }
> {
  const expectedHex = crypto
    .createHmac('sha256', params.keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const receivedBuf = Buffer.from(params.razorpaySignature, 'utf8');
  if (expectedBuf.length !== receivedBuf.length || !crypto.timingSafeEqual(expectedBuf, receivedBuf)) {
    return { verified: false, status: 400, error: 'Payment signature verification failed.' };
  }

  const pending = pendingRazorpayOrders.get(params.razorpayOrderId);
  if (pending && pending.userId !== params.userId) {
    return { verified: false, status: 403, error: 'Payment order belongs to a different account.' };
  }

  if (verifiedPaymentIds.has(params.razorpayPaymentId)) {
    return {
      verified: false,
      status: 409,
      error: 'This payment has already been verified and processed.',
    };
  }

  const authHeader = Buffer.from(`${params.keyId}:${params.keySecret}`).toString('base64');
  try {
    const [orderRes, payRes] = await Promise.all([
      fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(params.razorpayOrderId)}`, {
        headers: { Authorization: `Basic ${authHeader}` },
        signal: AbortSignal.timeout(7000),
      }),
      fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(params.razorpayPaymentId)}`, {
        headers: { Authorization: `Basic ${authHeader}` },
        signal: AbortSignal.timeout(7000),
      }),
    ]);

    if (!orderRes.ok || !payRes.ok) {
      return {
        verified: false,
        status: 502,
        error: 'Unable to confirm payment details with Razorpay gateway.',
      };
    }

    const rzpOrder = (await orderRes.json()) as { id: string; amount: number; currency: string };
    const rzpPayment = (await payRes.json()) as {
      id: string;
      order_id: string;
      amount: number;
      currency: string;
      status: string;
    };

    const payCurrency = String(rzpPayment.currency || '').toUpperCase() as CurrencyCode;
    const ordCurrency = String(rzpOrder.currency || '').toUpperCase() as CurrencyCode;

    if (rzpPayment.order_id !== params.razorpayOrderId) {
      return { verified: false, status: 400, error: 'Razorpay payment does not belong to this order.' };
    }
    if (rzpPayment.amount !== rzpOrder.amount || payCurrency !== ordCurrency) {
      return { verified: false, status: 400, error: 'Payment amount or currency mismatch detected.' };
    }
    if (pending && (rzpOrder.amount !== pending.expectedAmountMinor || ordCurrency !== pending.expectedCurrency)) {
      return {
        verified: false,
        status: 400,
        error: `Gateway amount/currency mismatch (expected ${pending.expectedCurrency} ${pending.expectedTotalLocal}).`,
      };
    }
    if (rzpPayment.status !== 'captured' && rzpPayment.status !== 'authorized') {
      return {
        verified: false,
        status: 400,
        error: `Payment is not completed (gateway status: ${rzpPayment.status}).`,
      };
    }

    verifiedPaymentIds.set(params.razorpayPaymentId, Date.now());
    savePaymentIntentsStore();
    return {
      verified: true,
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: params.razorpayPaymentId,
      amount: Number((rzpPayment.amount / 100).toFixed(2)),
      amountMinor: rzpPayment.amount,
      currency: payCurrency,
      paymentStatus: rzpPayment.status,
    };
  } catch {
    return {
      verified: false,
      status: 502,
      error: 'Network error while verifying payment with Razorpay.',
    };
  }
}

export function formatServerCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  return formatCurrencyPrice(amount, currency);
}
