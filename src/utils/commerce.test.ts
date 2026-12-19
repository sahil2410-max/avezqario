import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCartItemId,
  buildCsvContent,
  calculateCartTotals,
  classifyTrafficChannel,
  filterAndSortProducts,
  formatINR,
  getDateRangeBounds,
  getDiscountPercent,
  getEffectivePrice,
  getSizeStock,
  isSizeInStock,
  isValidSafeUrl,
  isWithinDateRange,
  slugify,
  validateIndianCheckout,
} from './commerce';
import type { Product } from '../types';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    name: 'Obsidian Core Oversized Tee',
    slug: 'obsidian-core-oversized-tee',
    sku: 'AVZ-OT-001',
    categoryId: 'cat-oversized',
    categoryName: 'Oversized T-Shirts',
    description: '280 GSM heavyweight cotton tee.',
    regularPrice: 2499,
    salePrice: 1899,
    images: ['/img1.jpg'],
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Jet Black'],
    inventory: { S: 0, M: 5, L: 8, XL: 2 },
    available: true,
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
  },
  {
    id: 'p2',
    name: 'Monolith Backprint Tee',
    slug: 'monolith-backprint-tee',
    sku: 'AVZ-PT-001',
    categoryId: 'cat-printed',
    categoryName: 'Printed T-Shirts',
    description: 'Screenprinted geometric motif.',
    regularPrice: 2199,
    salePrice: null,
    images: ['/img2.jpg'],
    sizes: ['XS', 'S', 'M', 'L'],
    colors: ['Parchment'],
    inventory: { XS: 4, S: 6, M: 3, L: 0 },
    available: true,
    isNewArrival: false,
    isBestSeller: true,
    isFeatured: false,
  },
  {
    id: 'p3',
    name: 'Atelier Heavy Hoodie',
    slug: 'atelier-heavy-hoodie',
    sku: 'AVZ-HD-001',
    categoryId: 'cat-hoodies',
    categoryName: 'Hoodies',
    description: '460 GSM washed French terry.',
    regularPrice: 4999,
    salePrice: 3999,
    images: ['/img3.jpg'],
    sizes: ['M', 'L', 'XL'],
    colors: ['Washed Charcoal'],
    inventory: { M: 2, L: 2, XL: 1 },
    available: true,
    isNewArrival: true,
    isBestSeller: false,
    isFeatured: true,
  },
];

test('formatINR formats Indian rupees correctly', () => {
  assert.equal(formatINR(1899), '₹1,899');
  assert.equal(formatINR(125000), '₹1,25,000');
  assert.equal(formatINR(0), '₹0');
});

test('pricing and discount helpers handle sale and non-sale products', () => {
  assert.equal(getEffectivePrice(sampleProducts[0]), 1899);
  assert.equal(getDiscountPercent(sampleProducts[0]), 24);
  assert.equal(getEffectivePrice(sampleProducts[1]), 2199);
  assert.equal(getDiscountPercent(sampleProducts[1]), 0);
});

test('size inventory prevents ordering out-of-stock sizes', () => {
  assert.equal(getSizeStock(sampleProducts[0], 'S'), 0);
  assert.equal(isSizeInStock(sampleProducts[0], 'S'), false);
  assert.equal(isSizeInStock(sampleProducts[0], 'M'), true);
  assert.equal(isSizeInStock({ ...sampleProducts[0], available: false }, 'M'), false);
});

test('calculateCartTotals applies free shipping threshold accurately', () => {
  const below = calculateCartTotals([{ unitPrice: 1899, quantity: 1 }]);
  assert.equal(below.itemCount, 1);
  assert.equal(below.subtotal, 1899);
  assert.equal(below.shippingFee, 199);
  assert.equal(below.totalAmount, 2098);
  assert.equal(below.remainingForFreeShipping, 1100);

  const above = calculateCartTotals([{ unitPrice: 1899, quantity: 2 }]);
  assert.equal(above.shippingFee, 0);
  assert.equal(above.totalAmount, 3798);
  assert.equal(above.remainingForFreeShipping, 0);

  const empty = calculateCartTotals([]);
  assert.equal(empty.shippingFee, 0);
  assert.equal(empty.totalAmount, 0);
});

test('filterAndSortProducts filters by category, in-stock size, price, and sorts', () => {
  const byCategory = filterAndSortProducts(sampleProducts, { categoryId: 'cat-printed' });
  assert.equal(byCategory.length, 1);
  assert.equal(byCategory[0].id, 'p2');

  const bySize = filterAndSortProducts(sampleProducts, { size: 'S' });
  // p1 has S stock = 0 so it must be excluded
  assert.deepEqual(
    bySize.map((p) => p.id),
    ['p2'],
  );

  const sortedAsc = filterAndSortProducts(sampleProducts, { sort: 'price-asc' });
  assert.deepEqual(
    sortedAsc.map((p) => p.id),
    ['p1', 'p2', 'p3'],
  );

  const under2500 = filterAndSortProducts(sampleProducts, { maxPrice: 2500 });
  assert.equal(under2500.length, 2);
});

test('validateIndianCheckout validates phone, email, and 6-digit PIN code', () => {
  const invalid = validateIndianCheckout({
    fullName: 'A',
    email: 'bad-email',
    phone: '12345',
    line1: '1',
    line2: '',
    city: '',
    state: '',
    pinCode: '01234',
  });
  assert.ok(invalid.fullName);
  assert.ok(invalid.email);
  assert.ok(invalid.phone);
  assert.ok(invalid.line1);
  assert.ok(invalid.city);
  assert.ok(invalid.state);
  assert.ok(invalid.pinCode);

  const valid = validateIndianCheckout({
    fullName: 'Aarav Mehta',
    email: 'aarav@example.com',
    phone: '+91 9876543210',
    line1: '14 Bandra West Linking Road',
    line2: 'Apt 4B',
    city: 'Mumbai',
    state: 'Maharashtra',
    pinCode: '400050',
  });
  assert.deepEqual(valid, {});
});

test('helper utilities slugify, build cart IDs, and reject unsafe URLs', () => {
  assert.equal(slugify('Oversized Core Tee 280 GSM'), 'oversized-core-tee-280-gsm');
  assert.equal(buildCartItemId('p1', 'L', 'Washed Black'), 'p1__L__washed-black');
  assert.equal(isValidSafeUrl('/src/assets/images/test.jpg'), true);
  assert.equal(isValidSafeUrl('https://example.com/photo.jpg'), true);
  assert.equal(isValidSafeUrl('javascript:alert(1)'), false);
});

test('classifyTrafficChannel accurately attributes UTMs and referrers', () => {
  assert.equal(classifyTrafficChannel({}), 'Direct');
  assert.equal(classifyTrafficChannel({ referrer: 'https://www.google.com/search?q=avezqario' }), 'Google Organic');
  assert.equal(classifyTrafficChannel({ utmSource: 'google', utmMedium: 'cpc' }), 'Google Ads');
  assert.equal(classifyTrafficChannel({ referrer: 'https://l.instagram.com/' }), 'Instagram');
  assert.equal(classifyTrafficChannel({ utmSource: 'facebook', utmMedium: 'paid_social' }), 'Facebook Ads');
  assert.equal(classifyTrafficChannel({ utmSource: 'whatsapp' }), 'WhatsApp');
  assert.equal(classifyTrafficChannel({ utmMedium: 'email', utmSource: 'newsletter' }), 'Email Campaign');
  assert.equal(classifyTrafficChannel({ referrer: 'https://someblog.example.com' }), 'Referral');
});

test('date range bounds and CSV escaping work accurately', () => {
  const ref = new Date('2026-12-16T12:00:00.000Z');
  const today = getDateRangeBounds('today', undefined, undefined, ref);
  assert.equal(isWithinDateRange('2026-12-16T10:00:00.000Z', today), true);
  assert.equal(isWithinDateRange('2026-12-15T10:00:00.000Z', today), false);

  const csv = buildCsvContent(['Order', 'Note'], [['AVZ-101', 'Call "before" delivery']]);
  assert.equal(csv, '"Order","Note"\n"AVZ-101","Call ""before"" delivery"');
});

