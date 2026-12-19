import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractGoogleSearchCitations,
  formatGeminiError,
  normalizeCopilotResult,
  normalizeSeoResearchResult,
  normalizeSeoTag,
  parseJsonFromModelOutput,
  type AiCopilotStoreContext,
} from './aiAssistant';

test('extractGoogleSearchCitations extracts and deduplicates valid url_citation links', () => {
  const steps = [
    { type: 'thought', content: [] },
    {
      type: 'model_output',
      content: [
        {
          type: 'text',
          text: 'Summary...',
          annotations: [
            { type: 'url_citation', url: 'https://trends.google.com/trends/', title: 'Google Trends' },
            { type: 'url_citation', url: 'https://trends.google.com/trends/', title: 'Duplicate' },
            { type: 'url_citation', url: 'javascript:alert(1)', title: 'Bad protocol' },
            { type: 'url_citation', url: 'https://example.com/streetwear-india', title: 'Streetwear Report' },
          ],
        },
      ],
    },
  ];

  const citations = extractGoogleSearchCitations(steps);
  assert.equal(citations.length, 2);
  assert.deepEqual(citations, [
    { url: 'https://trends.google.com/trends/', title: 'Google Trends' },
    { url: 'https://example.com/streetwear-india', title: 'Streetwear Report' },
  ]);
});

test('parseJsonFromModelOutput parses fenced JSON cleanly', () => {
  const raw = '```json\n{"ok":true,"count":3}\n```';
  const parsed = parseJsonFromModelOutput<{ ok: boolean; count: number }>(raw);
  assert.deepEqual(parsed, { ok: true, count: 3 });
});

test('normalizeSeoTag produces clean lowercase kebab tags', () => {
  assert.equal(normalizeSeoTag('  Oversized Tee!! India 280 GSM '), 'oversized-tee-india-280-gsm');
});

test('normalizeSeoResearchResult filters invalid product IDs and merges normalized tags', () => {
  const result = normalizeSeoResearchResult(
    {
      websiteAuditSummary: 'Strong foundation; needs India oversized streetwear meta tags.',
      siteSeo: {
        seoTitle: 'AVEZQARIO — Oversized Tees & 460 GSM Hoodies India',
        seoDescription: 'Heavyweight 280 GSM oversized tees and 460 GSM hoodies in India.',
        seoKeywords: ['oversized t shirt india', 'heavyweight hoodie india', 'oversized t shirt india'],
      },
      keywords: [
        {
          keyword: '280 gsm oversized tee india',
          searchIntent: 'transactional',
          estimatedDemand: 'High',
          targetCategory: 'Oversized T-Shirts',
          placement: 'Product title & tags',
        },
      ],
      productOptimizations: [
        {
          productId: 'prod-1',
          seoTitle: 'Obsidian Core 280 GSM Oversized Tee India | AVEZQARIO',
          seoDescription: 'Shop Obsidian Core 280 GSM boxy oversized cotton tee in India.',
          tags: ['280 GSM Tee', 'Oversized Streetwear!'],
          reason: 'Matches high-intent 280 GSM queries.',
        },
        {
          productId: 'nonexistent-prod',
          seoTitle: 'Should be skipped',
          seoDescription: 'Skip',
          tags: ['bad'],
          reason: 'Invalid',
        },
      ],
    },
    [{ id: 'prod-1', name: 'Obsidian Core Oversized Tee', tags: ['drop-01'] }],
    [{ url: 'https://trends.google.com/trends/', title: 'Google Trends' }],
  );

  assert.equal(result.productOptimizations.length, 1);
  assert.equal(result.productOptimizations[0].productId, 'prod-1');
  assert.deepEqual(result.productOptimizations[0].tags, [
    'drop-01',
    '280-gsm-tee',
    'oversized-streetwear',
  ]);
  assert.deepEqual(result.siteSeo.seoKeywords, [
    'oversized t shirt india',
    'heavyweight hoodie india',
    '280 gsm oversized tee india',
  ]);
  assert.equal(result.sources.length, 1);
});

test('normalizeCopilotResult validates actions against real store IDs and rejects invalid ones', () => {
  const ctx: AiCopilotStoreContext = {
    orders: [
      {
        id: 'ord-101',
        orderNumber: 'AVZ-100101',
        customerName: 'Aarav Shah',
        city: 'Mumbai',
        totalAmount: 4499,
        paymentMethod: 'razorpay',
        paymentStatus: 'paid',
        orderStatus: 'placed',
        emailStatus: 'failed',
        createdAt: '2026-12-10T10:00:00.000Z',
      },
    ],
    products: [
      {
        id: 'prod-hoodie',
        name: 'Atelier Washed Hoodie',
        sku: 'AVZ-HD-001',
        categoryName: 'Hoodies',
        price: 4499,
        totalStock: 4,
        inventory: { XS: 0, S: 1, M: 1, L: 1, XL: 1, XXL: 0 },
        status: 'active',
      },
    ],
    discounts: [
      {
        id: 'disc-drop10',
        code: 'DROP10',
        title: '10% off launch',
        type: 'percentage',
        value: 10,
        minOrderAmount: 1999,
        active: true,
        usageCount: 3,
      },
    ],
    siteSettings: {
      brandTagline: 'BUILT DIFFERENT. WORN DIFFERENT.',
      announcementEnabled: true,
      announcementText: 'Free shipping above 2999',
      freeShippingThreshold: 2999,
    },
    metrics: {
      revenue: 4499,
      ordersCount: 1,
      activeProducts: 1,
      lowStockCount: 1,
      subscribersCount: 2,
      customersCount: 1,
    },
  };

  const result = normalizeCopilotResult(
    {
      reply: 'Order AVZ-100101 has a failed email and needs confirmation.',
      highlights: ['1 order placed awaiting confirmation', 'Low stock on XS hoodie'],
      actions: [
        {
          type: 'update_order_status',
          title: 'Confirm AVZ-100101',
          description: 'Move paid order to confirmed',
          orderId: 'ord-101',
          orderStatus: 'confirmed',
        },
        {
          type: 'update_order_status',
          title: 'Fake order',
          description: 'Should be filtered out',
          orderId: 'ord-missing',
          orderStatus: 'confirmed',
        },
        {
          type: 'adjust_stock',
          title: 'Restock XS',
          description: 'Add 10 units to XS',
          productId: 'prod-hoodie',
          size: 'xs',
          delta: 10,
          reason: 'Replenish sold out size',
        },
        {
          type: 'create_discount',
          title: 'Create DROP15',
          description: 'Weekend promo',
          code: 'drop 15!',
          discountTitle: '15% Weekend Offer',
          discountType: 'percentage',
          value: 15,
          minOrderAmount: 2499,
        },
        {
          type: 'create_discount',
          title: 'Invalid 99% discount',
          description: 'Rejected > 90%',
          code: 'FREE99',
          discountType: 'percentage',
          value: 99,
          minOrderAmount: 0,
        },
      ],
    },
    ctx,
  );

  assert.equal(result.highlights.length, 2);
  assert.equal(result.actions.length, 3);
  assert.equal(result.actions[0].type, 'update_order_status');
  assert.equal(result.actions[1].type, 'adjust_stock');
  if (result.actions[1].type === 'adjust_stock') {
    assert.equal(result.actions[1].size, 'XS');
    assert.equal(result.actions[1].delta, 10);
  }
  assert.equal(result.actions[2].type, 'create_discount');
  if (result.actions[2].type === 'create_discount') {
    assert.equal(result.actions[2].code, 'DROP15');
  }
});

test('formatGeminiError maps 429 quota, Speakeasy data$, and API key errors cleanly', () => {
  const rateErr = Object.assign(new Error('too_many_requests'), { statusCode: 429 });
  assert.equal(formatGeminiError(rateErr).status, 429);
  assert.match(formatGeminiError(rateErr).message, /quota or rate limit/i);

  const speakeasyErr = {
    'data$': {
      httpMeta: { response: { status: 429 } },
      error: { code: 429, message: 'You exceeded your current quota' },
    },
  };
  assert.equal(formatGeminiError(speakeasyErr).status, 429);
  assert.match(formatGeminiError(speakeasyErr).message, /quota or rate limit/i);

  const authErr = Object.assign(new Error('API key invalid'), { statusCode: 403 });
  assert.equal(formatGeminiError(authErr).status, 502);
  assert.match(formatGeminiError(authErr).message, /GEMINI_API_KEY/);
});
