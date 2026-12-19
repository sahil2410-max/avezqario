import type {
  CartItem,
  OrderAttribution,
  OrderStatus,
  Product,
  ShippingAddressInput,
  SizeCode,
  SortOption,
} from '../types';

export const FREE_SHIPPING_THRESHOLD_INR = 2999;
export const STANDARD_SHIPPING_FEE_INR = 199;

export const ORDER_STATUS_LIST: OrderStatus[] = [
  'pending',
  'placed',
  'confirmed',
  'processing',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'refunded',
];

export function formatOrderStatusLabel(status: OrderStatus): string {
  const labels: Record<OrderStatus, string> = {
    pending: 'Pending',
    placed: 'Placed',
    confirmed: 'Confirmed',
    processing: 'Processing',
    packed: 'Packed',
    shipped: 'Shipped',
    out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
  };
  return labels[status] || status;
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function getEffectivePrice(product: Pick<Product, 'regularPrice' | 'salePrice'>): number {
  if (
    typeof product.salePrice === 'number' &&
    product.salePrice > 0 &&
    product.salePrice < product.regularPrice
  ) {
    return product.salePrice;
  }
  return product.regularPrice;
}

export function getDiscountPercent(
  product: Pick<Product, 'regularPrice' | 'salePrice' | 'compareAtPrice'>,
): number {
  const effective = getEffectivePrice(product);
  const strike = Math.max(
    typeof product.compareAtPrice === 'number' && product.compareAtPrice > effective
      ? product.compareAtPrice
      : 0,
    effective < product.regularPrice ? product.regularPrice : 0,
  );
  if (strike <= 0 || effective >= strike) {
    return 0;
  }
  return Math.round(((strike - effective) / strike) * 100);
}

export function getSizeStock(product: Pick<Product, 'inventory' | 'available'>, size: SizeCode): number {
  if (!product.available) return 0;
  const stock = product.inventory[size];
  return typeof stock === 'number' && stock > 0 ? Math.floor(stock) : 0;
}

export function isSizeInStock(product: Pick<Product, 'inventory' | 'available'>, size: SizeCode): boolean {
  return getSizeStock(product, size) > 0;
}

export function getTotalStock(product: Pick<Product, 'inventory' | 'available'>): number {
  if (!product.available) return 0;
  return Object.values(product.inventory).reduce((sum, val) => {
    const qty = typeof val === 'number' && val > 0 ? Math.floor(val) : 0;
    return sum + qty;
  }, 0);
}

export function buildCartItemId(productId: string, size: SizeCode, color: string): string {
  const colorSlug = color.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'default';
  return `${productId}__${size}__${colorSlug}`;
}

export function calculateCartTotals(
  items: Pick<CartItem, 'unitPrice' | 'quantity'>[],
  freeThreshold = FREE_SHIPPING_THRESHOLD_INR,
  standardFee = STANDARD_SHIPPING_FEE_INR,
) {
  const itemCount = items.reduce((sum, item) => sum + Math.max(0, Math.floor(item.quantity)), 0);
  const subtotal = items.reduce(
    (sum, item) => sum + Math.max(0, item.unitPrice) * Math.max(0, Math.floor(item.quantity)),
    0,
  );
  const shippingFee =
    subtotal === 0 ? 0 : subtotal >= freeThreshold ? 0 : standardFee;
  const totalAmount = subtotal + shippingFee;
  const remainingForFreeShipping = Math.max(0, freeThreshold - subtotal);

  return {
    itemCount,
    subtotal,
    shippingFee,
    totalAmount,
    remainingForFreeShipping,
  };
}

export interface ProductFilterOptions {
  search?: string;
  categoryId?: string;
  size?: SizeCode | 'all';
  maxPrice?: number | null;
  sort?: SortOption;
  getProductPrice?: (product: Product) => number;
}

export function filterAndSortProducts(products: Product[], options: ProductFilterOptions): Product[] {
  const query = (options.search ?? '').trim().toLowerCase();
  const categoryId = options.categoryId && options.categoryId !== 'all' ? options.categoryId : null;
  const size = options.size && options.size !== 'all' ? options.size : null;
  const maxPrice =
    typeof options.maxPrice === 'number' && options.maxPrice > 0 ? options.maxPrice : null;
  const resolvePrice = options.getProductPrice || ((p: Product) => getEffectivePrice(p));

  const filtered = products.filter((product) => {
    if (categoryId && product.categoryId !== categoryId) return false;
    if (query) {
      const haystack = `${product.name} ${product.categoryName} ${product.sku} ${product.description}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (size) {
      if (!product.sizes.includes(size) || !isSizeInStock(product, size)) return false;
    }
    if (maxPrice !== null && resolvePrice(product) > maxPrice) return false;
    return true;
  });

  const sorted = [...filtered];
  switch (options.sort) {
    case 'price-asc':
      sorted.sort((a, b) => resolvePrice(a) - resolvePrice(b));
      break;
    case 'price-desc':
      sorted.sort((a, b) => resolvePrice(b) - resolvePrice(a));
      break;
    case 'newest':
      sorted.sort((a, b) => Number(b.isNewArrival) - Number(a.isNewArrival));
      break;
    case 'featured':
    default:
      sorted.sort(
        (a, b) =>
          Number(b.isFeatured) - Number(a.isFeatured) ||
          Number(b.isBestSeller) - Number(a.isBestSeller),
      );
      break;
  }
  return sorted;
}

export function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function validateIndianCheckout(
  input: ShippingAddressInput,
): Partial<Record<keyof ShippingAddressInput, string>> {
  const errors: Partial<Record<keyof ShippingAddressInput, string>> = {};

  if (input.fullName.trim().length < 2) {
    errors.fullName = 'Enter the recipient’s full name.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  const normalizedPhone = input.phone.replace(/[\s\-+]/g, '');
  if (!/^(91)?[6-9][0-9]{9}$/.test(normalizedPhone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number.';
  }
  if (input.line1.trim().length < 5) {
    errors.line1 = 'Enter the complete street address.';
  }
  if (input.city.trim().length < 2) {
    errors.city = 'Enter your city.';
  }
  if (input.state.trim().length < 2) {
    errors.state = 'Select or enter your state.';
  }
  if (!/^[1-9][0-9]{5}$/.test(input.pinCode.trim())) {
    errors.pinCode = 'Enter a valid 6-digit Indian PIN code.';
  }

  return errors;
}

export function isValidSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function classifyTrafficChannel(
  input: Pick<OrderAttribution, 'utmSource' | 'utmMedium' | 'referrer'>,
): string {
  const src = (input.utmSource || '').trim().toLowerCase();
  const med = (input.utmMedium || '').trim().toLowerCase();
  const ref = (input.referrer || '').trim().toLowerCase();
  const isPaid = /cpc|ppc|paid|ads|display|cpm/.test(med);

  if (src.includes('google') || ref.includes('google.')) {
    return isPaid ? 'Google Ads' : 'Google Organic';
  }
  if (src.includes('instagram') || ref.includes('instagram.com') || ref.includes('l.instagram.com')) {
    return isPaid ? 'Instagram Ads' : 'Instagram';
  }
  if (src.includes('facebook') || src === 'fb' || ref.includes('facebook.com') || ref.includes('fb.com')) {
    return isPaid ? 'Facebook Ads' : 'Facebook';
  }
  if (src.includes('whatsapp') || ref.includes('whatsapp.com') || ref.includes('wa.me')) {
    return 'WhatsApp';
  }
  if (med === 'email' || src.includes('email') || src.includes('newsletter')) {
    return 'Email Campaign';
  }
  if (src) {
    return isPaid ? `${input.utmSource} Ads` : `${input.utmSource}`;
  }
  if (ref) {
    return 'Referral';
  }
  return 'Direct';
}

export type DateRangePreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'all'
  | 'custom';

export function getDateRangeBounds(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  now = new Date(),
): { start: Date | null; end: Date | null } {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  switch (preset) {
    case 'today':
      return { start: startOfDay(now), end: endOfDay(now) };
    case 'yesterday': {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      return { start: startOfDay(y), end: endOfDay(y) };
    }
    case '7d': {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      return { start: startOfDay(s), end: endOfDay(now) };
    }
    case '30d': {
      const s = new Date(now);
      s.setDate(s.getDate() - 29);
      return { start: startOfDay(s), end: endOfDay(now) };
    }
    case 'this_month': {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start: startOfDay(s), end: endOfDay(now) };
    }
    case 'last_month': {
      const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const e = new Date(now.getFullYear(), now.getMonth(), 0);
      return { start: startOfDay(s), end: endOfDay(e) };
    }
    case 'custom': {
      const s = customStart ? startOfDay(new Date(customStart)) : null;
      const e = customEnd ? endOfDay(new Date(customEnd)) : null;
      return {
        start: s && !Number.isNaN(s.getTime()) ? s : null,
        end: e && !Number.isNaN(e.getTime()) ? e : null,
      };
    }
    case 'all':
    default:
      return { start: null, end: null };
  }
}

export function isWithinDateRange(
  isoDate: string | undefined,
  bounds: { start: Date | null; end: Date | null },
): boolean {
  if (!bounds.start && !bounds.end) return true;
  if (!isoDate) return false;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return false;
  if (bounds.start && d < bounds.start) return false;
  if (bounds.end && d > bounds.end) return false;
  return true;
}

export function buildCsvContent(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (val: string | number | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
): void {
  const csv = buildCsvContent(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
