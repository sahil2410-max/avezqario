import type {
  CartItem,
  CountryCode,
  CountryProductPricing,
  CurrencyCode,
  DutyMode,
  FxRateEntry,
  FxRoundingRule,
  GlobalPricingMode,
  GlobalSellingConfig,
  MarketCountryConfig,
  OrderBreakdown,
  Product,
  ResolvedProductPrice,
  ShippingAddressInput,
} from '../types';
import { INDIAN_STATES } from '../data/seedCatalog';

export const ALLOWED_COUNTRY_CODES: CountryCode[] = ['IN', 'US', 'GB', 'CA', 'AU', 'AE'];
export const ALLOWED_CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'GBP', 'CAD', 'AUD', 'AED'];

export interface CountryLocaleMeta {
  code: CountryCode;
  name: string;
  currency: CurrencyCode;
  symbol: string;
  flag: string;
  dialCode: string;
  phonePlaceholder: string;
  postalLabel: string;
  postalPlaceholder: string;
  postalRequired: boolean;
  regionLabel: string;
  regionOptions?: string[];
  defaultRegion: string;
}

export const US_STATES = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware',
  'District of Columbia', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa',
  'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota',
  'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey',
  'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon',
  'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah',
  'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming',
];

export const CA_PROVINCES = [
  'Alberta', 'British Columbia', 'Manitoba', 'New Brunswick', 'Newfoundland and Labrador',
  'Northwest Territories', 'Nova Scotia', 'Nunavut', 'Ontario', 'Prince Edward Island',
  'Quebec', 'Saskatchewan', 'Yukon',
];

export const AU_STATES = [
  'Australian Capital Territory', 'New South Wales', 'Northern Territory', 'Queensland',
  'South Australia', 'Tasmania', 'Victoria', 'Western Australia',
];

export const AE_EMIRATES = [
  'Abu Dhabi', 'Ajman', 'Dubai', 'Fujairah', 'Ras Al Khaimah', 'Sharjah', 'Umm Al Quwain',
];

export const COUNTRY_META: Record<CountryCode, CountryLocaleMeta> = {
  IN: {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    symbol: '₹',
    flag: '🇮🇳',
    dialCode: '+91',
    phonePlaceholder: '+91 9876543210',
    postalLabel: 'PIN Code',
    postalPlaceholder: '395007',
    postalRequired: true,
    regionLabel: 'State',
    regionOptions: INDIAN_STATES,
    defaultRegion: 'Gujarat',
  },
  US: {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    symbol: '$',
    flag: '🇺🇸',
    dialCode: '+1',
    phonePlaceholder: '+1 415 555 0192',
    postalLabel: 'ZIP Code',
    postalPlaceholder: '10001',
    postalRequired: true,
    regionLabel: 'State',
    regionOptions: US_STATES,
    defaultRegion: 'New York',
  },
  GB: {
    code: 'GB',
    name: 'United Kingdom',
    currency: 'GBP',
    symbol: '£',
    flag: '🇬🇧',
    dialCode: '+44',
    phonePlaceholder: '+44 7700 900077',
    postalLabel: 'Postcode',
    postalPlaceholder: 'SW1A 1AA',
    postalRequired: true,
    regionLabel: 'County / Region',
    defaultRegion: 'Greater London',
  },
  CA: {
    code: 'CA',
    name: 'Canada',
    currency: 'CAD',
    symbol: 'C$',
    flag: '🇨🇦',
    dialCode: '+1',
    phonePlaceholder: '+1 416 555 0148',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'M5V 2T6',
    postalRequired: true,
    regionLabel: 'Province',
    regionOptions: CA_PROVINCES,
    defaultRegion: 'Ontario',
  },
  AU: {
    code: 'AU',
    name: 'Australia',
    currency: 'AUD',
    symbol: 'A$',
    flag: '🇦🇺',
    dialCode: '+61',
    phonePlaceholder: '+61 412 345 678',
    postalLabel: 'Postcode',
    postalPlaceholder: '2000',
    postalRequired: true,
    regionLabel: 'State / Territory',
    regionOptions: AU_STATES,
    defaultRegion: 'New South Wales',
  },
  AE: {
    code: 'AE',
    name: 'United Arab Emirates',
    currency: 'AED',
    symbol: 'AED ',
    flag: '🇦🇪',
    dialCode: '+971',
    phonePlaceholder: '+971 50 123 4567',
    postalLabel: 'PO Box / Area Code (Optional)',
    postalPlaceholder: 'PO Box 12345 (Optional)',
    postalRequired: false,
    regionLabel: 'Emirate',
    regionOptions: AE_EMIRATES,
    defaultRegion: 'Dubai',
  },
};

export const FALLBACK_FX_RATES: Record<CurrencyCode, number> = {
  INR: 1,
  USD: 0.0119,
  GBP: 0.0094,
  CAD: 0.0165,
  AUD: 0.0184,
  AED: 0.0437,
};

export const DEFAULT_MARKETS: Record<CountryCode, MarketCountryConfig> = {
  IN: {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    symbol: '₹',
    flag: '🇮🇳',
    enabled: true,
    isDefault: true,
    shippingBaseInr: 199,
    shippingPerKgInr: 0,
    freeShippingThresholdInr: 2999,
    estimatedDelivery: '3–6 business days',
    taxPercent: 0, // Domestic MRP is GST-inclusive
    dutyMode: 'DDP',
    ddpDutyPercent: 0,
  },
  US: {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    symbol: '$',
    flag: '🇺🇸',
    enabled: true,
    isDefault: false,
    shippingBaseInr: 1950,
    shippingPerKgInr: 750,
    freeShippingThresholdInr: 18000,
    estimatedDelivery: '5–9 business days via DHL / FedEx',
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 12,
  },
  GB: {
    code: 'GB',
    name: 'United Kingdom',
    currency: 'GBP',
    symbol: '£',
    flag: '🇬🇧',
    enabled: true,
    isDefault: false,
    shippingBaseInr: 1750,
    shippingPerKgInr: 680,
    freeShippingThresholdInr: 16500,
    estimatedDelivery: '5–8 business days via International Air Express',
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 12,
  },
  CA: {
    code: 'CA',
    name: 'Canada',
    currency: 'CAD',
    symbol: 'C$',
    flag: '🇨🇦',
    enabled: true,
    isDefault: false,
    shippingBaseInr: 2050,
    shippingPerKgInr: 790,
    freeShippingThresholdInr: 18500,
    estimatedDelivery: '6–10 business days via DHL / FedEx',
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 14,
  },
  AU: {
    code: 'AU',
    name: 'Australia',
    currency: 'AUD',
    symbol: 'A$',
    flag: '🇦🇺',
    enabled: true,
    isDefault: false,
    shippingBaseInr: 1850,
    shippingPerKgInr: 720,
    freeShippingThresholdInr: 17500,
    estimatedDelivery: '5–9 business days via International Express',
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 10,
  },
  AE: {
    code: 'AE',
    name: 'United Arab Emirates',
    currency: 'AED',
    symbol: 'AED ',
    flag: '🇦🇪',
    enabled: true,
    isDefault: false,
    shippingBaseInr: 1250,
    shippingPerKgInr: 480,
    freeShippingThresholdInr: 12000,
    estimatedDelivery: '3–6 business days via Aramex / DHL Express',
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 5,
  },
};

export function createDefaultRates(nowIso = new Date().toISOString()): Record<CurrencyCode, FxRateEntry> {
  return {
    INR: { currency: 'INR', baseRateFromInr: 1, manualOverrideRate: null, source: 'base', lastSyncedAt: nowIso },
    USD: { currency: 'USD', baseRateFromInr: FALLBACK_FX_RATES.USD, manualOverrideRate: null, source: 'fallback', lastSyncedAt: nowIso },
    GBP: { currency: 'GBP', baseRateFromInr: FALLBACK_FX_RATES.GBP, manualOverrideRate: null, source: 'fallback', lastSyncedAt: nowIso },
    CAD: { currency: 'CAD', baseRateFromInr: FALLBACK_FX_RATES.CAD, manualOverrideRate: null, source: 'fallback', lastSyncedAt: nowIso },
    AUD: { currency: 'AUD', baseRateFromInr: FALLBACK_FX_RATES.AUD, manualOverrideRate: null, source: 'fallback', lastSyncedAt: nowIso },
    AED: { currency: 'AED', baseRateFromInr: FALLBACK_FX_RATES.AED, manualOverrideRate: null, source: 'fallback', lastSyncedAt: nowIso },
  };
}

export const DEFAULT_GLOBAL_SELLING_CONFIG: GlobalSellingConfig = {
  id: 'main',
  internationalEnabled: true,
  defaultCountry: 'IN',
  pricingMode: 'manual_with_fx_fallback',
  autoDetectCountry: true,
  fxMarginPercent: 2.5,
  roundingRule: '0.99',
  activeDutyMode: 'DDU',
  dutyDisclosureText:
    'Import duties, VAT, and local customs clearance fees (if applicable) are collected directly by the carrier upon delivery in your destination country.',
  shippingProvider: 'manual_rates',
  markets: DEFAULT_MARKETS,
  rates: createDefaultRates('2026-01-01T00:00:00.000Z'),
  exportDocs: {
    iecCode: '',
    adCode: '',
    lutNumber: '',
    gstin: '',
    defaultHsnCode: '61091000',
    originCountry: 'India',
    exportZeroRatedLut: true,
    commercialInvoiceDeclaration:
      'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct. Origin: Surat, Gujarat, India.',
    shipperCityState: 'Surat, Gujarat, India',
  },
};

export function isSupportedCountry(code: unknown): code is CountryCode {
  return typeof code === 'string' && (ALLOWED_COUNTRY_CODES as string[]).includes(code.toUpperCase());
}

export function normalizeCountryCode(code: unknown): CountryCode {
  if (typeof code === 'string') {
    const upper = code.trim().toUpperCase();
    if ((ALLOWED_COUNTRY_CODES as string[]).includes(upper)) {
      return upper as CountryCode;
    }
  }
  return 'IN';
}

export function getEffectiveFxRate(
  config: GlobalSellingConfig,
  currency: CurrencyCode,
): { baseRate: number; effectiveRate: number; source: FxRateEntry['source'] } {
  if (currency === 'INR') {
    return { baseRate: 1, effectiveRate: 1, source: 'base' };
  }
  const entry = config.rates?.[currency];
  const hasManual =
    typeof entry?.manualOverrideRate === 'number' &&
    Number.isFinite(entry.manualOverrideRate) &&
    entry.manualOverrideRate > 0;
  const baseRate = hasManual
    ? Number(entry!.manualOverrideRate)
    : entry && typeof entry.baseRateFromInr === 'number' && entry.baseRateFromInr > 0
      ? entry.baseRateFromInr
      : FALLBACK_FX_RATES[currency];
  const margin = Math.max(0, Math.min(25, Number(config.fxMarginPercent) || 0));
  const effectiveRate = hasManual ? baseRate : baseRate * (1 + margin / 100);
  return {
    baseRate,
    effectiveRate,
    source: hasManual ? 'manual_override' : entry?.source || 'fallback',
  };
}

export function applyRoundingRule(rawValue: number, currency: CurrencyCode, rule: FxRoundingRule): number {
  if (!Number.isFinite(rawValue) || rawValue <= 0) return 0;
  if (currency === 'INR') {
    return Math.round(rawValue);
  }

  switch (rule) {
    case 'nearest_1':
      return Math.max(1, Math.round(rawValue));
    case 'nearest_5': {
      const rounded = Math.round(rawValue / 5) * 5;
      return Math.max(1, rounded);
    }
    case '0.99': {
      const whole = Math.floor(rawValue);
      return Number((Math.max(0, whole) + 0.99).toFixed(2));
    }
    case '0.95': {
      const whole = Math.floor(rawValue);
      return Number((Math.max(0, whole) + 0.95).toFixed(2));
    }
    case 'none':
    default:
      return Number(rawValue.toFixed(2));
  }
}

export function convertInrAmount(
  amountInr: number,
  currency: CurrencyCode,
  config: GlobalSellingConfig,
  options?: { applyPsychologicalRounding?: boolean },
): number {
  const safeInr = Number.isFinite(amountInr) ? Math.max(0, amountInr) : 0;
  if (safeInr === 0) return 0;
  if (currency === 'INR') {
    return Math.round(safeInr);
  }
  const { effectiveRate } = getEffectiveFxRate(config, currency);
  const converted = safeInr * effectiveRate;
  if (options?.applyPsychologicalRounding !== false) {
    return applyRoundingRule(converted, currency, config.roundingRule || 'none');
  }
  return Number(converted.toFixed(2));
}

export function roundMarketAmount(value: number, currency: CurrencyCode): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return currency === 'INR' ? Math.round(value) : Number(value.toFixed(2));
}

export function resolveProductMarketPrice(
  product: Pick<
    Product,
    'regularPrice' | 'salePrice' | 'compareAtPrice' | 'countryPricing' | 'available'
  >,
  countryCode: CountryCode,
  config: GlobalSellingConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
): ResolvedProductPrice {
  const normalizedCountry = normalizeCountryCode(countryCode);
  const market = getMarketForCountry(config, normalizedCountry);
  const targetCountry = market.code;
  const currency = market.currency;
  const pricingMode: GlobalPricingMode = config.pricingMode || 'manual_with_fx_fallback';
  const marketRule = product.countryPricing?.[targetCountry];

  const baseInrRegular = Math.max(0, Number(product.regularPrice) || 0);
  const baseInrSale =
    typeof product.salePrice === 'number' &&
    Number.isFinite(product.salePrice) &&
    product.salePrice > 0 &&
    product.salePrice < baseInrRegular
      ? product.salePrice
      : null;
  const baseInrCompare =
    typeof product.compareAtPrice === 'number' &&
    Number.isFinite(product.compareAtPrice) &&
    product.compareAtPrice > 0
      ? product.compareAtPrice
      : null;

  const { effectiveRate } = getEffectiveFxRate(config, currency);
  const countryRuleEnabled = marketRule ? marketRule.enabled !== false : true;
  const baseProductAvailable = product.available !== false;

  if (targetCountry === 'IN') {
    const inRule = product.countryPricing?.IN;
    const reg =
      inRule && typeof inRule.regularPrice === 'number' && inRule.regularPrice > 0
        ? Math.round(inRule.regularPrice)
        : Math.round(baseInrRegular);
    const saleCandidate =
      inRule && typeof inRule.salePrice === 'number' && inRule.salePrice > 0
        ? Math.round(inRule.salePrice)
        : baseInrSale !== null
          ? Math.round(baseInrSale)
          : null;
    const sale = saleCandidate !== null && saleCandidate > 0 && saleCandidate < reg ? saleCandidate : null;
    const effectivePrice = sale !== null ? sale : reg;

    const compCandidate =
      inRule && typeof inRule.compareAtPrice === 'number' && inRule.compareAtPrice > 0
        ? Math.round(inRule.compareAtPrice)
        : baseInrCompare !== null
          ? Math.round(baseInrCompare)
          : null;
    const strikeCandidate = Math.max(
      compCandidate !== null && compCandidate > effectivePrice ? compCandidate : 0,
      sale !== null && reg > effectivePrice ? reg : 0,
    );
    const compareAtPrice = strikeCandidate > effectivePrice ? strikeCandidate : null;
    const discountPercent =
      compareAtPrice !== null && compareAtPrice > effectivePrice
        ? Math.round(((compareAtPrice - effectivePrice) / compareAtPrice) * 100)
        : 0;

    return {
      countryCode: 'IN',
      currency: 'INR',
      availableInMarket: baseProductAvailable && (inRule ? inRule.enabled !== false : true) && effectivePrice > 0,
      hasManualPrice: true,
      priceConfigured: effectivePrice > 0,
      source: 'manual',
      regularPrice: reg,
      salePrice: sale,
      compareAtPrice,
      effectivePrice,
      discountPercent,
      inrEquivalent: effectivePrice,
    };
  }

  // International markets: manual pricing ALWAYS wins and is never overwritten by FX!
  const hasManualRegular =
    Boolean(marketRule) &&
    typeof marketRule?.regularPrice === 'number' &&
    Number.isFinite(marketRule.regularPrice) &&
    marketRule.regularPrice > 0;

  if (hasManualRegular && marketRule) {
    const reg = roundMarketAmount(marketRule.regularPrice, currency);
    const rawSale =
      typeof marketRule.salePrice === 'number' &&
      Number.isFinite(marketRule.salePrice) &&
      marketRule.salePrice > 0
        ? roundMarketAmount(marketRule.salePrice, currency)
        : null;
    const sale = rawSale !== null && rawSale < reg ? rawSale : null;
    const effectivePrice = sale !== null ? sale : reg;

    const rawCompare =
      typeof marketRule.compareAtPrice === 'number' &&
      Number.isFinite(marketRule.compareAtPrice) &&
      marketRule.compareAtPrice > 0
        ? roundMarketAmount(marketRule.compareAtPrice, currency)
        : null;
    const strikeCandidate = Math.max(
      rawCompare !== null && rawCompare > effectivePrice ? rawCompare : 0,
      sale !== null && reg > effectivePrice ? reg : 0,
    );
    const compareAtPrice = strikeCandidate > effectivePrice ? strikeCandidate : null;
    const discountPercent =
      compareAtPrice !== null && compareAtPrice > effectivePrice
        ? Math.round(((compareAtPrice - effectivePrice) / compareAtPrice) * 100)
        : 0;
    const inrEquivalent =
      effectiveRate > 0 ? Math.max(1, Math.round(effectivePrice / effectiveRate)) : Math.round(baseInrRegular);

    return {
      countryCode: targetCountry,
      currency,
      availableInMarket: baseProductAvailable && countryRuleEnabled && effectivePrice > 0,
      hasManualPrice: true,
      priceConfigured: effectivePrice > 0,
      source: 'manual',
      regularPrice: reg,
      salePrice: sale,
      compareAtPrice,
      effectivePrice,
      discountPercent,
      inrEquivalent,
    };
  }

  // No manual country price entered
  if (pricingMode === 'manual_only') {
    return {
      countryCode: targetCountry,
      currency,
      availableInMarket: false,
      hasManualPrice: false,
      priceConfigured: false,
      source: 'fx_fallback',
      regularPrice: 0,
      salePrice: null,
      compareAtPrice: null,
      effectivePrice: 0,
      discountPercent: 0,
      inrEquivalent: 0,
    };
  }

  // FX fallback from India INR pricing (applied dynamically without mutating product records)
  const inrEffective = baseInrSale !== null ? baseInrSale : baseInrRegular;
  const inrStrike = Math.max(
    baseInrCompare !== null && baseInrCompare > inrEffective ? baseInrCompare : 0,
    baseInrSale !== null && baseInrRegular > inrEffective ? baseInrRegular : 0,
  );
  const regLocal = convertInrAmount(baseInrRegular, currency, config, { applyPsychologicalRounding: true });
  const effectiveLocal = convertInrAmount(inrEffective, currency, config, { applyPsychologicalRounding: true });
  const convertedStrike =
    inrStrike > inrEffective
      ? convertInrAmount(inrStrike, currency, config, { applyPsychologicalRounding: true })
      : null;
  const compareAtPrice =
    convertedStrike !== null && convertedStrike > effectiveLocal ? convertedStrike : null;
  const salePrice = baseInrSale !== null && effectiveLocal < regLocal ? effectiveLocal : null;
  const discountPercent =
    compareAtPrice !== null && compareAtPrice > effectiveLocal
      ? Math.round(((compareAtPrice - effectiveLocal) / compareAtPrice) * 100)
      : 0;

  return {
    countryCode: targetCountry,
    currency,
    availableInMarket: baseProductAvailable && countryRuleEnabled && effectiveLocal > 0,
    hasManualPrice: false,
    priceConfigured: effectiveLocal > 0,
    source: 'fx_fallback',
    regularPrice: regLocal,
    salePrice,
    compareAtPrice,
    effectivePrice: effectiveLocal,
    discountPercent,
    inrEquivalent: Math.round(inrEffective),
  };
}

export function sanitizeCountryPricingMap(
  raw: Partial<Record<CountryCode, Partial<CountryProductPricing>>> | null | undefined,
): Partial<Record<CountryCode, CountryProductPricing>> {
  const result: Partial<Record<CountryCode, CountryProductPricing>> = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const code of ALLOWED_COUNTRY_CODES) {
    const entry = raw[code];
    if (!entry || typeof entry !== 'object') continue;
    const currency = COUNTRY_META[code].currency;
    const reg =
      typeof entry.regularPrice === 'number' && Number.isFinite(entry.regularPrice) && entry.regularPrice > 0
        ? roundMarketAmount(entry.regularPrice, currency)
        : 0;
    const sale =
      typeof entry.salePrice === 'number' && Number.isFinite(entry.salePrice) && entry.salePrice > 0
        ? roundMarketAmount(entry.salePrice, currency)
        : null;
    const compare =
      typeof entry.compareAtPrice === 'number' && Number.isFinite(entry.compareAtPrice) && entry.compareAtPrice > 0
        ? roundMarketAmount(entry.compareAtPrice, currency)
        : null;
    const enabled = entry.enabled !== false;
    // Keep entry if price is set or market availability was explicitly disabled
    if (reg > 0 || enabled === false || sale !== null || compare !== null) {
      result[code] = {
        enabled,
        currency,
        regularPrice: reg,
        ...(sale !== null ? { salePrice: sale } : {}),
        ...(compare !== null ? { compareAtPrice: compare } : {}),
      };
    }
  }
  return result;
}

export function formatCurrencyPrice(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  if (currency === 'INR') {
    return `₹${Math.round(safe).toLocaleString('en-IN')}`;
  }
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  switch (currency) {
    case 'USD':
      return `$${formatted}`;
    case 'GBP':
      return `£${formatted}`;
    case 'CAD':
      return `C$${formatted}`;
    case 'AUD':
      return `A$${formatted}`;
    case 'AED':
      return `AED ${formatted}`;
    default:
      return `${currency} ${formatted}`;
  }
}

export function estimateProductWeightKg(product?: Pick<Product, 'weightKg' | 'categoryId' | 'categoryName'>): number {
  if (product && typeof product.weightKg === 'number' && Number.isFinite(product.weightKg) && product.weightKg > 0) {
    return Number(product.weightKg.toFixed(2));
  }
  const cat = `${product?.categoryId || ''} ${product?.categoryName || ''}`.toLowerCase();
  if (cat.includes('hoodie')) return 0.85;
  return 0.35;
}

export function calculatePackageWeightKg(
  items: Pick<CartItem, 'productId' | 'quantity'>[],
  products: Pick<Product, 'id' | 'weightKg' | 'categoryId' | 'categoryName'>[],
): number {
  const total = items.reduce((sum, item) => {
    const qty = Math.max(0, Math.floor(item.quantity));
    const prod = products.find((p) => p.id === item.productId);
    return sum + estimateProductWeightKg(prod) * qty;
  }, 0);
  return Number(total.toFixed(2));
}

export function getEnabledMarkets(config: GlobalSellingConfig): MarketCountryConfig[] {
  const base = ALLOWED_COUNTRY_CODES.map((code) => config.markets?.[code] || DEFAULT_MARKETS[code]);
  if (!config.internationalEnabled) {
    return base.filter((m) => m.code === 'IN');
  }
  const enabled = base.filter((m) => m.enabled);
  if (enabled.length === 0) {
    return [DEFAULT_MARKETS.IN];
  }
  return enabled;
}

export function getMarketForCountry(
  config: GlobalSellingConfig,
  countryCode: CountryCode,
): MarketCountryConfig {
  const normalized = normalizeCountryCode(countryCode);
  if (!config.internationalEnabled && normalized !== 'IN') {
    return config.markets?.IN || DEFAULT_MARKETS.IN;
  }
  const candidate = config.markets?.[normalized] || DEFAULT_MARKETS[normalized];
  if (!candidate.enabled && normalized !== 'IN') {
    return config.markets?.IN || DEFAULT_MARKETS.IN;
  }
  return candidate;
}

export function calculateOrderBreakdown(params: {
  items: Pick<CartItem, 'productId' | 'unitPrice' | 'quantity'>[];
  products: Array<
    Pick<Product, 'id' | 'weightKg' | 'categoryId' | 'categoryName'> &
      Partial<Pick<Product, 'regularPrice' | 'salePrice' | 'compareAtPrice' | 'countryPricing' | 'available'>>
  >;
  countryCode: CountryCode;
  config: GlobalSellingConfig;
  discountInr?: number;
  overrideShippingInr?: number | null;
}): OrderBreakdown {
  const market = getMarketForCountry(params.config, params.countryCode);
  const currency = market.currency;
  const isInternational = market.code !== 'IN';
  const { effectiveRate } = getEffectiveFxRate(params.config, currency);

  const itemCount = params.items.reduce((sum, i) => sum + Math.max(0, Math.floor(i.quantity)), 0);
  const totalWeightKg = calculatePackageWeightKg(params.items, params.products);

  // Sum line-item totals cleanly, preferring manual country pricing when full Product data is present
  let inrSubtotal = 0;
  let localSubtotal = 0;
  for (const item of params.items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    const prod = params.products.find((p) => p.id === item.productId);
    if (prod && typeof prod.regularPrice === 'number' && prod.regularPrice > 0) {
      const resolved = resolveProductMarketPrice(
        {
          regularPrice: prod.regularPrice,
          salePrice: prod.salePrice,
          compareAtPrice: prod.compareAtPrice,
          countryPricing: prod.countryPricing,
          available: prod.available ?? true,
        },
        market.code,
        params.config,
      );
      inrSubtotal += resolved.inrEquivalent * qty;
      localSubtotal += resolved.effectivePrice * qty;
    } else {
      const unitInr = Math.max(0, Number(item.unitPrice) || 0);
      inrSubtotal += unitInr * qty;
      const unitLocal = convertInrAmount(unitInr, currency, params.config, {
        applyPsychologicalRounding: true,
      });
      localSubtotal += unitLocal * qty;
    }
  }
  inrSubtotal = Math.round(inrSubtotal);
  localSubtotal = currency === 'INR' ? Math.round(localSubtotal) : Number(localSubtotal.toFixed(2));

  const inrDiscount = Math.min(inrSubtotal, Math.max(0, Math.round(params.discountInr || 0)));
  const discountRatio = inrSubtotal > 0 ? Math.min(1, inrDiscount / inrSubtotal) : 0;
  const localDiscount =
    inrDiscount > 0
      ? currency === 'INR'
        ? Math.round(inrDiscount)
        : Number((localSubtotal * discountRatio).toFixed(2))
      : 0;
  const discountedInrSubtotal = Math.max(0, inrSubtotal - inrDiscount);
  const discountedLocalSubtotal =
    currency === 'INR'
      ? Math.max(0, Math.round(localSubtotal - localDiscount))
      : Number(Math.max(0, localSubtotal - localDiscount).toFixed(2));

  const freeThresholdInr = Math.max(0, market.freeShippingThresholdInr || 0);
  const freeShippingApplied =
    discountedInrSubtotal > 0 && freeThresholdInr > 0 && discountedInrSubtotal >= freeThresholdInr;

  const billableWeightUnits = Math.max(0.5, totalWeightKg);
  const computedShippingInr =
    discountedInrSubtotal === 0
      ? 0
      : freeShippingApplied
        ? 0
        : Math.round(
            Math.max(0, market.shippingBaseInr) +
              Math.max(0, market.shippingPerKgInr) * billableWeightUnits,
          );

  const inrShippingFee =
    typeof params.overrideShippingInr === 'number' && params.overrideShippingInr >= 0
      ? Math.round(params.overrideShippingInr)
      : computedShippingInr;

  const localShippingFee =
    inrShippingFee === 0
      ? 0
      : convertInrAmount(inrShippingFee, currency, params.config, {
          applyPsychologicalRounding: false,
        });

  const taxRate = Math.max(0, market.taxPercent || 0);
  const inrTax = Math.round((discountedInrSubtotal * taxRate) / 100);
  const localTax =
    taxRate === 0 || discountedLocalSubtotal === 0
      ? 0
      : currency === 'INR'
        ? Math.round((discountedLocalSubtotal * taxRate) / 100)
        : Number(((discountedLocalSubtotal * taxRate) / 100).toFixed(2));

  const dutyMode = isInternational ? params.config.activeDutyMode || market.dutyMode || 'DDU' : 'DDP';
  const dutyPercent = Math.max(0, market.ddpDutyPercent || 0);
  const inrDuty =
    isInternational && dutyMode === 'DDP'
      ? Math.round((discountedInrSubtotal * dutyPercent) / 100)
      : 0;
  const localDuty =
    isInternational && dutyMode === 'DDP' && dutyPercent > 0 && discountedLocalSubtotal > 0
      ? Number(((discountedLocalSubtotal * dutyPercent) / 100).toFixed(2))
      : 0;

  const inrTotalAmount = Math.max(0, discountedInrSubtotal + inrShippingFee + inrTax + inrDuty);
  const localTotal =
    currency === 'INR'
      ? Math.round(discountedLocalSubtotal + localShippingFee + localTax + localDuty)
      : Number((discountedLocalSubtotal + localShippingFee + localTax + localDuty).toFixed(2));

  const freeShippingThresholdLocal = convertInrAmount(freeThresholdInr, currency, params.config, {
    applyPsychologicalRounding: false,
  });
  const remainingInr = freeThresholdInr > 0 ? Math.max(0, freeThresholdInr - discountedInrSubtotal) : 0;
  const remainingForFreeShippingLocal =
    remainingInr > 0
      ? convertInrAmount(remainingInr, currency, params.config, { applyPsychologicalRounding: false })
      : 0;

  return {
    countryCode: market.code,
    countryName: market.name,
    currency,
    isInternational,
    itemCount,
    totalWeightKg,
    exchangeRate: Number(getEffectiveFxRate(params.config, currency).baseRate.toFixed(6)),
    fxMarginPercent: isInternational ? Number(params.config.fxMarginPercent) || 0 : 0,
    effectiveRate: Number(effectiveRate.toFixed(6)),
    inrSubtotal,
    inrDiscount,
    inrShippingFee,
    inrTax,
    inrDuty,
    inrTotalAmount,
    subtotal: localSubtotal,
    discount: localDiscount,
    shippingFee: localShippingFee,
    tax: localTax,
    dutyAmount: localDuty,
    totalAmount: Math.max(0, localTotal),
    dutyMode,
    freeShippingApplied,
    freeShippingThresholdLocal,
    remainingForFreeShippingLocal,
    dutyDisclosureText:
      dutyMode === 'DDP'
        ? `Estimated destination import duty (${market.ddpDutyPercent}%) is included upfront.`
        : params.config.dutyDisclosureText || DEFAULT_GLOBAL_SELLING_CONFIG.dutyDisclosureText,
    estimatedDelivery: market.estimatedDelivery,
  };
}

export function validateCheckoutByCountry(
  input: ShippingAddressInput,
  countryCode: CountryCode,
): Partial<Record<keyof ShippingAddressInput, string>> {
  const errors: Partial<Record<keyof ShippingAddressInput, string>> = {};
  const meta = COUNTRY_META[countryCode] || COUNTRY_META.IN;

  if (input.fullName.trim().length < 2) {
    errors.fullName = 'Enter the recipient’s full name.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }

  const rawPhone = input.phone.trim();
  const digits = rawPhone.replace(/\D/g, '');
  if (countryCode === 'IN') {
    const normalizedIn = rawPhone.replace(/[\s\-+()]/g, '');
    if (!/^(91)?[6-9][0-9]{9}$/.test(normalizedIn)) {
      errors.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
  } else {
    if (!/^[+0-9\s\-()]{8,22}$/.test(rawPhone) || digits.length < 8 || digits.length > 15) {
      errors.phone = `Enter a valid ${meta.name} phone number (e.g. ${meta.phonePlaceholder}).`;
    }
  }

  if (input.line1.trim().length < 5) {
    errors.line1 = 'Enter the complete street address.';
  }
  if (input.city.trim().length < 2) {
    errors.city = 'Enter your city.';
  }
  if (input.state.trim().length < 2) {
    errors.state = `Select or enter your ${meta.regionLabel.toLowerCase()}.`;
  }

  const pin = input.pinCode.trim();
  switch (countryCode) {
    case 'IN':
      if (!/^[1-9][0-9]{5}$/.test(pin)) {
        errors.pinCode = 'Enter a valid 6-digit Indian PIN code.';
      }
      break;
    case 'US':
      if (!/^\d{5}(-\d{4})?$/.test(pin)) {
        errors.pinCode = 'Enter a valid 5-digit or 9-digit US ZIP code (e.g. 10001).';
      }
      break;
    case 'GB':
      if (!/^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i.test(pin)) {
        errors.pinCode = 'Enter a valid UK postcode (e.g. SW1A 1AA).';
      }
      break;
    case 'CA':
      if (!/^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\s?\d[ABCEGHJ-NPRSTV-Z]\d$/i.test(pin)) {
        errors.pinCode = 'Enter a valid Canadian postal code (e.g. M5V 2T6).';
      }
      break;
    case 'AU':
      if (!/^\d{4}$/.test(pin)) {
        errors.pinCode = 'Enter a valid 4-digit Australian postcode (e.g. 2000).';
      }
      break;
    case 'AE':
      if (pin.length > 0 && !/^[A-Z0-9\s\-]{2,16}$/i.test(pin)) {
        errors.pinCode = 'Enter a valid PO Box or area code (2–16 characters).';
      }
      break;
  }

  return errors;
}

export function normalizeShippingPinCode(pinCode: string, countryCode: CountryCode): string {
  const trimmed = pinCode.trim();
  if (countryCode === 'AE' && !trimmed) {
    return 'N/A';
  }
  if (countryCode === 'GB' || countryCode === 'CA') {
    return trimmed.toUpperCase();
  }
  return trimmed;
}

export function mergeGlobalSellingConfig(
  base: GlobalSellingConfig,
  patch: Partial<GlobalSellingConfig> | null | undefined,
): GlobalSellingConfig {
  if (!patch) return base;
  const markets = { ...base.markets };
  for (const code of ALLOWED_COUNTRY_CODES) {
    if (patch.markets && patch.markets[code]) {
      markets[code] = { ...base.markets[code], ...patch.markets[code], code };
    }
  }
  const rates = { ...base.rates };
  for (const cur of ALLOWED_CURRENCIES) {
    if (patch.rates && patch.rates[cur]) {
      rates[cur] = { ...base.rates[cur], ...patch.rates[cur], currency: cur };
    }
  }
  const candidateDefault = normalizeCountryCode(patch.defaultCountry || base.defaultCountry || 'IN');
  const defaultCountry =
    markets[candidateDefault]?.enabled && (patch.internationalEnabled ?? base.internationalEnabled)
      ? candidateDefault
      : 'IN';
  return {
    ...base,
    ...patch,
    id: 'main',
    defaultCountry,
    pricingMode:
      patch.pricingMode === 'manual_only' || patch.pricingMode === 'manual_with_fx_fallback'
        ? patch.pricingMode
        : base.pricingMode || 'manual_with_fx_fallback',
    autoDetectCountry:
      typeof patch.autoDetectCountry === 'boolean'
        ? patch.autoDetectCountry
        : base.autoDetectCountry ?? true,
    markets,
    rates,
    exportDocs: {
      ...base.exportDocs,
      ...(patch.exportDocs || {}),
    },
  };
}
