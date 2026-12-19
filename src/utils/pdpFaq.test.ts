import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PDP_FAQ_CONFIG,
  DEFAULT_PDP_FAQ_ITEMS,
  DEFAULT_PDP_FAQ_STYLE,
  interpolateProductTokens,
  parseSafeFaqHtml,
  reorderFaqItemsList,
  resolveProductFaqItems,
  sanitizeFaqHref,
  sanitizeFaqHtml,
  validateAndNormalizePdpFaqConfig,
  validateAndNormalizePdpFaqItems,
  validateAndNormalizePdpFaqStyle,
} from './pdpFaq';
import type { Product } from '../types';

const SAMPLE_PRODUCT: Product = {
  id: 'prod-obsidian',
  name: 'Obsidian Core Oversized Tee',
  slug: 'obsidian-core-oversized-tee',
  sku: 'AVZ-OS-001',
  categoryId: 'cat-oversized',
  categoryName: 'Oversized T-Shirts',
  description: '280 GSM heavyweight combed cotton tee engineered with dropped shoulders.',
  gsm: '280 GSM',
  fit: 'Boxy Oversized',
  regularPrice: 2199,
  salePrice: null,
  images: ['/img1.jpg'],
  sizes: ['S', 'M', 'L'],
  colors: ['Jet Black'],
  inventory: { S: 5, M: 5, L: 5 },
  available: true,
  isNewArrival: true,
  isBestSeller: false,
  isFeatured: true,
};

describe('PDP FAQ sanitization & AST parsing', () => {
  it('strips scripts, iframes, svgs, and inline event attributes while keeping safe formatting tags', () => {
    const dirty =
      '<p onclick="alert(1)">Hello <strong>World</strong></p>' +
      '<script>fetch("https://evil.test")</script>' +
      '<iframe src="https://evil.test"></iframe>' +
      '<svg onload="alert(2)"></svg>' +
      '<ul><li style="color:red">Wash cold</li></ul>';

    const clean = sanitizeFaqHtml(dirty);
    assert.equal(clean.includes('<script'), false);
    assert.equal(clean.includes('alert('), false);
    assert.equal(clean.includes('<iframe'), false);
    assert.equal(clean.includes('<svg'), false);
    assert.equal(clean.includes('onclick'), false);
    assert.equal(clean.includes('style='), false);
    assert.equal(
      clean,
      '<p>Hello <strong>World</strong></p><ul><li>Wash cold</li></ul>',
    );
  });

  it('rejects javascript: and data: URLs while preserving safe internal and https links', () => {
    assert.equal(sanitizeFaqHref('javascript:alert(1)'), null);
    assert.equal(sanitizeFaqHref('data:text/html,<script>1</script>'), null);
    assert.equal(sanitizeFaqHref('//evil.example/phish'), null);
    assert.equal(sanitizeFaqHref('/size-guide'), '/size-guide');
    assert.equal(sanitizeFaqHref('https://avezqario.in/care'), 'https://avezqario.in/care');

    const cleanedHtml = sanitizeFaqHtml(
      '<p><a href="javascript:alert(1)">Bad</a> and <a href="https://avezqario.in/faq" onclick="x()">Good</a></p>',
    );
    assert.equal(cleanedHtml.includes('javascript:'), false);
    assert.equal(cleanedHtml.includes('onclick'), false);
    assert.equal(
      cleanedHtml.includes('<a href="https://avezqario.in/faq" target="_blank" rel="noopener noreferrer">Good</a>'),
      true,
    );
  });

  it('parses formatted HTML into structured safe React AST nodes', () => {
    const nodes = parseSafeFaqHtml(
      '<p>Intro <strong>bold</strong></p><ul><li>First <a href="/size-guide">Size Guide</a></li></ul>',
    );
    assert.equal(nodes.length, 2);
    assert.equal(nodes[0].type, 'element');
    if (nodes[0].type === 'element') {
      assert.equal(nodes[0].tag, 'p');
      assert.equal(nodes[0].children.length, 2);
    }
    assert.equal(nodes[1].type, 'element');
    if (nodes[1].type === 'element') {
      assert.equal(nodes[1].tag, 'ul');
    }
  });
});

describe('Product token interpolation & custom FAQ resolution', () => {
  it('escapes product fields before inserting into FAQ content', () => {
    const injected = interpolateProductTokens('<p>{{product.description}}</p>', {
      ...SAMPLE_PRODUCT,
      description: 'Cotton & <script>alert(1)</script> blend',
    });
    assert.equal(injected.includes('<script>'), false);
    assert.equal(injected.includes('&lt;script&gt;'), true);
  });

  it('uses global defaults when product has no custom FAQ and uses product custom FAQ when enabled', () => {
    const globalResolved = resolveProductFaqItems(SAMPLE_PRODUCT, DEFAULT_PDP_FAQ_CONFIG);
    assert.equal(globalResolved.length, 4);
    assert.equal(globalResolved[0].title, 'DESCRIPTION');
    assert.equal(globalResolved[0].contentHtml.includes('280 GSM heavyweight combed cotton'), true);

    const productWithCustom: Product = {
      ...SAMPLE_PRODUCT,
      customFaq: {
        enabled: true,
        items: [
          {
            id: 'custom-1',
            title: 'LIMITED DROP CARE',
            contentHtml: '<p>Cold hand wash for {{product.name}}.</p>',
            enabled: true,
            sortOrder: 0,
          },
        ],
      },
    };

    const customResolved = resolveProductFaqItems(productWithCustom, DEFAULT_PDP_FAQ_CONFIG);
    assert.equal(customResolved.length, 1);
    assert.equal(customResolved[0].title, 'LIMITED DROP CARE');
    assert.equal(customResolved[0].contentHtml, '<p>Cold hand wash for Obsidian Core Oversized Tee.</p>');

    // Unrelated product without customFaq continues using global items
    const unrelatedProduct: Product = { ...SAMPLE_PRODUCT, id: 'prod-unrelated', name: 'Travertine Tee' };
    const unrelatedResolved = resolveProductFaqItems(
      unrelatedProduct,
      DEFAULT_PDP_FAQ_CONFIG,
    );
    assert.equal(unrelatedResolved.length, 4);
    assert.equal(unrelatedResolved[0].title, 'DESCRIPTION');
  });
});

describe('FAQ config & style validation + reordering', () => {
  it('reorders items and updates sortOrder cleanly', () => {
    const reordered = reorderFaqItemsList(DEFAULT_PDP_FAQ_ITEMS, 0, 2);
    assert.equal(reordered[0].title, 'PRODUCT DETAILS & CARE');
    assert.equal(reordered[2].title, 'DESCRIPTION');
    assert.deepEqual(
      reordered.map((r) => r.sortOrder),
      [0, 1, 2, 3],
    );
  });

  it('clamps style bounds and rejects invalid hex colors safely', () => {
    const normalized = validateAndNormalizePdpFaqStyle({
      titleFontSize: 999,
      contentFontSize: 4,
      titleFontWeight: 900 as never,
      textColor: 'url(evil)',
      backgroundColor: '#FAF8F4',
      dividerThickness: 10,
      iconStyle: 'plus-minus',
      defaultState: 'first_expanded',
      expandMode: 'multiple',
    });

    assert.equal(normalized.titleFontSize, 24);
    assert.equal(normalized.contentFontSize, 11);
    assert.equal(normalized.titleFontWeight, DEFAULT_PDP_FAQ_STYLE.titleFontWeight);
    assert.equal(normalized.textColor, DEFAULT_PDP_FAQ_STYLE.textColor);
    assert.equal(normalized.backgroundColor, '#FAF8F4');
    assert.equal(normalized.dividerThickness, 3);
    assert.equal(normalized.iconStyle, 'plus-minus');
    assert.equal(normalized.defaultState, 'first_expanded');
    assert.equal(normalized.expandMode, 'multiple');
  });

  it('validates FAQ item collections and full config payloads', () => {
    const invalidRes = validateAndNormalizePdpFaqItems([
      { id: 'bad', title: '', contentHtml: '<p>Missing title</p>', enabled: true, sortOrder: 0 },
    ]);
    assert.equal(invalidRes.valid, false);
    assert.equal(invalidRes.errors.length, 1);

    const cfgRes = validateAndNormalizePdpFaqConfig({
      enabled: true,
      status: 'published',
      version: 2,
      items: DEFAULT_PDP_FAQ_ITEMS,
      publishedItems: DEFAULT_PDP_FAQ_ITEMS,
      style: DEFAULT_PDP_FAQ_STYLE,
    });
    assert.equal(cfgRes.valid, true);
    assert.equal(cfgRes.config.items.length, 4);
  });
});
