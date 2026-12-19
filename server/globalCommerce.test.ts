import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QuoteValidationError,
  buildAuthoritativeServerOrderQuote,
  decodeFirestoreValue,
  detectCountryFromRequest,
  getRazorpayCapabilities,
  markPaymentIdVerified,
  recordPendingRazorpayOrder,
  verifyRazorpaySignatureAndPayment,
} from './globalCommerce';
import { SEED_PRODUCTS } from '../src/data/seedCatalog';
import { DEFAULT_GLOBAL_SELLING_CONFIG } from '../src/utils/globalSelling';

test('buildAuthoritativeServerOrderQuote uses authoritative catalog INR price and rejects invalid carts', async () => {
  const catalog = new Map(SEED_PRODUCTS.map((p) => [p.id, p]));

  const quote = await buildAuthoritativeServerOrderQuote({
    items: [{ productId: 'prod-obsidian-core-tee', quantity: 2 }],
    countryCode: 'US',
    catalogOverride: catalog,
    configOverride: DEFAULT_GLOBAL_SELLING_CONFIG,
  });

  // Obsidian Core Tee salePrice is ₹1899 -> 2 units = ₹3798
  assert.equal(quote.breakdown.inrSubtotal, 3798);
  assert.equal(quote.breakdown.currency, 'USD');
  assert.equal(quote.breakdown.isInternational, true);
  assert.equal(quote.breakdown.dutyMode, 'DDU');
  assert.ok(quote.breakdown.totalAmount > quote.breakdown.subtotal);

  await assert.rejects(
    () =>
      buildAuthoritativeServerOrderQuote({
        items: [{ productId: 'non-existent-sku', quantity: 1 }],
        countryCode: 'US',
        catalogOverride: catalog,
        configOverride: DEFAULT_GLOBAL_SELLING_CONFIG,
      }),
    (err: unknown) => err instanceof QuoteValidationError && err.code === 'UNKNOWN_PRODUCT',
  );
});

test('buildAuthoritativeServerOrderQuote respects manual country pricing and blocks disabled market SKUs', async () => {
  const baseProd = SEED_PRODUCTS[0];
  const customProd = {
    ...baseProd,
    countryPricing: {
      US: {
        enabled: true,
        currency: 'USD' as const,
        regularPrice: 48,
        salePrice: 36,
        compareAtPrice: 54,
      },
      AE: {
        enabled: false,
        currency: 'AED' as const,
        regularPrice: 140,
      },
    },
  };
  const catalog = new Map([[customProd.id, customProd]]);

  const usQuote = await buildAuthoritativeServerOrderQuote({
    items: [{ productId: customProd.id, quantity: 2 }],
    countryCode: 'US',
    catalogOverride: catalog,
    configOverride: DEFAULT_GLOBAL_SELLING_CONFIG,
  });
  assert.equal(usQuote.items[0].pricingSource, 'manual');
  assert.equal(usQuote.items[0].unitPriceLocal, 36);
  assert.equal(usQuote.breakdown.subtotal, 72);

  await assert.rejects(
    () =>
      buildAuthoritativeServerOrderQuote({
        items: [{ productId: customProd.id, quantity: 1 }],
        countryCode: 'AE',
        catalogOverride: catalog,
        configOverride: DEFAULT_GLOBAL_SELLING_CONFIG,
      }),
    (err: unknown) =>
      err instanceof QuoteValidationError && err.code === 'PRODUCT_UNAVAILABLE_IN_MARKET',
  );
});

test('detectCountryFromRequest resolves supported proxy headers, falls back for unsupported countries, and honors autoDetectCountry=false', async () => {
  const us = await detectCountryFromRequest({
    headers: { 'cf-ipcountry': 'us' },
    config: DEFAULT_GLOBAL_SELLING_CONFIG,
  });
  assert.equal(us.countryCode, 'US');
  assert.equal(us.currency, 'USD');
  assert.equal(us.source, 'proxy_header');

  const ae = await detectCountryFromRequest({
    headers: { 'x-vercel-ip-country': 'AE' },
    config: DEFAULT_GLOBAL_SELLING_CONFIG,
  });
  assert.equal(ae.countryCode, 'AE');
  assert.equal(ae.currency, 'AED');

  const unsupported = await detectCountryFromRequest({
    headers: { 'cf-ipcountry': 'FR' },
    config: DEFAULT_GLOBAL_SELLING_CONFIG,
  });
  assert.equal(unsupported.countryCode, 'IN');
  assert.equal(unsupported.currency, 'INR');
  assert.equal(unsupported.source, 'default_fallback');

  const disabledDetect = await detectCountryFromRequest({
    headers: { 'cf-ipcountry': 'US' },
    config: { ...DEFAULT_GLOBAL_SELLING_CONFIG, autoDetectCountry: false, defaultCountry: 'GB' },
  });
  assert.equal(disabledDetect.countryCode, 'GB');
  assert.equal(disabledDetect.currency, 'GBP');
  assert.equal(disabledDetect.source, 'default_fallback');
});

test('getRazorpayCapabilities keeps international disabled unless explicitly approved with keys', () => {
  const unconfigured = getRazorpayCapabilities({});
  assert.equal(unconfigured.configured, false);
  assert.equal(unconfigured.internationalApproved, false);
  assert.deepEqual(unconfigured.approvedCurrencies, []);

  const domesticOnly = getRazorpayCapabilities({
    RAZORPAY_KEY_ID: 'rzp_test_123',
    RAZORPAY_KEY_SECRET: 'secret_123',
    RAZORPAY_INTERNATIONAL_APPROVED: 'false',
  });
  assert.equal(domesticOnly.configured, true);
  assert.equal(domesticOnly.internationalApproved, false);
  assert.deepEqual(domesticOnly.approvedCurrencies, ['INR']);

  const internationalReady = getRazorpayCapabilities({
    RAZORPAY_KEY_ID: 'rzp_live_123',
    RAZORPAY_KEY_SECRET: 'secret_123',
    RAZORPAY_INTERNATIONAL_APPROVED: 'true',
    RAZORPAY_APPROVED_CURRENCIES: 'USD,GBP,AED',
  });
  assert.equal(internationalReady.configured, true);
  assert.equal(internationalReady.internationalApproved, true);
  assert.deepEqual(internationalReady.approvedCurrencies, ['INR', 'USD', 'GBP', 'AED']);
});

test('decodeFirestoreValue extracts numbers, maps, and arrays accurately', () => {
  const decoded = decodeFirestoreValue({
    mapValue: {
      fields: {
        regularPrice: { integerValue: '2499' },
        weightKg: { doubleValue: 0.85 },
        available: { booleanValue: true },
        tags: { arrayValue: { values: [{ stringValue: 'heavyweight' }] } },
      },
    },
  });
  assert.deepEqual(decoded, {
    regularPrice: 2499,
    weightKg: 0.85,
    available: true,
    tags: ['heavyweight'],
  });
});

test('verifyRazorpaySignatureAndPayment rejects invalid signature, cross-user order, and duplicate replay', async () => {
  const secret = 'test_rzp_secret_for_unit_tests';
  const orderId = `order_test_${Date.now()}`;
  const paymentId = `pay_test_${Date.now()}`;
  const validSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const badSig = await verifyRazorpaySignatureAndPayment({
    razorpayOrderId: orderId,
    razorpayPaymentId: paymentId,
    razorpaySignature: '0'.repeat(64),
    userId: 'user-owner',
    keyId: 'rzp_test_key',
    keySecret: secret,
  });
  assert.equal(badSig.verified, false);
  if (!badSig.verified) assert.equal(badSig.status, 400);

  recordPendingRazorpayOrder({
    razorpayOrderId: orderId,
    userId: 'user-owner',
    countryCode: 'IN',
    expectedCurrency: 'INR',
    expectedAmountMinor: 189900,
    expectedTotalLocal: 1899,
    inrTotalAmount: 1899,
    exchangeRate: 1,
    createdAt: Date.now(),
  });
  const wrongUser = await verifyRazorpaySignatureAndPayment({
    razorpayOrderId: orderId,
    razorpayPaymentId: paymentId,
    razorpaySignature: validSig,
    userId: 'user-attacker',
    keyId: 'rzp_test_key',
    keySecret: secret,
  });
  assert.equal(wrongUser.verified, false);
  if (!wrongUser.verified) assert.equal(wrongUser.status, 403);

  markPaymentIdVerified(paymentId);
  const replay = await verifyRazorpaySignatureAndPayment({
    razorpayOrderId: orderId,
    razorpayPaymentId: paymentId,
    razorpaySignature: validSig,
    userId: 'user-owner',
    keyId: 'rzp_test_key',
    keySecret: secret,
  });
  assert.equal(replay.verified, false);
  if (!replay.verified) assert.equal(replay.status, 409);
});
