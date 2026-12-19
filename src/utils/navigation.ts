import type {
  AppView,
  NavigationConfig,
  NavigationItem,
  NavigationLinkType,
  NavigationTarget,
} from '../types';

export const MAX_NAV_DEPTH = 4;
export const MAX_NAV_TOTAL_ITEMS = 250;
export const MAX_NAV_CHILDREN_PER_NODE = 40;
export const MAX_NAV_TOP_LEVEL = 30;

export const INTERNAL_PAGE_OPTIONS: { label: string; url: string; view: AppView }[] = [
  { label: 'Home', url: '/', view: 'home' },
  { label: 'Shop All', url: '/shop', view: 'shop' },
  { label: 'Collections', url: '/collections', view: 'collections' },
  { label: 'Blogs / Editorial', url: '/blogs', view: 'blogs' },
  { label: 'About', url: '/about', view: 'about' },
  { label: 'Contact', url: '/contact', view: 'contact' },
  { label: 'FAQ', url: '/faq', view: 'faq' },
  { label: 'Privacy Policy', url: '/privacy-policy', view: 'privacy-policy' },
  { label: 'Refund Policy', url: '/refund-policy', view: 'refund-policy' },
  { label: 'Store Location', url: '/store-location', view: 'store-location' },
  { label: 'Shipping & Return', url: '/shipping-return', view: 'shipping-return' },
  { label: 'Terms & Conditions', url: '/terms-and-conditions', view: 'terms-and-conditions' },
  { label: 'Size Guide', url: '/size-guide', view: 'size-guide' },
  { label: 'Shopping Bag', url: '/cart', view: 'cart' },
  { label: 'Account & Orders', url: '/account', view: 'account' },
  { label: 'Checkout', url: '/checkout', view: 'checkout' },
];

export const DEFAULT_NAVIGATION_ITEMS: NavigationItem[] = [
  {
    id: 'nav-home',
    title: 'Home',
    url: '/',
    linkType: 'page',
    target: '_self',
    enabled: true,
    sortOrder: 0,
    children: [],
  },
  {
    id: 'nav-shop',
    title: 'Shop',
    url: '/shop',
    linkType: 'page',
    target: '_self',
    enabled: true,
    sortOrder: 1,
    children: [],
  },
  {
    id: 'nav-blogs',
    title: 'Blogs',
    url: '/blogs',
    linkType: 'blog',
    target: '_self',
    enabled: true,
    sortOrder: 2,
    children: [],
  },
  {
    id: 'nav-collection',
    title: 'Collection',
    url: '/collections',
    linkType: 'collection',
    target: '_self',
    enabled: true,
    sortOrder: 3,
    children: [],
  },
  {
    id: 'nav-pages',
    title: 'Pages',
    url: '/about',
    linkType: 'page',
    target: '_self',
    enabled: true,
    sortOrder: 4,
    children: [
      {
        id: 'nav-pages-about',
        title: 'About',
        url: '/about',
        linkType: 'page',
        target: '_self',
        enabled: true,
        sortOrder: 0,
        children: [],
      },
      {
        id: 'nav-pages-contact',
        title: 'Contact',
        url: '/contact',
        linkType: 'page',
        target: '_self',
        enabled: true,
        sortOrder: 1,
        children: [],
      },
      {
        id: 'nav-pages-faq',
        title: 'FAQ',
        url: '/faq',
        linkType: 'page',
        target: '_self',
        enabled: true,
        sortOrder: 2,
        children: [],
      },
      {
        id: 'nav-pages-privacy',
        title: 'Privacy Policy',
        url: '/privacy-policy',
        linkType: 'page',
        target: '_self',
        enabled: true,
        sortOrder: 3,
        children: [],
      },
      {
        id: 'nav-pages-refund',
        title: 'Refund Policy',
        url: '/refund-policy',
        linkType: 'page',
        target: '_self',
        enabled: true,
        sortOrder: 4,
        children: [],
      },
      {
        id: 'nav-pages-store-location',
        title: 'Store Location',
        url: '/store-location',
        linkType: 'page',
        target: '_self',
        enabled: true,
        sortOrder: 5,
        children: [],
      },
      {
        id: 'nav-pages-shipping',
        title: 'Shipping & Return',
        url: '/shipping-return',
        linkType: 'page',
        target: '_self',
        enabled: true,
        sortOrder: 6,
        children: [],
      },
      {
        id: 'nav-pages-terms',
        title: 'Terms & Conditions',
        url: '/terms-and-conditions',
        linkType: 'page',
        target: '_self',
        enabled: true,
        sortOrder: 7,
        children: [],
      },
    ],
  },
];

export const DEFAULT_NAVIGATION_CONFIG: NavigationConfig = {
  id: 'main',
  status: 'published',
  version: 1,
  items: DEFAULT_NAVIGATION_ITEMS,
  publishedItems: DEFAULT_NAVIGATION_ITEMS,
};

const VALID_LINK_TYPES = new Set<NavigationLinkType>([
  'page',
  'collection',
  'product',
  'blog',
  'external',
  'custom',
]);

export function sanitizeNavigationUrl(rawUrl: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'URL cannot be empty.' };
  }
  if (trimmed.length > 500) {
    return { valid: false, normalized: '', error: 'URL exceeds 500 characters.' };
  }
  // Block dangerous schemes such as javascript:, data:, vbscript:
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { valid: false, normalized: '', error: 'Unsupported or unsafe URL scheme.' };
  }
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      return { valid: false, normalized: '', error: 'Protocol-relative URLs are not allowed.' };
    }
    return { valid: true, normalized: trimmed };
  }
  if (trimmed.startsWith('#')) {
    return { valid: true, normalized: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { valid: true, normalized: parsed.toString() };
    }
    return { valid: false, normalized: '', error: 'External links must use https:// or http://.' };
  } catch {
    return {
      valid: false,
      normalized: '',
      error: 'Use an internal path starting with / or a full https:// URL.',
    };
  }
}

export function normalizeId(rawId: unknown, fallbackPrefix = 'nav'): string {
  const cleaned =
    typeof rawId === 'string'
      ? rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : '';
  return cleaned || `${fallbackPrefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function validateAndNormalizeNavigationTree(rawItems: unknown): {
  valid: boolean;
  items: NavigationItem[];
  errors: string[];
  totalCount: number;
} {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  let totalCount = 0;

  if (!Array.isArray(rawItems)) {
    return {
      valid: false,
      items: [],
      errors: ['Navigation menu must be an array of items.'],
      totalCount: 0,
    };
  }

  if (rawItems.length > MAX_NAV_TOP_LEVEL) {
    errors.push(`Maximum ${MAX_NAV_TOP_LEVEL} top-level menu items allowed.`);
  }

  const walk = (nodes: unknown[], depth: number, pathLabel: string): NavigationItem[] => {
    if (depth > MAX_NAV_DEPTH) {
      errors.push(`${pathLabel}: exceeds maximum nesting depth of ${MAX_NAV_DEPTH} levels.`);
      return [];
    }
    if (nodes.length > MAX_NAV_CHILDREN_PER_NODE) {
      errors.push(`${pathLabel}: exceeds maximum ${MAX_NAV_CHILDREN_PER_NODE} items per group.`);
    }

    const normalized: NavigationItem[] = [];
    nodes.slice(0, MAX_NAV_CHILDREN_PER_NODE).forEach((entry, idx) => {
      totalCount += 1;
      if (totalCount > MAX_NAV_TOTAL_ITEMS) {
        if (totalCount === MAX_NAV_TOTAL_ITEMS + 1) {
          errors.push(`Maximum ${MAX_NAV_TOTAL_ITEMS} total navigation items exceeded.`);
        }
        return;
      }

      if (!entry || typeof entry !== 'object') {
        errors.push(`${pathLabel} item #${idx + 1}: invalid menu item object.`);
        return;
      }

      const raw = entry as Record<string, unknown>;
      const title = typeof raw.title === 'string' ? raw.title.trim() : '';
      const labelForErr = title ? `"${title}"` : `${pathLabel} item #${idx + 1}`;

      if (!title || title.length > 60) {
        errors.push(`${labelForErr}: title must be 1–60 characters.`);
      }

      const id = normalizeId(raw.id);
      if (seenIds.has(id)) {
        errors.push(`${labelForErr}: duplicate menu ID "${id}".`);
      }
      seenIds.add(id);

      const urlCheck = sanitizeNavigationUrl(typeof raw.url === 'string' ? raw.url : '');
      if (!urlCheck.valid) {
        errors.push(`${labelForErr}: ${urlCheck.error || 'invalid URL.'}`);
      }

      const linkType: NavigationLinkType =
        typeof raw.linkType === 'string' && VALID_LINK_TYPES.has(raw.linkType as NavigationLinkType)
          ? (raw.linkType as NavigationLinkType)
          : urlCheck.normalized.startsWith('http')
            ? 'external'
            : 'page';

      const target: NavigationTarget = raw.target === '_blank' ? '_blank' : '_self';
      const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : true;
      const sortOrder =
        typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
          ? Math.max(0, Math.floor(raw.sortOrder))
          : idx;

      const rawChildren = Array.isArray(raw.children) ? raw.children : [];
      const children =
        rawChildren.length > 0 ? walk(rawChildren, depth + 1, `${pathLabel} > ${title || id}`) : [];

      normalized.push({
        id,
        title: title.slice(0, 60),
        url: urlCheck.valid ? urlCheck.normalized : '/',
        linkType,
        target,
        enabled,
        sortOrder: idx,
        children,
      });
    });

    return normalized.map((item, idx) => ({ ...item, sortOrder: idx }));
  };

  const items = walk(rawItems.slice(0, MAX_NAV_TOP_LEVEL), 1, 'Root');

  return {
    valid: errors.length === 0,
    items,
    errors,
    totalCount,
  };
}

export function getVisibleNavigationItems(items: NavigationItem[]): NavigationItem[] {
  return [...items]
    .filter((item) => item.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((item) => ({
      ...item,
      children: getVisibleNavigationItems(item.children || []),
    }));
}

export function resolveNavigationUrlToRoute(rawUrl: string):
  | { external: true; href: string }
  | {
      external: false;
      view: AppView;
      categorySlug?: string;
      productSlug?: string;
      blogSlug?: string;
      path: string;
    } {
  const url = (rawUrl || '/').trim();
  if (/^https?:\/\//i.test(url)) {
    return { external: true, href: url };
  }

  const cleanPath = (url.split('?')[0].split('#')[0] || '/').replace(/\/+$/, '') || '/';
  const lower = cleanPath.toLowerCase();

  if (lower === '/') return { external: false, view: 'home', path: '/' };
  if (lower === '/shop') return { external: false, view: 'shop', path: '/shop' };
  if (lower === '/collections' || lower === '/collection') {
    return { external: false, view: 'collections', path: '/collections' };
  }
  if (lower.startsWith('/collections/')) {
    const slug = cleanPath.slice('/collections/'.length).trim();
    return {
      external: false,
      view: 'collections',
      categorySlug: slug,
      path: `/collections/${slug}`,
    };
  }
  if (lower.startsWith('/product/')) {
    const slug = cleanPath.slice('/product/'.length).trim();
    return {
      external: false,
      view: 'product',
      productSlug: slug,
      path: `/product/${slug}`,
    };
  }
  if (lower === '/blogs' || lower === '/blog') {
    return { external: false, view: 'blogs', path: '/blogs' };
  }
  if (lower.startsWith('/blogs/')) {
    const slug = cleanPath.slice('/blogs/'.length).trim();
    return {
      external: false,
      view: 'blogs',
      blogSlug: slug,
      path: `/blogs/${slug}`,
    };
  }
  if (lower === '/about' || lower === '/pages/about') {
    return { external: false, view: 'about', path: '/about' };
  }
  if (lower === '/contact' || lower === '/pages/contact') {
    return { external: false, view: 'contact', path: '/contact' };
  }
  if (lower === '/faq' || lower === '/pages/faq') {
    return { external: false, view: 'faq', path: '/faq' };
  }
  if (lower === '/privacy-policy' || lower === '/pages/privacy-policy') {
    return { external: false, view: 'privacy-policy', path: '/privacy-policy' };
  }
  if (lower === '/refund-policy' || lower === '/pages/refund-policy') {
    return { external: false, view: 'refund-policy', path: '/refund-policy' };
  }
  if (lower === '/store-location' || lower === '/pages/store-location') {
    return { external: false, view: 'store-location', path: '/store-location' };
  }
  if (lower === '/shipping-return' || lower === '/pages/shipping-return') {
    return { external: false, view: 'shipping-return', path: '/shipping-return' };
  }
  if (lower === '/terms-and-conditions' || lower === '/pages/terms-and-conditions') {
    return { external: false, view: 'terms-and-conditions', path: '/terms-and-conditions' };
  }
  if (lower === '/size-guide') {
    return { external: false, view: 'size-guide', path: '/size-guide' };
  }
  if (lower === '/cart') {
    return { external: false, view: 'cart', path: '/cart' };
  }
  if (lower === '/checkout') {
    return { external: false, view: 'checkout', path: '/checkout' };
  }
  if (lower === '/account') {
    return { external: false, view: 'account', path: '/account' };
  }
  if (lower.startsWith('/admin')) {
    return { external: false, view: 'admin', path: '/admin' };
  }

  return { external: false, view: 'home', path: '/' };
}

export function viewToPath(view: AppView, extraSlug?: string): string {
  switch (view) {
    case 'home':
      return '/';
    case 'shop':
      return '/shop';
    case 'collections':
      return extraSlug ? `/collections/${extraSlug}` : '/collections';
    case 'product':
      return extraSlug ? `/product/${extraSlug}` : '/shop';
    case 'blogs':
      return extraSlug ? `/blogs/${extraSlug}` : '/blogs';
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'faq':
      return '/faq';
    case 'store-location':
      return '/store-location';
    case 'privacy-policy':
      return '/privacy-policy';
    case 'refund-policy':
      return '/refund-policy';
    case 'shipping-return':
      return '/shipping-return';
    case 'terms-and-conditions':
      return '/terms-and-conditions';
    case 'size-guide':
      return '/size-guide';
    case 'cart':
      return '/cart';
    case 'checkout':
      return '/checkout';
    case 'account':
      return '/account';
    case 'admin':
      return '/admin';
    default:
      return '/';
  }
}

/** Tree manipulation helpers for Admin Navigation Builder */

export function findNavItemById(items: NavigationItem[], id: string): NavigationItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    const found = findNavItemById(item.children || [], id);
    if (found) return found;
  }
  return null;
}

export function containsNavItemId(root: NavigationItem, targetId: string): boolean {
  if (root.id === targetId) return true;
  return (root.children || []).some((child) => containsNavItemId(child, targetId));
}

export function getNavSubtreeDepth(node: NavigationItem): number {
  if (!node.children || node.children.length === 0) return 1;
  return 1 + Math.max(...node.children.map((c) => getNavSubtreeDepth(c)));
}

export function getNavItemDepth(items: NavigationItem[], targetId: string, currentDepth = 1): number {
  for (const item of items) {
    if (item.id === targetId) return currentDepth;
    const nested = getNavItemDepth(item.children || [], targetId, currentDepth + 1);
    if (nested > 0) return nested;
  }
  return 0;
}

export function updateNavItemInTree(
  items: NavigationItem[],
  id: string,
  updater: (item: NavigationItem) => NavigationItem,
): NavigationItem[] {
  return items.map((item) => {
    const nextItem = item.id === id ? updater(item) : item;
    return {
      ...nextItem,
      children: updateNavItemInTree(nextItem.children || [], id, updater),
    };
  });
}

export function deleteNavItemFromTree(items: NavigationItem[], id: string): NavigationItem[] {
  return items
    .filter((item) => item.id !== id)
    .map((item, idx) => ({
      ...item,
      sortOrder: idx,
      children: deleteNavItemFromTree(item.children || [], id),
    }));
}

export function addNavItemToTree(
  items: NavigationItem[],
  parentId: string | null,
  newItem: NavigationItem,
): NavigationItem[] {
  if (!parentId) {
    const next = [...items, { ...newItem, sortOrder: items.length }];
    return next.map((item, idx) => ({ ...item, sortOrder: idx }));
  }
  return items.map((item) => {
    if (item.id === parentId) {
      const nextChildren = [...(item.children || []), { ...newItem, sortOrder: (item.children || []).length }];
      return {
        ...item,
        children: nextChildren.map((c, idx) => ({ ...c, sortOrder: idx })),
      };
    }
    return {
      ...item,
      children: addNavItemToTree(item.children || [], parentId, newItem),
    };
  });
}

export function reorderNavSiblings(
  items: NavigationItem[],
  itemId: string,
  direction: 'up' | 'down',
): NavigationItem[] {
  const idx = items.findIndex((i) => i.id === itemId);
  if (idx !== -1) {
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= items.length) return items;
    const copy = [...items];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    return copy.map((it, i) => ({ ...it, sortOrder: i }));
  }
  return items.map((item) => ({
    ...item,
    children: reorderNavSiblings(item.children || [], itemId, direction),
  }));
}

export function moveNavItem(
  items: NavigationItem[],
  sourceId: string,
  targetParentId: string | null,
  targetIndex?: number,
): { ok: boolean; items: NavigationItem[]; error?: string } {
  const sourceItem = findNavItemById(items, sourceId);
  if (!sourceItem) {
    return { ok: false, items, error: 'Source menu item not found.' };
  }
  if (targetParentId && containsNavItemId(sourceItem, targetParentId)) {
    return { ok: false, items, error: 'Cannot move a menu item inside itself or its own submenu.' };
  }

  const parentDepth = targetParentId ? getNavItemDepth(items, targetParentId) : 0;
  if (targetParentId && parentDepth === 0) {
    return { ok: false, items, error: 'Target parent menu not found.' };
  }
  const subtreeDepth = getNavSubtreeDepth(sourceItem);
  if (parentDepth + subtreeDepth > MAX_NAV_DEPTH) {
    return {
      ok: false,
      items,
      error: `Moving this item would exceed the ${MAX_NAV_DEPTH}-level submenu limit.`,
    };
  }

  const stripped = deleteNavItemFromTree(items, sourceId);

  const insertInto = (list: NavigationItem[], parentId: string | null): NavigationItem[] => {
    if (!parentId) {
      const clampedIdx =
        typeof targetIndex === 'number'
          ? Math.max(0, Math.min(list.length, targetIndex))
          : list.length;
      const copy = [...list];
      copy.splice(clampedIdx, 0, sourceItem);
      return copy.map((it, i) => ({ ...it, sortOrder: i }));
    }
    return list.map((node) => {
      if (node.id === parentId) {
        const kids = [...(node.children || [])];
        const clampedIdx =
          typeof targetIndex === 'number'
            ? Math.max(0, Math.min(kids.length, targetIndex))
            : kids.length;
        kids.splice(clampedIdx, 0, sourceItem);
        return {
          ...node,
          children: kids.map((it, i) => ({ ...it, sortOrder: i })),
        };
      }
      return {
        ...node,
        children: insertInto(node.children || [], parentId),
      };
    });
  };

  return { ok: true, items: insertInto(stripped, targetParentId) };
}

export function flattenParentCandidates(
  items: NavigationItem[],
  excludeId?: string,
  depth = 1,
  prefix = '',
): { id: string; label: string; depth: number }[] {
  const result: { id: string; label: string; depth: number }[] = [];
  if (depth >= MAX_NAV_DEPTH) return result;
  for (const item of items) {
    if (item.id === excludeId) continue;
    const label = prefix ? `${prefix} › ${item.title}` : item.title;
    result.push({ id: item.id, label, depth });
    if (item.children && item.children.length > 0 && depth + 1 < MAX_NAV_DEPTH) {
      result.push(...flattenParentCandidates(item.children, excludeId, depth + 1, label));
    }
  }
  return result;
}
