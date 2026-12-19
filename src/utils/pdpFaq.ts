import type {
  PdpFaqAnimationSpeed,
  PdpFaqConfig,
  PdpFaqDefaultState,
  PdpFaqExpandMode,
  PdpFaqIconStyle,
  PdpFaqItem,
  PdpFaqStyleSettings,
  Product,
  ProductCustomFaq,
} from '../types';

export const MAX_FAQ_ITEMS = 20;
export const MAX_FAQ_TITLE_LEN = 120;
export const MAX_FAQ_CONTENT_LEN = 4000;

export const DEFAULT_PDP_FAQ_ITEMS: PdpFaqItem[] = [
  {
    id: 'faq-description',
    title: 'DESCRIPTION',
    contentHtml:
      '<p>{{product.description}}</p><p><strong>Silhouette:</strong> {{product.fit}} · <strong>Collection:</strong> {{product.categoryName}} · <strong>SKU:</strong> {{product.sku}}</p>',
    enabled: true,
    sortOrder: 0,
  },
  {
    id: 'faq-details-care',
    title: 'PRODUCT DETAILS & CARE',
    contentHtml:
      '<ul><li><strong>Fabric &amp; Material:</strong> {{product.gsm}} custom-milled 100% combed cotton jersey / fleece knit.</li><li><strong>Fit &amp; Sizing:</strong> {{product.fit}} drape tailored for structured everyday wear. View our <a href="/size-guide">Size Guide</a> for exact measurements.</li><li><strong>Garment Specifications:</strong> Pre-shrunk reactive dye finish, reinforced shoulder seams, and ribbed collar retention.</li><li><strong>Care Instructions:</strong> Machine wash cold inside-out at 30°C on gentle cycle. Do not bleach, dry flat in shade, and steam or low-iron inside-out away from prints.</li></ul>',
    enabled: true,
    sortOrder: 1,
  },
  {
    id: 'faq-shipping-payment',
    title: 'SHIPPING & PAYMENT',
    contentHtml:
      '<ul><li><strong>Dispatch &amp; Delivery:</strong> Orders ship within 24–48 business hours. Estimated Pan-India express delivery in 3–6 business days.</li><li><strong>Shipping Rates:</strong> Complimentary express shipping on orders above ₹2,999 (₹199 flat rate on orders below ₹2,999).</li><li><strong>Payment Methods:</strong> Accepts UPI, Credit/Debit Cards, NetBanking, Wallets via Razorpay, plus Cash on Delivery on serviceable PIN codes.</li><li><strong>International Orders:</strong> Tracked international courier shipping calculated at checkout; duties and local import taxes apply per destination country. Read <a href="/shipping-return">Shipping &amp; Return</a>.</li></ul>',
    enabled: true,
    sortOrder: 2,
  },
  {
    id: 'faq-return-exchange',
    title: 'RETURN & EXCHANGE',
    contentHtml:
      '<ul><li><strong>Return &amp; Exchange Window:</strong> 7-day hassle-free size exchange or store credit from date of delivery.</li><li><strong>Eligibility Conditions:</strong> Garments must be unworn, unwashed, fragrance-free, and returned with original AVEZQARIO hangtags and packaging intact.</li><li><strong>How to Request:</strong> Open <a href="/account">My Account → Orders</a> or contact <a href="/contact">Customer Care</a> with your order number and preferred size.</li><li><strong>Refund Processing:</strong> Approved refunds or exchanges are processed within 3–5 business days after studio quality inspection. View <a href="/refund-policy">Refund Policy</a>.</li></ul>',
    enabled: true,
    sortOrder: 3,
  },
];

export const DEFAULT_PDP_FAQ_STYLE: PdpFaqStyleSettings = {
  titleFontSize: 13,
  contentFontSize: 13,
  titleFontWeight: 500,
  textColor: '#111111',
  mutedTextColor: '#444444',
  backgroundColor: 'transparent',
  dividerColor: '#DDD7CB',
  dividerThickness: 1,
  desktopPaddingTop: 20,
  desktopPaddingBottom: 8,
  mobilePaddingTop: 16,
  mobilePaddingBottom: 6,
  iconStyle: 'chevron',
  iconPosition: 'right',
  animationSpeed: 'normal',
  defaultState: 'all_collapsed',
  expandMode: 'single',
};

export const DEFAULT_PDP_FAQ_CONFIG: PdpFaqConfig = {
  id: 'main',
  enabled: true,
  status: 'published',
  version: 1,
  items: DEFAULT_PDP_FAQ_ITEMS,
  publishedItems: DEFAULT_PDP_FAQ_ITEMS,
  style: DEFAULT_PDP_FAQ_STYLE,
  publishedStyle: DEFAULT_PDP_FAQ_STYLE,
};

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ul',
  'ol',
  'li',
  'a',
]);

const STRIP_WITH_INNER_CONTENT_TAGS =
  /<\s*(script|style|iframe|object|embed|svg|math|noscript|template)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;

export function escapeHtmlForFaq(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

export function sanitizeFaqHref(rawHref: string): string | null {
  const cleaned = decodeBasicEntities(String(rawHref || '').trim()).replace(/[\u0000-\u001F\u007F]/g, '');
  if (!cleaned || cleaned.length > 500) return null;

  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) {
    return cleaned;
  }

  const lower = cleaned.toLowerCase();
  if (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('tel:')
  ) {
    return cleaned;
  }

  return null;
}

/**
 * Strictly sanitizes admin-authored basic HTML so only safe formatting, lists, and validated links remain.
 */
export function sanitizeFaqHtml(raw: string): string {
  const source = String(raw || '').slice(0, MAX_FAQ_CONTENT_LEN * 2);
  const withoutDangerousBlocks = source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(STRIP_WITH_INNER_CONTENT_TAGS, '')
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|input|textarea|button|meta|link|base)[^>]*\/?\s*>/gi, '');

  const output: string[] = [];
  const tagRegex = /<\/?([a-zA-Z0-9-]+)([^>]*)>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(withoutDangerousBlocks)) !== null) {
    if (match.index > lastIndex) {
      output.push(withoutDangerousBlocks.slice(lastIndex, match.index));
    }

    const fullTag = match[0];
    const tagName = match[1].toLowerCase();
    const attrs = match[2] || '';
    const isClosing = fullTag.startsWith('</');

    if (ALLOWED_TAGS.has(tagName)) {
      if (isClosing) {
        if (tagName !== 'br') {
          output.push(`</${tagName}>`);
        }
      } else if (tagName === 'br') {
        output.push('<br />');
      } else if (tagName === 'a') {
        const hrefMatch =
          attrs.match(/\bhref\s*=\s*"([^"]*)"/i) ||
          attrs.match(/\bhref\s*=\s*'([^']*)'/i) ||
          attrs.match(/\bhref\s*=\s*([^\s>]+)/i);
        const safeHref = hrefMatch ? sanitizeFaqHref(hrefMatch[1]) : null;
        if (safeHref) {
          const isExternal = /^https?:\/\//i.test(safeHref);
          const escapedHref = escapeHtmlForFaq(safeHref);
          output.push(
            isExternal
              ? `<a href="${escapedHref}" target="_blank" rel="noopener noreferrer">`
              : `<a href="${escapedHref}">`,
          );
        } else {
          output.push('<a>');
        }
      } else {
        output.push(`<${tagName}>`);
      }
    }

    lastIndex = tagRegex.lastIndex;
  }

  if (lastIndex < withoutDangerousBlocks.length) {
    output.push(withoutDangerousBlocks.slice(lastIndex));
  }

  return output.join('').trim().slice(0, MAX_FAQ_CONTENT_LEN);
}

export type SafeFaqElementTag =
  | 'p'
  | 'strong'
  | 'em'
  | 'u'
  | 'ul'
  | 'ol'
  | 'li'
  | 'a';

export type SafeFaqNode =
  | { type: 'text'; text: string }
  | { type: 'br' }
  | {
      type: 'element';
      tag: SafeFaqElementTag;
      href?: string;
      external?: boolean;
      children: SafeFaqNode[];
    };

/**
 * Deterministic tokenizer producing a safe AST so React renders formatted HTML natively without dangerouslySetInnerHTML.
 */
export function parseSafeFaqHtml(rawHtml: string): SafeFaqNode[] {
  const safeHtml = sanitizeFaqHtml(rawHtml);
  if (!safeHtml) return [];

  const root: SafeFaqNode[] = [];
  const stack: Array<{ tag: SafeFaqElementTag; children: SafeFaqNode[] }> = [];

  const currentChildren = () =>
    stack.length > 0 ? stack[stack.length - 1].children : root;

  const pushText = (rawText: string) => {
    const decoded = decodeBasicEntities(rawText);
    if (!decoded) return;
    // Normalize single plain-text line breaks outside explicit list structure if no HTML tags surround them
    currentChildren().push({ type: 'text', text: decoded });
  };

  const tokenRegex = /<\/?([a-zA-Z0-9-]+)([^>]*)>/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = tokenRegex.exec(safeHtml)) !== null) {
    if (m.index > lastIdx) {
      pushText(safeHtml.slice(lastIdx, m.index));
    }

    const rawTag = m[0];
    const tagLower = m[1].toLowerCase();
    const attrs = m[2] || '';
    const isClosing = rawTag.startsWith('</');

    if (tagLower === 'br') {
      currentChildren().push({ type: 'br' });
    } else if (ALLOWED_TAGS.has(tagLower)) {
      const canonicalTag: SafeFaqElementTag =
        tagLower === 'b'
          ? 'strong'
          : tagLower === 'i'
            ? 'em'
            : (tagLower as SafeFaqElementTag);

      if (isClosing) {
        // Pop back to matching open element safely
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          if (stack[i].tag === canonicalTag) {
            stack.splice(i);
            break;
          }
        }
      } else {
        let href: string | undefined;
        let external: boolean | undefined;
        if (canonicalTag === 'a') {
          const hrefMatch =
            attrs.match(/\bhref\s*=\s*"([^"]*)"/i) ||
            attrs.match(/\bhref\s*=\s*'([^']*)'/i);
          const validated = hrefMatch ? sanitizeFaqHref(hrefMatch[1]) : null;
          if (validated) {
            href = validated;
            external = /^https?:\/\//i.test(validated);
          }
        }
        const node: Extract<SafeFaqNode, { type: 'element' }> = {
          type: 'element',
          tag: canonicalTag,
          ...(href ? { href, external } : {}),
          children: [],
        };
        currentChildren().push(node);
        stack.push({ tag: canonicalTag, children: node.children });
      }
    }

    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < safeHtml.length) {
    pushText(safeHtml.slice(lastIdx));
  }

  // If plain text without any block wrapper elements, split double-newlines nicely into <p> nodes
  const hasBlockElements = root.some(
    (n) => n.type === 'element' && (n.tag === 'p' || n.tag === 'ul' || n.tag === 'ol'),
  );
  if (!hasBlockElements && safeHtml.includes('\n')) {
    const paragraphs = safeHtml
      .split(/\n{2,}/)
      .map((chunk) => chunk.trim())
      .filter(Boolean);
    if (paragraphs.length > 1) {
      return paragraphs.map((p) => ({
        type: 'element',
        tag: 'p',
        children: parseSafeFaqHtml(p.replace(/\n/g, '<br />')),
      }));
    }
  }

  return root;
}

export function interpolateProductTokens(
  html: string,
  product: Pick<
    Product,
    'name' | 'sku' | 'categoryName' | 'description' | 'gsm' | 'fit' | 'vendor' | 'productType'
  >,
): string {
  const safeValues: Record<string, string> = {
    '{{product.name}}': escapeHtmlForFaq(product.name || 'Garment'),
    '{{product.sku}}': escapeHtmlForFaq(product.sku || 'AVZ'),
    '{{product.categoryName}}': escapeHtmlForFaq(product.categoryName || 'Streetwear'),
    '{{product.description}}': escapeHtmlForFaq(
      product.description || 'Heavyweight combed cotton streetwear essential.',
    ),
    '{{product.gsm}}': escapeHtmlForFaq(product.gsm || '280 GSM'),
    '{{product.fit}}': escapeHtmlForFaq(product.fit || 'Boxy Oversized'),
    '{{product.vendor}}': escapeHtmlForFaq(product.vendor || 'AVEZQARIO'),
    '{{product.productType}}': escapeHtmlForFaq(product.productType || 'Streetwear'),
  };

  let out = String(html || '');
  for (const [token, value] of Object.entries(safeValues)) {
    out = out.split(token).join(value);
  }
  return out;
}

export function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (trimmed === 'transparent') return 'transparent';
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizePdpFaqId(raw: unknown, index: number): string {
  const cleaned =
    typeof raw === 'string'
      ? raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 64)
      : '';
  return cleaned || `faq-item-${index + 1}`;
}

export function validateAndNormalizePdpFaqItems(rawItems: unknown): {
  valid: boolean;
  items: PdpFaqItem[];
  errors: string[];
} {
  if (!Array.isArray(rawItems)) {
    return { valid: false, items: [], errors: ['FAQ items must be an array.'] };
  }

  const errors: string[] = [];
  const seenIds = new Set<string>();
  const normalized: PdpFaqItem[] = [];

  for (let i = 0; i < Math.min(rawItems.length, MAX_FAQ_ITEMS); i += 1) {
    const raw = rawItems[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      errors.push(`Item #${i + 1} is invalid.`);
      continue;
    }

    const title = typeof raw.title === 'string' ? raw.title.trim() : '';
    if (!title || title.length > MAX_FAQ_TITLE_LEN) {
      errors.push(`FAQ item #${i + 1} title must be between 1 and ${MAX_FAQ_TITLE_LEN} characters.`);
      continue;
    }

    const rawContent = typeof raw.contentHtml === 'string' ? raw.contentHtml : '';
    const sanitizedContent = sanitizeFaqHtml(rawContent);
    if (!sanitizedContent) {
      errors.push(`FAQ item "${title}" cannot have empty content.`);
      continue;
    }

    let id = normalizePdpFaqId(raw.id, i);
    if (seenIds.has(id)) {
      id = `${id.slice(0, 50)}-${i + 1}`;
    }
    seenIds.add(id);

    normalized.push({
      id,
      title,
      contentHtml: sanitizedContent,
      enabled: raw.enabled !== false,
      sortOrder: i,
    });
  }

  if (rawItems.length > MAX_FAQ_ITEMS) {
    errors.push(`Maximum ${MAX_FAQ_ITEMS} FAQ items are allowed.`);
  }

  return {
    valid: errors.length === 0,
    items: normalized,
    errors,
  };
}

const VALID_ICON_STYLES: PdpFaqIconStyle[] = ['chevron', 'plus-minus', 'arrow', 'caret'];
const VALID_DEFAULT_STATES: PdpFaqDefaultState[] = ['all_collapsed', 'first_expanded', 'all_expanded'];
const VALID_EXPAND_MODES: PdpFaqExpandMode[] = ['single', 'multiple'];
const VALID_SPEEDS: PdpFaqAnimationSpeed[] = ['fast', 'normal', 'slow'];
const VALID_WEIGHTS = new Set([400, 500, 600, 700]);

export function validateAndNormalizePdpFaqStyle(raw: unknown): PdpFaqStyleSettings {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<PdpFaqStyleSettings>;
  const weight = Number(input.titleFontWeight);

  return {
    titleFontSize: clampInt(input.titleFontSize, 11, 24, DEFAULT_PDP_FAQ_STYLE.titleFontSize),
    contentFontSize: clampInt(input.contentFontSize, 11, 20, DEFAULT_PDP_FAQ_STYLE.contentFontSize),
    titleFontWeight: VALID_WEIGHTS.has(weight)
      ? (weight as 400 | 500 | 600 | 700)
      : DEFAULT_PDP_FAQ_STYLE.titleFontWeight,
    textColor: sanitizeHexColor(input.textColor, DEFAULT_PDP_FAQ_STYLE.textColor),
    mutedTextColor: sanitizeHexColor(input.mutedTextColor, DEFAULT_PDP_FAQ_STYLE.mutedTextColor),
    backgroundColor: sanitizeHexColor(input.backgroundColor, DEFAULT_PDP_FAQ_STYLE.backgroundColor),
    dividerColor: sanitizeHexColor(input.dividerColor, DEFAULT_PDP_FAQ_STYLE.dividerColor),
    dividerThickness: clampInt(input.dividerThickness, 1, 3, DEFAULT_PDP_FAQ_STYLE.dividerThickness),
    desktopPaddingTop: clampInt(input.desktopPaddingTop, 0, 80, DEFAULT_PDP_FAQ_STYLE.desktopPaddingTop),
    desktopPaddingBottom: clampInt(input.desktopPaddingBottom, 0, 80, DEFAULT_PDP_FAQ_STYLE.desktopPaddingBottom),
    mobilePaddingTop: clampInt(input.mobilePaddingTop, 0, 64, DEFAULT_PDP_FAQ_STYLE.mobilePaddingTop),
    mobilePaddingBottom: clampInt(input.mobilePaddingBottom, 0, 64, DEFAULT_PDP_FAQ_STYLE.mobilePaddingBottom),
    iconStyle: VALID_ICON_STYLES.includes(input.iconStyle as PdpFaqIconStyle)
      ? (input.iconStyle as PdpFaqIconStyle)
      : DEFAULT_PDP_FAQ_STYLE.iconStyle,
    iconPosition: input.iconPosition === 'left' ? 'left' : 'right',
    animationSpeed: VALID_SPEEDS.includes(input.animationSpeed as PdpFaqAnimationSpeed)
      ? (input.animationSpeed as PdpFaqAnimationSpeed)
      : DEFAULT_PDP_FAQ_STYLE.animationSpeed,
    defaultState: VALID_DEFAULT_STATES.includes(input.defaultState as PdpFaqDefaultState)
      ? (input.defaultState as PdpFaqDefaultState)
      : DEFAULT_PDP_FAQ_STYLE.defaultState,
    expandMode: VALID_EXPAND_MODES.includes(input.expandMode as PdpFaqExpandMode)
      ? (input.expandMode as PdpFaqExpandMode)
      : DEFAULT_PDP_FAQ_STYLE.expandMode,
  };
}

export function normalizeProductCustomFaq(raw: unknown): ProductCustomFaq | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as { enabled?: unknown; items?: unknown };
  const res = validateAndNormalizePdpFaqItems(Array.isArray(obj.items) ? obj.items : []);
  return {
    enabled: Boolean(obj.enabled),
    items: res.items,
  };
}

export function validateAndNormalizePdpFaqConfig(raw: unknown): {
  valid: boolean;
  config: PdpFaqConfig;
  errors: string[];
} {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<PdpFaqConfig>;
  const draftCheck = validateAndNormalizePdpFaqItems(
    Array.isArray(input.items) ? input.items : DEFAULT_PDP_FAQ_ITEMS,
  );
  const pubCheck = validateAndNormalizePdpFaqItems(
    Array.isArray(input.publishedItems)
      ? input.publishedItems
      : draftCheck.items.length > 0
        ? draftCheck.items
        : DEFAULT_PDP_FAQ_ITEMS,
  );

  const errors = [...draftCheck.errors, ...pubCheck.errors];
  const style = validateAndNormalizePdpFaqStyle(input.style);
  const publishedStyle = validateAndNormalizePdpFaqStyle(input.publishedStyle || style);

  return {
    valid: errors.length === 0,
    errors,
    config: {
      id: 'main',
      enabled: input.enabled !== false,
      status: input.status === 'draft' ? 'draft' : 'published',
      version:
        typeof input.version === 'number' && input.version >= 1
          ? Math.floor(input.version)
          : 1,
      items: draftCheck.items.length > 0 ? draftCheck.items : DEFAULT_PDP_FAQ_ITEMS,
      publishedItems:
        pubCheck.items.length > 0 ? pubCheck.items : DEFAULT_PDP_FAQ_ITEMS,
      style,
      publishedStyle,
      ...(typeof input.updatedBy === 'string' && input.updatedBy.trim()
        ? { updatedBy: input.updatedBy.trim().slice(0, 128) }
        : {}),
    },
  };
}

export function resolveProductFaqItems(
  product: Pick<
    Product,
    'name' | 'sku' | 'categoryName' | 'description' | 'gsm' | 'fit' | 'vendor' | 'productType' | 'customFaq'
  >,
  config: PdpFaqConfig,
  useDraft = false,
): PdpFaqItem[] {
  const useCustom = Boolean(product.customFaq?.enabled && product.customFaq.items.length > 0);
  const sourceItems = useCustom
    ? product.customFaq!.items
    : useDraft
      ? config.items
      : config.publishedItems;

  return [...sourceItems]
    .filter((item) => item.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((item) => ({
      ...item,
      contentHtml: interpolateProductTokens(item.contentHtml, product),
    }));
}

export function reorderFaqItemsList(
  items: PdpFaqItem[],
  fromIndex: number,
  toIndex: number,
): PdpFaqItem[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy.map((item, idx) => ({ ...item, sortOrder: idx }));
}

export function getAnimationDurationMs(speed: PdpFaqAnimationSpeed): number {
  if (speed === 'fast') return 150;
  if (speed === 'slow') return 400;
  return 260;
}
