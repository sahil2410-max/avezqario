'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ALLOWED_COUNTRIES,
  buildQuoteBreakdown,
  convertInr,
  normalizeCountryCode,
  resolveProductMarketPrice,
  verifyRazorpayHmac,
} = require('./globalService');

test('Cloud Functions globalService restricts active country codes to 6 approved markets', () => {
  assert.deepEqual(ALLOWED_COUNTRIES, ['IN', 'US', 'GB', 'CA', 'AU', 'AE']);
  assert.equal(normalizeCountryCode('us'), 'US');
  assert.equal(normalizeCountryCode('FR'), 'IN');
});

test('Cloud Functions buildQuoteBreakdown calculates server-side USD DDU & DDP totals', () => {
  const productsById = new Map([
    [
      'prod-1',
      { id: 'prod-1', regularPrice: 2499, salePrice: 1899, categoryName: 'Oversized T-Shirts' },
    ],
  ]);
  const ddu = buildQuoteBreakdown({
    items: [{ productId: 'prod-1', quantity: 2 }],
    productsById,
    countryCode: 'US',
    config: { internationalEnabled: true, fxMarginPercent: 2.5, roundingRule: '0.99', activeDutyMode: 'DDU' },
  });
  assert.equal(ddu.currency, 'USD');
  assert.equal(ddu.inrSubtotal, 3798);
  assert.equal(ddu.dutyAmount, 0);

  const ddp = buildQuoteBreakdown({
    items: [{ productId: 'prod-1', quantity: 2 }],
    productsById,
    countryCode: 'US',
    config: { internationalEnabled: true, fxMarginPercent: 2.5, roundingRule: '0.99', activeDutyMode: 'DDP' },
  });
  assert.ok(ddp.dutyAmount > 0);
  assert.ok(ddp.totalAmount > ddu.totalAmount);
  assert.ok(convertInr(1899, 'INR', {}) === 1899);
});

test('Cloud Functions resolveProductMarketPrice and buildQuoteBreakdown enforce manual country pricing and market availability', () => {
  const prod = {
    id: 'prod-intl',
    name: 'Architectural Tee',
    regularPrice: 2499,
    salePrice: 1999,
    available: true,
    countryPricing: {
      US: { enabled: true, currency: 'USD', regularPrice: 44, salePrice: 35 },
      GB: { enabled: false, currency: 'GBP', regularPrice: 32 },
    },
  };
  const productsById = new Map([[prod.id, prod]]);

  const resolvedUs = resolveProductMarketPrice(prod, 'US', { pricingMode: 'manual_with_fx_fallback' });
  assert.equal(resolvedUs.source, 'manual');
  assert.equal(resolvedUs.effectivePrice, 35);

  const quote = buildQuoteBreakdown({
    items: [{ productId: prod.id, quantity: 2 }],
    productsById,
    countryCode: 'US',
    config: { internationalEnabled: true, activeDutyMode: 'DDU' },
  });
  assert.equal(quote.subtotal, 70);
  assert.equal(quote.resolvedItems[0].pricingSource, 'manual');

  assert.throws(
    () =>
      buildQuoteBreakdown({
        items: [{ productId: prod.id, quantity: 1 }],
        productsById,
        countryCode: 'GB',
        config: { internationalEnabled: true },
      }),
    (err) => err && err.code === 'PRODUCT_UNAVAILABLE_IN_MARKET',
  );
});

test('verifyRazorpayHmac validates HMAC-SHA256 signatures accurately', () => {
  const crypto = require('node:crypto');
  const sig = crypto.createHmac('sha256', 'sec_test').update('order_1|pay_1').digest('hex');
  assert.equal(verifyRazorpayHmac({ orderId: 'order_1', paymentId: 'pay_1', signature: sig, secret: 'sec_test' }), true);
  assert.equal(verifyRazorpayHmac({ orderId: 'order_1', paymentId: 'pay_1', signature: 'bad', secret: 'sec_test' }), false);
});
