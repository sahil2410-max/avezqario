import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_COUNTRY_CODES,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  applyRoundingRule,
  calculateOrderBreakdown,
  calculatePackageWeightKg,
  convertInrAmount,
  formatCurrencyPrice,
  getEnabledMarkets,
  resolveProductMarketPrice,
  sanitizeCountryPricingMap,
  validateCheckoutByCountry,
} from './globalSelling';
import type { GlobalSellingConfig, Product, ShippingAddressInput } from '../types';

const TEST_PRODUCTS: Pick<Product, 'id' | 'weightKg' | 'categoryId' | 'categoryName'>[] = [
  { id: 'tee-1', weightKg: 0.35, categoryId: 'cat-oversized', categoryName: 'Oversized T-Shirts' },
  { id: 'hoodie-1', weightKg: 0.85, categoryId: 'cat-hoodies', categoryName: 'Hoodies' },
];

function makeAddress(overrides: Partial<ShippingAddressInput>): ShippingAddressInput {
  return {
    fullName: 'Aarav Mehta',
    email: 'aarav@example.com',
    phone: '+91 9876543210',
    line1: '14 Ring Road, Athwa',
    line2: '',
    city: 'Surat',
    state: 'Gujarat',
    pinCode: '395007',
    ...overrides,
  };
}

test('only approved 6 markets exist with India INR default', () => {
  assert.deepEqual(ALLOWED_COUNTRY_CODES, ['IN', 'US', 'GB', 'CA', 'AU', 'AE']);
  const enabled = getEnabledMarkets(DEFAULT_GLOBAL_SELLING_CONFIG);
  assert.equal(enabled.length, 6);
  assert.equal(enabled[0].code, 'IN');
  assert.equal(enabled[0].currency, 'INR');
});

test('FX conversion applies margin markup, rounding rules, and keeps INR unscaled', () => {
  const cfg: GlobalSellingConfig = {
    ...DEFAULT_GLOBAL_SELLING_CONFIG,
    fxMarginPercent: 3,
    roundingRule: '0.99',
    rates: {
      ...DEFAULT_GLOBAL_SELLING_CONFIG.rates,
      USD: {
        currency: 'USD',
        baseRateFromInr: 0.012,
        manualOverrideRate: null,
        source: 'live_api',
        lastSyncedAt: '2026-01-01T00:00:00.000Z',
      },
    },
  };

  assert.equal(convertInrAmount(1899, 'INR', cfg), 1899);
  // 1899 * (0.012 * 1.03) = 23.47164 -> rounded with .99 -> 23.99
  assert.equal(convertInrAmount(1899, 'USD', cfg), 23.99);
  assert.equal(applyRoundingRule(23.47, 'USD', '0.95'), 23.95);
  assert.equal(applyRoundingRule(23.47, 'USD', 'nearest_1'), 23);
  assert.equal(applyRoundingRule(23.47, 'USD', 'nearest_5'), 25);
});

test('manual FX override bypasses automated markup when specified by admin', () => {
  const cfg: GlobalSellingConfig = {
    ...DEFAULT_GLOBAL_SELLING_CONFIG,
    fxMarginPercent: 5,
    roundingRule: 'none',
    rates: {
      ...DEFAULT_GLOBAL_SELLING_CONFIG.rates,
      AED: {
        currency: 'AED',
        baseRateFromInr: 0.043,
        manualOverrideRate: 0.045,
        source: 'manual_override',
        lastSyncedAt: '2026-01-01T00:00:00.000Z',
      },
    },
  };
  // 2000 * 0.045 = 90.00 (no +5% markup applied on manual override)
  assert.equal(convertInrAmount(2000, 'AED', cfg), 90);
});

test('currency price formatting respects each currency convention', () => {
  assert.equal(formatCurrencyPrice(2999, 'INR'), '₹2,999');
  assert.equal(formatCurrencyPrice(29.99, 'USD'), '$29.99');
  assert.equal(formatCurrencyPrice(24.99, 'GBP'), '£24.99');
  assert.equal(formatCurrencyPrice(41.95, 'CAD'), 'C$41.95');
  assert.equal(formatCurrencyPrice(45.5, 'AUD'), 'A$45.50');
  assert.equal(formatCurrencyPrice(112, 'AED'), 'AED 112.00');
});

test('calculatePackageWeightKg sums garment weights cleanly', () => {
  const weight = calculatePackageWeightKg(
    [
      { productId: 'tee-1', quantity: 2 },
      { productId: 'hoodie-1', quantity: 1 },
    ],
    TEST_PRODUCTS,
  );
  assert.equal(weight, 1.55);
});

test('order breakdown computes domestic India and international DDU/DDP totals cleanly', () => {
  const domestic = calculateOrderBreakdown({
    items: [{ productId: 'tee-1', unitPrice: 1899, quantity: 1 }],
    products: TEST_PRODUCTS,
    countryCode: 'IN',
    config: DEFAULT_GLOBAL_SELLING_CONFIG,
  });
  assert.equal(domestic.currency, 'INR');
  assert.equal(domestic.isInternational, false);
  assert.equal(domestic.inrShippingFee, 199);
  assert.equal(domestic.inrTotalAmount, 2098);

  const usDdu = calculateOrderBreakdown({
    items: [{ productId: 'hoodie-1', unitPrice: 4499, quantity: 1 }],
    products: TEST_PRODUCTS,
    countryCode: 'US',
    config: DEFAULT_GLOBAL_SELLING_CONFIG,
  });
  assert.equal(usDdu.currency, 'USD');
  assert.equal(usDdu.isInternational, true);
  assert.equal(usDdu.dutyMode, 'DDU');
  assert.equal(usDdu.inrDuty, 0);
  // Base US 1950 + 750 * 0.85 = 2587.5 -> 2588 INR
  assert.equal(usDdu.inrShippingFee, 2588);
  assert.ok(usDdu.totalAmount > usDdu.subtotal);

  const ddpCfg: GlobalSellingConfig = { ...DEFAULT_GLOBAL_SELLING_CONFIG, activeDutyMode: 'DDP' };
  const usDdp = calculateOrderBreakdown({
    items: [{ productId: 'hoodie-1', unitPrice: 4499, quantity: 1 }],
    products: TEST_PRODUCTS,
    countryCode: 'US',
    config: ddpCfg,
  });
  assert.equal(usDdp.dutyMode, 'DDP');
  assert.ok(usDdp.inrDuty > 0);
  assert.ok(usDdp.dutyAmount > 0);
});

test('country checkout validation enforces local postal and phone rules for all 6 markets', () => {
  assert.deepEqual(validateCheckoutByCountry(makeAddress({}), 'IN'), {});
  assert.ok(validateCheckoutByCountry(makeAddress({ pinCode: '001122' }), 'IN').pinCode);

  assert.deepEqual(
    validateCheckoutByCountry(
      makeAddress({ phone: '+1 415 555 0192', state: 'California', pinCode: '94105' }),
      'US',
    ),
    {},
  );
  assert.ok(
    validateCheckoutByCountry(
      makeAddress({ phone: '+1 415 555 0192', state: 'California', pinCode: 'ABCDE' }),
      'US',
    ).pinCode,
  );

  assert.deepEqual(
    validateCheckoutByCountry(
      makeAddress({ phone: '+44 7700 900077', state: 'London', pinCode: 'SW1A 1AA' }),
      'GB',
    ),
    {},
  );

  assert.deepEqual(
    validateCheckoutByCountry(
      makeAddress({ phone: '+1 416 555 0148', state: 'Ontario', pinCode: 'M5V 2T6' }),
      'CA',
    ),
    {},
  );

  assert.deepEqual(
    validateCheckoutByCountry(
      makeAddress({ phone: '+61 412 345 678', state: 'New South Wales', pinCode: '2000' }),
      'AU',
    ),
    {},
  );

  assert.deepEqual(
    validateCheckoutByCountry(
      makeAddress({ phone: '+971 50 123 4567', state: 'Dubai', pinCode: '' }),
      'AE',
    ),
    {},
  );
});

test('resolveProductMarketPrice prefers manual country prices over FX conversion and computes compareAt/discount', () => {
  const product: Pick<
    Product,
    'regularPrice' | 'salePrice' | 'compareAtPrice' | 'countryPricing' | 'available'
  > = {
    regularPrice: 2499,
    salePrice: 1899,
    compareAtPrice: 2999,
    available: true,
    countryPricing: {
      US: {
        enabled: true,
        currency: 'USD',
        regularPrice: 49,
        salePrice: 39,
        compareAtPrice: 55,
      },
      GB: {
        enabled: false,
        currency: 'GBP',
        regularPrice: 35,
      },
    },
  };

  // Manual US pricing must beat FX fallback even if FX rates fluctuate wildly
  const wildFxCfg: GlobalSellingConfig = {
    ...DEFAULT_GLOBAL_SELLING_CONFIG,
    rates: {
      ...DEFAULT_GLOBAL_SELLING_CONFIG.rates,
      USD: {
        currency: 'USD',
        baseRateFromInr: 0.05,
        manualOverrideRate: null,
        source: 'live_api',
        lastSyncedAt: '2026-01-01T00:00:00.000Z',
      },
    },
  };

  const usResolved = resolveProductMarketPrice(product, 'US', wildFxCfg);
  assert.equal(usResolved.source, 'manual');
  assert.equal(usResolved.hasManualPrice, true);
  assert.equal(usResolved.availableInMarket, true);
  assert.equal(usResolved.regularPrice, 49);
  assert.equal(usResolved.salePrice, 39);
  assert.equal(usResolved.compareAtPrice, 55);
  assert.equal(usResolved.effectivePrice, 39);
  // (55 - 39) / 55 = 29%
  assert.equal(usResolved.discountPercent, 29);

  // Disabled GB rule blocks availability
  const gbResolved = resolveProductMarketPrice(product, 'GB', DEFAULT_GLOBAL_SELLING_CONFIG);
  assert.equal(gbResolved.availableInMarket, false);
  assert.equal(gbResolved.effectivePrice, 35);

  // Unconfigured AED uses FX fallback in manual_with_fx_fallback mode, or blocks in manual_only
  const aeFallback = resolveProductMarketPrice(product, 'AE', DEFAULT_GLOBAL_SELLING_CONFIG);
  assert.equal(aeFallback.source, 'fx_fallback');
  assert.equal(aeFallback.availableInMarket, true);
  assert.ok(aeFallback.effectivePrice > 0);

  const manualOnlyCfg: GlobalSellingConfig = {
    ...DEFAULT_GLOBAL_SELLING_CONFIG,
    pricingMode: 'manual_only',
  };
  const aeManualOnly = resolveProductMarketPrice(product, 'AE', manualOnlyCfg);
  assert.equal(aeManualOnly.availableInMarket, false);
  assert.equal(aeManualOnly.priceConfigured, false);
  assert.equal(aeManualOnly.effectivePrice, 0);
});

test('calculateOrderBreakdown uses manual country price for subtotal and sanitizeCountryPricingMap strips empty/invalid entries', () => {
  const customProduct: Product = {
    id: 'prod-manual',
    name: 'Manual Priced Tee',
    slug: 'manual-priced-tee',
    sku: 'AVZ-M1',
    categoryId: 'cat-oversized',
    categoryName: 'Oversized T-Shirts',
    description: 'Heavyweight 280 GSM tee',
    weightKg: 0.4,
    regularPrice: 2499,
    salePrice: 1999,
    countryPricing: {
      US: { enabled: true, currency: 'USD', regularPrice: 45, salePrice: 38, compareAtPrice: 52 },
    },
    images: ['https://example.com/tee.jpg'],
    sizes: ['M'],
    colors: ['Obsidian'],
    inventory: { M: 5 },
    available: true,
    isNewArrival: false,
    isBestSeller: false,
    isFeatured: false,
  };

  const breakdown = calculateOrderBreakdown({
    items: [{ productId: 'prod-manual', unitPrice: 1999, quantity: 2 }],
    products: [customProduct],
    countryCode: 'US',
    config: DEFAULT_GLOBAL_SELLING_CONFIG,
  });

  // 2 * $38 = $76 exact manual subtotal (not FX conversion of ₹1999)
  assert.equal(breakdown.subtotal, 76);

  const sanitized = sanitizeCountryPricingMap({
    US: { enabled: true, currency: 'USD', regularPrice: 45.129, salePrice: 38 },
    AE: { enabled: true, currency: 'AED', regularPrice: 0 },
    GB: { enabled: false, currency: 'GBP', regularPrice: 0 },
  });
  assert.equal(sanitized.US?.regularPrice, 45.13);
  assert.equal(sanitized.AE, undefined);
  assert.equal(sanitized.GB?.enabled, false);
});
