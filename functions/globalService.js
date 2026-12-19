'use strict';

const crypto = require('node:crypto');

const ALLOWED_COUNTRIES = ['IN', 'US', 'GB', 'CA', 'AU', 'AE'];
const ALLOWED_CURRENCIES = ['INR', 'USD', 'GBP', 'CAD', 'AUD', 'AED'];

const FALLBACK_FX_RATES = {
  INR: 1,
  USD: 0.0119,
  GBP: 0.0094,
  CAD: 0.0165,
  AUD: 0.0184,
  AED: 0.0437,
};

const DEFAULT_MARKETS = {
  IN: {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    enabled: true,
    shippingBaseInr: 199,
    shippingPerKgInr: 0,
    freeShippingThresholdInr: 2999,
    taxPercent: 0,
    dutyMode: 'DDP',
    ddpDutyPercent: 0,
  },
  US: {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    enabled: true,
    shippingBaseInr: 1950,
    shippingPerKgInr: 750,
    freeShippingThresholdInr: 18000,
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 12,
  },
  GB: {
    code: 'GB',
    name: 'United Kingdom',
    currency: 'GBP',
    enabled: true,
    shippingBaseInr: 1750,
    shippingPerKgInr: 680,
    freeShippingThresholdInr: 16500,
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 12,
  },
  CA: {
    code: 'CA',
    name: 'Canada',
    currency: 'CAD',
    enabled: true,
    shippingBaseInr: 2050,
    shippingPerKgInr: 790,
    freeShippingThresholdInr: 18500,
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 14,
  },
  AU: {
    code: 'AU',
    name: 'Australia',
    currency: 'AUD',
    enabled: true,
    shippingBaseInr: 1850,
    shippingPerKgInr: 720,
    freeShippingThresholdInr: 17500,
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 10,
  },
  AE: {
    code: 'AE',
    name: 'United Arab Emirates',
    currency: 'AED',
    enabled: true,
    shippingBaseInr: 1250,
    shippingPerKgInr: 480,
    freeShippingThresholdInr: 12000,
    taxPercent: 0,
    dutyMode: 'DDU',
    ddpDutyPercent: 5,
  },
};

function normalizeCountryCode(code) {
  if (typeof code === 'string') {
    const upper = code.trim().toUpperCase();
    if (ALLOWED_COUNTRIES.includes(upper)) return upper;
  }
  return 'IN';
}

function applyRoundingRule(rawValue, currency, rule) {
  if (!Number.isFinite(rawValue) || rawValue <= 0) return 0;
  if (currency === 'INR') return Math.round(rawValue);
  switch (rule) {
    case 'nearest_1':
      return Math.max(1, Math.round(rawValue));
    case 'nearest_5':
      return Math.max(1, Math.round(rawValue / 5) * 5);
    case '0.99':
      return Number((Math.max(0, Math.floor(rawValue)) + 0.99).toFixed(2));
    case '0.95':
      return Number((Math.max(0, Math.floor(rawValue)) + 0.95).toFixed(2));
    default:
      return Number(rawValue.toFixed(2));
  }
}

function getEffectiveRate(currency, config) {
  if (currency === 'INR') return 1;
  const entry = config?.rates?.[currency];
  const hasManual = typeof entry?.manualOverrideRate === 'number' && entry.manualOverrideRate > 0;
  const baseRate = hasManual
    ? entry.manualOverrideRate
    : Number(entry?.baseRateFromInr) > 0
      ? Number(entry.baseRateFromInr)
      : FALLBACK_FX_RATES[currency];
  const margin = Math.max(0, Math.min(25, Number(config?.fxMarginPercent) || 0));
  return hasManual ? baseRate : baseRate * (1 + margin / 100);
}

function convertInr(amountInr, currency, config, applyPsych = true) {
  const safe = Number.isFinite(amountInr) ? Math.max(0, amountInr) : 0;
  if (safe === 0) return 0;
  if (currency === 'INR') return Math.round(safe);
  const rate = getEffectiveRate(currency, config);
  const converted = safe * rate;
  return applyPsych ? applyRoundingRule(converted, currency, config?.roundingRule || 'none') : Number(converted.toFixed(2));
}

function resolveProductMarketPrice(prod, countryCode, config) {
  const code = normalizeCountryCode(countryCode);
  const market = { ...DEFAULT_MARKETS[code], ...(config?.markets?.[code] || {}), code };
  const currency = market.currency;
  const pricingMode = config?.pricingMode || 'manual_with_fx_fallback';
  const rule = prod?.countryPricing?.[code];
  const baseInrReg = Math.max(0, Number(prod?.regularPrice) || 0);
  const baseInrSale =
    typeof prod?.salePrice === 'number' && prod.salePrice > 0 && prod.salePrice < baseInrReg
      ? prod.salePrice
      : null;

  const baseAvailable = prod?.available !== false;
  const marketRuleEnabled = rule ? rule.enabled !== false : true;

  if (code === 'IN') {
    const reg = rule && Number(rule.regularPrice) > 0 ? Math.round(rule.regularPrice) : Math.round(baseInrReg);
    const saleCand =
      rule && Number(rule.salePrice) > 0 ? Math.round(rule.salePrice) : baseInrSale !== null ? Math.round(baseInrSale) : null;
    const sale = saleCand !== null && saleCand < reg ? saleCand : null;
    const effective = sale !== null ? sale : reg;
    return {
      countryCode: 'IN',
      currency: 'INR',
      availableInMarket: baseAvailable && marketRuleEnabled && effective > 0,
      source: 'manual',
      effectivePrice: effective,
      inrEquivalent: effective,
    };
  }

  if (rule && Number(rule.regularPrice) > 0) {
    const reg = Number(Number(rule.regularPrice).toFixed(2));
    const saleCand = Number(rule.salePrice) > 0 ? Number(Number(rule.salePrice).toFixed(2)) : null;
    const sale = saleCand !== null && saleCand < reg ? saleCand : null;
    const effective = sale !== null ? sale : reg;
    const rate = getEffectiveRate(currency, config);
    const inrEquivalent = rate > 0 ? Math.max(1, Math.round(effective / rate)) : Math.round(baseInrReg);
    return {
      countryCode: code,
      currency,
      availableInMarket: baseAvailable && marketRuleEnabled && effective > 0,
      source: 'manual',
      effectivePrice: effective,
      inrEquivalent,
    };
  }

  if (pricingMode === 'manual_only') {
    return {
      countryCode: code,
      currency,
      availableInMarket: false,
      source: 'fx_fallback',
      effectivePrice: 0,
      inrEquivalent: 0,
    };
  }

  const inrEff = baseInrSale !== null ? baseInrSale : baseInrReg;
  const effLocal = convertInr(inrEff, currency, config, true);
  return {
    countryCode: code,
    currency,
    availableInMarket: baseAvailable && marketRuleEnabled && effLocal > 0,
    source: 'fx_fallback',
    effectivePrice: effLocal,
    inrEquivalent: Math.round(inrEff),
  };
}

function buildQuoteBreakdown({ items, productsById, countryCode, config, discountInr = 0 }) {
  const code = normalizeCountryCode(countryCode);
  const intlEnabled = config?.internationalEnabled !== false;
  const marketCfg = { ...DEFAULT_MARKETS[code], ...(config?.markets?.[code] || {}), code };
  if (code !== 'IN' && (!intlEnabled || marketCfg.enabled === false)) {
    const err = new Error(`Shipping to ${marketCfg.name || code} is currently disabled.`);
    err.code = 'MARKET_DISABLED';
    throw err;
  }

  const effectiveCode = code;
  const market = marketCfg;
  const currency = market.currency;
  const isInternational = effectiveCode !== 'IN';

  let inrSubtotal = 0;
  let subtotal = 0;
  let weightKg = 0;
  let itemCount = 0;
  const resolvedItems = [];

  for (const item of items) {
    const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
    if (qty <= 0) continue;
    const prod = productsById.get(item.productId);
    if (!prod) {
      const err = new Error(`Product "${item.productId}" was not found.`);
      err.code = 'UNKNOWN_PRODUCT';
      throw err;
    }
    const resolved = resolveProductMarketPrice(prod, effectiveCode, config);
    if (!resolved.availableInMarket || resolved.effectivePrice <= 0) {
      const err = new Error(`"${prod.name || item.productId}" is currently unavailable in ${market.name}.`);
      err.code = 'PRODUCT_UNAVAILABLE_IN_MARKET';
      throw err;
    }
    const unitWeight = Number(prod.weightKg) > 0 ? Number(prod.weightKg) : String(prod.categoryName || '').toLowerCase().includes('hoodie') ? 0.85 : 0.35;
    inrSubtotal += resolved.inrEquivalent * qty;
    subtotal += resolved.effectivePrice * qty;
    weightKg += unitWeight * qty;
    itemCount += qty;
    resolvedItems.push({
      productId: item.productId,
      unitPrice: resolved.effectivePrice,
      inrUnitPrice: resolved.inrEquivalent,
      pricingSource: resolved.source,
      quantity: qty,
    });
  }

  if (itemCount === 0) {
    const err = new Error('At least one valid item is required.');
    err.code = 'EMPTY_CART';
    throw err;
  }

  inrSubtotal = Math.round(inrSubtotal);
  subtotal = currency === 'INR' ? Math.round(subtotal) : Number(subtotal.toFixed(2));
  weightKg = Number(weightKg.toFixed(2));

  const safeDiscountInr = Math.min(inrSubtotal, Math.max(0, Math.round(discountInr)));
  const discountRatio = inrSubtotal > 0 ? Math.min(1, safeDiscountInr / inrSubtotal) : 0;
  const discount = safeDiscountInr > 0 ? (currency === 'INR' ? safeDiscountInr : Number((subtotal * discountRatio).toFixed(2))) : 0;
  const discountedInr = Math.max(0, inrSubtotal - safeDiscountInr);
  const discountedLocal = currency === 'INR' ? Math.max(0, Math.round(subtotal - discount)) : Number(Math.max(0, subtotal - discount).toFixed(2));

  const freeApplied = discountedInr > 0 && market.freeShippingThresholdInr > 0 && discountedInr >= market.freeShippingThresholdInr;
  const inrShippingFee =
    discountedInr === 0 || freeApplied
      ? 0
      : Math.round(market.shippingBaseInr + market.shippingPerKgInr * Math.max(0.5, weightKg));
  const shippingFee = inrShippingFee === 0 ? 0 : convertInr(inrShippingFee, currency, config, false);

  const taxRate = Math.max(0, Number(market.taxPercent) || 0);
  const inrTax = Math.round((discountedInr * taxRate) / 100);
  const tax = taxRate === 0 || discountedLocal === 0
    ? 0
    : currency === 'INR'
      ? Math.round((discountedLocal * taxRate) / 100)
      : Number(((discountedLocal * taxRate) / 100).toFixed(2));

  const dutyMode = isInternational ? config?.activeDutyMode || market.dutyMode || 'DDU' : 'DDP';
  const dutyPercent = Math.max(0, Number(market.ddpDutyPercent) || 0);
  const inrDuty = isInternational && dutyMode === 'DDP' ? Math.round((discountedInr * dutyPercent) / 100) : 0;
  const dutyAmount = isInternational && dutyMode === 'DDP' && dutyPercent > 0 && discountedLocal > 0
    ? Number(((discountedLocal * dutyPercent) / 100).toFixed(2))
    : 0;

  const inrTotalAmount = Math.max(0, discountedInr + inrShippingFee + inrTax + inrDuty);
  const totalAmount =
    currency === 'INR'
      ? Math.round(discountedLocal + shippingFee + tax + dutyAmount)
      : Number((discountedLocal + shippingFee + tax + dutyAmount).toFixed(2));

  return {
    countryCode: effectiveCode,
    countryName: market.name,
    currency,
    isInternational,
    itemCount,
    totalWeightKg: weightKg,
    inrSubtotal,
    inrDiscount: safeDiscountInr,
    inrShippingFee,
    inrTax,
    inrDuty,
    inrTotalAmount,
    subtotal,
    discount,
    shippingFee,
    tax,
    dutyAmount,
    totalAmount,
    dutyMode,
    freeShippingApplied: freeApplied,
    resolvedItems,
  };
}

function verifyRazorpayHmac({ orderId, paymentId, signature, secret }) {
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signature || ''), 'utf8');
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = {
  ALLOWED_COUNTRIES,
  ALLOWED_CURRENCIES,
  DEFAULT_MARKETS,
  FALLBACK_FX_RATES,
  applyRoundingRule,
  buildQuoteBreakdown,
  convertInr,
  normalizeCountryCode,
  resolveProductMarketPrice,
  verifyRazorpayHmac,
};
