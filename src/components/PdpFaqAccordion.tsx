import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import {
  ArrowDown,
  ChevronDown,
  Minus,
  Plus,
} from 'lucide-react';
import type {
  PdpFaqConfig,
  PdpFaqIconStyle,
  PdpFaqItem,
  PdpFaqStyleSettings,
  Product,
} from '../types';
import {
  getAnimationDurationMs,
  parseSafeFaqHtml,
  resolveProductFaqItems,
  type SafeFaqNode,
} from '../utils/pdpFaq';

interface PdpFaqAccordionProps {
  product: Pick<
    Product,
    'id' | 'name' | 'sku' | 'categoryName' | 'description' | 'gsm' | 'fit' | 'vendor' | 'productType' | 'customFaq'
  >;
  config: PdpFaqConfig;
  useDraft?: boolean;
  previewViewport?: 'desktop' | 'mobile';
  onNavigateLink?: (href: string) => void;
}

function renderSafeNodes(
  nodes: SafeFaqNode[],
  onNavigateLink?: (href: string) => void,
  keyPrefix = 'n',
) {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === 'text') {
      return <Fragment key={key}>{node.text}</Fragment>;
    }
    if (node.type === 'br') {
      return <br key={key} />;
    }

    const children = renderSafeNodes(node.children, onNavigateLink, key);

    switch (node.tag) {
      case 'p':
        return (
          <p key={key} className="leading-relaxed [&:not(:last-child)]:mb-2.5">
            {children}
          </p>
        );
      case 'strong':
        return (
          <strong key={key} className="font-semibold text-[#111111]">
            {children}
          </strong>
        );
      case 'em':
        return (
          <em key={key} className="italic">
            {children}
          </em>
        );
      case 'u':
        return (
          <u key={key} className="underline underline-offset-2">
            {children}
          </u>
        );
      case 'ul':
        return (
          <ul key={key} className="list-disc pl-4 space-y-1.5 [&:not(:last-child)]:mb-2.5">
            {children}
          </ul>
        );
      case 'ol':
        return (
          <ol key={key} className="list-decimal pl-4 space-y-1.5 [&:not(:last-child)]:mb-2.5">
            {children}
          </ol>
        );
      case 'li':
        return (
          <li key={key} className="leading-relaxed">
            {children}
          </li>
        );
      case 'a': {
        const href = node.href;
        if (!href) return <span key={key}>{children}</span>;
        if (node.external) {
          return (
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 hover:opacity-75 transition-opacity"
            >
              {children}
            </a>
          );
        }
        return (
          <a
            key={key}
            href={href}
            onClick={(e) => {
              if (onNavigateLink && href.startsWith('/')) {
                e.preventDefault();
                onNavigateLink(href);
              }
            }}
            className="underline underline-offset-4 hover:opacity-75 transition-opacity"
          >
            {children}
          </a>
        );
      }
      default:
        return <Fragment key={key}>{children}</Fragment>;
    }
  });
}

function FaqRowIcon({
  iconStyle,
  isOpen,
  durationMs,
}: {
  iconStyle: PdpFaqIconStyle;
  isOpen: boolean;
  durationMs: number;
}) {
  const transitionStyle: CSSProperties = {
    transitionDuration: `${durationMs}ms`,
  };

  if (iconStyle === 'plus-minus') {
    return (
      <span className="inline-flex items-center justify-center w-4 h-4 shrink-0 opacity-80">
        {isOpen ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
      </span>
    );
  }

  if (iconStyle === 'arrow') {
    return (
      <ArrowDown
        style={transitionStyle}
        className={`w-3.5 h-3.5 shrink-0 opacity-75 transition-transform ease-out ${
          isOpen ? 'rotate-180' : 'rotate-0'
        }`}
      />
    );
  }

  if (iconStyle === 'caret') {
    return (
      <span
        aria-hidden="true"
        style={transitionStyle}
        className={`inline-block text-[10px] leading-none shrink-0 opacity-75 transition-transform ease-out ${
          isOpen ? 'rotate-180' : 'rotate-0'
        }`}
      >
        ▼
      </span>
    );
  }

  return (
    <ChevronDown
      style={transitionStyle}
      className={`w-4 h-4 shrink-0 opacity-75 transition-transform ease-out ${
        isOpen ? 'rotate-180' : 'rotate-0'
      }`}
    />
  );
}

function buildInitialOpenIds(items: PdpFaqItem[], style: PdpFaqStyleSettings): Set<string> {
  if (items.length === 0) return new Set();
  if (style.defaultState === 'first_expanded') {
    return new Set([items[0].id]);
  }
  if (style.defaultState === 'all_expanded') {
    return new Set(items.map((item) => item.id));
  }
  return new Set();
}

export function PdpFaqAccordion({
  product,
  config,
  useDraft = false,
  previewViewport,
  onNavigateLink,
}: PdpFaqAccordionProps) {
  const activeStyle = useDraft ? config.style : config.publishedStyle;

  const resolvedItems = useMemo(
    () => resolveProductFaqItems(product, config, useDraft),
    [product, config, useDraft],
  );

  const [openIds, setOpenIds] = useState<Set<string>>(() =>
    buildInitialOpenIds(resolvedItems, activeStyle),
  );

  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setOpenIds(buildInitialOpenIds(resolvedItems, activeStyle));
  }, [product.id, activeStyle.defaultState, resolvedItems.map((i) => i.id).join('|')]);

  if (!config.enabled || resolvedItems.length === 0) {
    return null;
  }

  const durationMs = getAnimationDurationMs(activeStyle.animationSpeed);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const currentlyOpen = prev.has(id);
      if (activeStyle.expandMode === 'single') {
        return currentlyOpen ? new Set() : new Set([id]);
      }
      const next = new Set(prev);
      if (currentlyOpen) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleHeaderKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = resolvedItems.length;
    if (count === 0) return;

    let targetIndex: number | null = null;
    if (e.key === 'ArrowDown') {
      targetIndex = (index + 1) % count;
    } else if (e.key === 'ArrowUp') {
      targetIndex = (index - 1 + count) % count;
    } else if (e.key === 'Home') {
      targetIndex = 0;
    } else if (e.key === 'End') {
      targetIndex = count - 1;
    }

    if (targetIndex !== null) {
      e.preventDefault();
      triggerRefs.current[targetIndex]?.focus();
    }
  };

  const cssVars = {
    '--faq-pt-mobile': `${previewViewport === 'desktop' ? activeStyle.desktopPaddingTop : activeStyle.mobilePaddingTop}px`,
    '--faq-pb-mobile': `${previewViewport === 'desktop' ? activeStyle.desktopPaddingBottom : activeStyle.mobilePaddingBottom}px`,
    '--faq-pt-desktop': `${previewViewport === 'mobile' ? activeStyle.mobilePaddingTop : activeStyle.desktopPaddingTop}px`,
    '--faq-pb-desktop': `${previewViewport === 'mobile' ? activeStyle.mobilePaddingBottom : activeStyle.desktopPaddingBottom}px`,
    '--faq-bg': activeStyle.backgroundColor,
    '--faq-text': activeStyle.textColor,
    '--faq-muted-text': activeStyle.mutedTextColor,
    '--faq-divider-color': activeStyle.dividerColor,
    '--faq-divider-width': `${activeStyle.dividerThickness}px`,
    '--faq-title-size': `${activeStyle.titleFontSize}px`,
    '--faq-content-size': `${activeStyle.contentFontSize}px`,
    '--faq-title-weight': String(activeStyle.titleFontWeight),
    '--faq-duration': `${durationMs}ms`,
  } as CSSProperties;

  return (
    <section
      aria-label="Product details and frequently asked questions"
      className="pdp-faq-root"
      style={cssVars}
      data-testid="pdp-faq-accordion"
    >
      <div className="pdp-faq-list">
        {resolvedItems.map((item, idx) => {
          const isOpen = openIds.has(item.id);
          const triggerId = `pdp-faq-trigger-${item.id}`;
          const panelId = `pdp-faq-panel-${item.id}`;
          const astNodes = parseSafeFaqHtml(item.contentHtml);

          return (
            <div key={item.id} className="pdp-faq-row">
              <h3 className="m-0">
                <button
                  ref={(el) => {
                    triggerRefs.current[idx] = el;
                  }}
                  id={triggerId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleItem(item.id)}
                  onKeyDown={(e) => handleHeaderKeyDown(e, idx)}
                  className={`pdp-faq-trigger w-full py-4 flex items-center gap-3 text-left tracking-[0.06em] uppercase transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-[#111111] ${
                    activeStyle.iconPosition === 'left'
                      ? 'justify-start'
                      : 'justify-between'
                  }`}
                >
                  {activeStyle.iconPosition === 'left' && (
                    <FaqRowIcon
                      iconStyle={activeStyle.iconStyle}
                      isOpen={isOpen}
                      durationMs={durationMs}
                    />
                  )}
                  <span className="leading-snug">{item.title}</span>
                  {activeStyle.iconPosition === 'right' && (
                    <FaqRowIcon
                      iconStyle={activeStyle.iconStyle}
                      isOpen={isOpen}
                      durationMs={durationMs}
                    />
                  )}
                </button>
              </h3>

              <div
                id={panelId}
                role="region"
                aria-labelledby={triggerId}
                data-open={isOpen ? 'true' : 'false'}
                className="pdp-faq-panel"
              >
                <div className="pdp-faq-panel-inner">
                  <div
                    className={`pdp-faq-content pb-5 pt-0.5 leading-relaxed ${
                      activeStyle.iconPosition === 'left' ? 'pl-7' : ''
                    }`}
                  >
                    {renderSafeNodes(astNodes, onNavigateLink, item.id)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
