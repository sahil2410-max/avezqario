import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Italic,
  Link2,
  List,
  ListOrdered,
  Monitor,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Trash2,
  Underline,
} from 'lucide-react';
import type {
  PdpFaqAnimationSpeed,
  PdpFaqConfig,
  PdpFaqDefaultState,
  PdpFaqExpandMode,
  PdpFaqIconStyle,
  PdpFaqItem,
  PdpFaqStyleSettings,
  Product,
} from '../../types';
import {
  DEFAULT_PDP_FAQ_ITEMS,
  DEFAULT_PDP_FAQ_STYLE,
  MAX_FAQ_ITEMS,
  reorderFaqItemsList,
  sanitizeFaqHref,
  sanitizeFaqHtml,
  validateAndNormalizePdpFaqItems,
} from '../../utils/pdpFaq';
import { adminFetch } from '../../lib/firebase';
import { PdpFaqAccordion } from '../PdpFaqAccordion';

const PRODUCT_TOKENS = [
  { label: 'Description', token: '{{product.description}}' },
  { label: 'Fabric GSM', token: '{{product.gsm}}' },
  { label: 'Fit Profile', token: '{{product.fit}}' },
  { label: 'Category', token: '{{product.categoryName}}' },
  { label: 'SKU', token: '{{product.sku}}' },
];

export function RichFaqHtmlEditor({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: string;
  onChange: (nextHtml: string) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [linkComposerOpen, setLinkComposerOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkHref, setLinkHref] = useState('/size-guide');
  const [linkError, setLinkError] = useState('');

  const applyWrap = (openTag: string, closeTag: string, placeholder: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${openTag}${placeholder}${closeTag}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholder;
    const next = `${value.slice(0, start)}${openTag}${selected}${closeTag}${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + openTag.length + selected.length + closeTag.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${snippet}${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleInsertLink = () => {
    const cleanHref = sanitizeFaqHref(linkHref);
    if (!cleanHref) {
      setLinkError('Enter an internal path (/size-guide) or https:// link.');
      return;
    }
    const cleanLabel = linkLabel.trim() || cleanHref;
    const snippet = `<a href="${cleanHref}">${cleanLabel.replace(/[<>]/g, '')}</a>`;
    insertAtCursor(snippet);
    setLinkComposerOpen(false);
    setLinkLabel('');
    setLinkError('');
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E3DDD2] bg-[#FAF9F6] p-1.5">
        <button
          type="button"
          onClick={() => applyWrap('<strong>', '</strong>', 'Bold text')}
          title="Bold"
          className="h-7 px-2 rounded border border-transparent hover:border-[#D4CEC2] hover:bg-white text-[#111111] inline-flex items-center gap-1 text-[11px] font-medium"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyWrap('<em>', '</em>', 'Italic text')}
          title="Italic"
          className="h-7 px-2 rounded border border-transparent hover:border-[#D4CEC2] hover:bg-white text-[#111111] inline-flex items-center gap-1 text-[11px] font-medium"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyWrap('<u>', '</u>', 'Underlined text')}
          title="Underline"
          className="h-7 px-2 rounded border border-transparent hover:border-[#D4CEC2] hover:bg-white text-[#111111] inline-flex items-center gap-1 text-[11px] font-medium"
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
        <span className="h-4 w-px bg-[#DDD7CB] mx-0.5" />
        <button
          type="button"
          onClick={() => insertAtCursor('<ul><li>List item</li><li>Second point</li></ul>')}
          title="Insert bullet list"
          className="h-7 px-2 rounded border border-transparent hover:border-[#D4CEC2] hover:bg-white text-[#111111] inline-flex items-center gap-1 text-[11px]"
        >
          <List className="w-3.5 h-3.5" />
          <span>Bullets</span>
        </button>
        <button
          type="button"
          onClick={() => insertAtCursor('<ol><li>Step one</li><li>Step two</li></ol>')}
          title="Insert numbered list"
          className="h-7 px-2 rounded border border-transparent hover:border-[#D4CEC2] hover:bg-white text-[#111111] inline-flex items-center gap-1 text-[11px]"
        >
          <ListOrdered className="w-3.5 h-3.5" />
          <span>Numbers</span>
        </button>
        <button
          type="button"
          onClick={() => setLinkComposerOpen((o) => !o)}
          title="Insert link"
          className="h-7 px-2 rounded border border-transparent hover:border-[#D4CEC2] hover:bg-white text-[#111111] inline-flex items-center gap-1 text-[11px]"
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>Link</span>
        </button>
      </div>

      {linkComposerOpen && (
        <div className="p-2.5 rounded-lg border border-[#D4CEC2] bg-[#FAF9F6] space-y-2">
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Link label (e.g. Size Guide)"
              className="h-8 px-2.5 rounded border border-[#D4CEC2] bg-white text-xs outline-none focus:border-[#111111]"
            />
            <input
              type="text"
              value={linkHref}
              onChange={(e) => {
                setLinkHref(e.target.value);
                setLinkError('');
              }}
              placeholder="/size-guide or https://..."
              className="h-8 px-2.5 rounded border border-[#D4CEC2] bg-white text-xs outline-none focus:border-[#111111]"
            />
          </div>
          {linkError && <p className="text-[11px] text-[#9E2A2B]">{linkError}</p>}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setLinkComposerOpen(false)}
              className="h-7 px-2.5 rounded border border-[#D4CEC2] bg-white text-[11px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleInsertLink}
              className="h-7 px-3 rounded bg-[#111111] text-[#F4F1EA] text-[11px] font-medium"
            >
              Insert Link
            </button>
          </div>
        </div>
      )}

      <textarea
        ref={textareaRef}
        id={`${idPrefix}-content`}
        rows={5}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="<p>Enter formatted details, bullet points, or links...</p>"
        className="w-full p-2.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-mono leading-relaxed text-[#222222] outline-none focus:border-[#111111]"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#777777]">
        <div className="flex flex-wrap items-center gap-1">
          <span>Insert product field:</span>
          {PRODUCT_TOKENS.map((t) => (
            <button
              key={t.token}
              type="button"
              onClick={() => insertAtCursor(t.token)}
              className="px-1.5 py-0.5 rounded border border-[#DDD7CB] bg-[#FAF9F6] text-[10px] text-[#333333] hover:border-[#111111]"
            >
              {t.label}
            </button>
          ))}
        </div>
        <span>Safe HTML supported (&lt;p&gt;, &lt;strong&gt;, &lt;ul&gt;, &lt;li&gt;, &lt;a&gt;)</span>
      </div>
    </div>
  );
}

interface PdpFaqManagerViewProps {
  config: PdpFaqConfig;
  products: Product[];
  onSavePdpFaq: (
    next: {
      enabled: boolean;
      items: PdpFaqItem[];
      style: PdpFaqStyleSettings;
    },
    mode: 'draft' | 'published',
  ) => Promise<void>;
  onSaveProduct: (product: Product, isNew: boolean) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type ManagerTab = 'items' | 'design' | 'product-overrides';

export function PdpFaqManagerView({
  config,
  products,
  onSavePdpFaq,
  onSaveProduct,
  onToast,
}: PdpFaqManagerViewProps) {
  const [tab, setTab] = useState<ManagerTab>('items');
  const [enabled, setEnabled] = useState<boolean>(config.enabled);
  const [draftItems, setDraftItems] = useState<PdpFaqItem[]>(() =>
    config.items.length > 0 ? config.items : DEFAULT_PDP_FAQ_ITEMS,
  );
  const [draftStyle, setDraftStyle] = useState<PdpFaqStyleSettings>(() => config.style);
  const [expandedEditorId, setExpandedEditorId] = useState<string | null>(
    () => (config.items[0]?.id || DEFAULT_PDP_FAQ_ITEMS[0].id),
  );
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [savingMode, setSavingMode] = useState<'draft' | 'published' | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewProductId, setPreviewProductId] = useState<string>(
    () => products[0]?.id || '',
  );

  // Product-specific FAQ state
  const [overrideProductId, setOverrideProductId] = useState<string>(
    () => products[0]?.id || '',
  );
  const selectedOverrideProduct = useMemo(
    () => products.find((p) => p.id === overrideProductId) || products[0] || null,
    [products, overrideProductId],
  );
  const [overrideEnabled, setOverrideEnabled] = useState<boolean>(() =>
    Boolean(selectedOverrideProduct?.customFaq?.enabled),
  );
  const [overrideItems, setOverrideItems] = useState<PdpFaqItem[]>(() =>
    selectedOverrideProduct?.customFaq?.items?.length
      ? selectedOverrideProduct.customFaq.items
      : DEFAULT_PDP_FAQ_ITEMS.map((item) => ({ ...item })),
  );
  const [overrideExpandedId, setOverrideExpandedId] = useState<string | null>(null);
  const [overrideDragIdx, setOverrideDragIdx] = useState<number | null>(null);
  const [savingOverride, setSavingOverride] = useState(false);

  useEffect(() => {
    setEnabled(config.enabled);
    setDraftItems(config.items.length > 0 ? config.items : DEFAULT_PDP_FAQ_ITEMS);
    setDraftStyle(config.style);
  }, [config]);

  useEffect(() => {
    if (!selectedOverrideProduct) return;
    setOverrideEnabled(Boolean(selectedOverrideProduct.customFaq?.enabled));
    const nextItems = selectedOverrideProduct.customFaq?.items?.length
      ? selectedOverrideProduct.customFaq.items
      : draftItems.map((i) => ({ ...i }));
    setOverrideItems(nextItems);
    setOverrideExpandedId(nextItems[0]?.id || null);
  }, [selectedOverrideProduct?.id]);

  const previewProduct = useMemo(() => {
    const base =
      tab === 'product-overrides'
        ? selectedOverrideProduct
        : products.find((p) => p.id === previewProductId) || products[0];
    if (!base) {
      return {
        id: 'preview-sample',
        name: 'Obsidian Core Oversized Tee',
        sku: 'AVZ-OS-001',
        categoryName: 'Oversized T-Shirts',
        description: '280 GSM heavyweight combed cotton tee engineered with dropped shoulders.',
        gsm: '280 GSM',
        fit: 'Boxy Oversized',
        vendor: 'AVEZQARIO',
        productType: 'Streetwear',
      };
    }
    if (tab === 'product-overrides') {
      return {
        ...base,
        customFaq: {
          enabled: overrideEnabled,
          items: overrideItems,
        },
      };
    }
    return base;
  }, [tab, selectedOverrideProduct, products, previewProductId, overrideEnabled, overrideItems]);

  const previewConfig = useMemo<PdpFaqConfig>(
    () => ({
      ...config,
      enabled,
      items: draftItems,
      publishedItems: draftItems,
      style: draftStyle,
      publishedStyle: draftStyle,
    }),
    [config, enabled, draftItems, draftStyle],
  );

  const hasUnpublishedChanges = useMemo(
    () =>
      enabled !== config.enabled ||
      JSON.stringify(draftItems) !== JSON.stringify(config.publishedItems) ||
      JSON.stringify(draftStyle) !== JSON.stringify(config.publishedStyle),
    [enabled, draftItems, draftStyle, config],
  );

  const handleAddGlobalItem = () => {
    if (draftItems.length >= MAX_FAQ_ITEMS) {
      onToast(`Maximum ${MAX_FAQ_ITEMS} FAQ items supported.`, 'error');
      return;
    }
    const newId = `faq-${Date.now().toString(36)}`;
    const nextItem: PdpFaqItem = {
      id: newId,
      title: 'NEW FAQ SECTION',
      contentHtml: '<p>Add clear product details, care guidance, or policy information here.</p>',
      enabled: true,
      sortOrder: draftItems.length,
    };
    setDraftItems((prev) => [...prev, nextItem]);
    setExpandedEditorId(newId);
    onToast('Added new FAQ item. Edit its title and content below.', 'info');
  };

  const handleUpdateGlobalItem = (id: string, patch: Partial<PdpFaqItem>) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const handleDeleteGlobalItem = (id: string) => {
    if (draftItems.length <= 1) {
      onToast('Keep at least one FAQ item (or disable the section above).', 'error');
      return;
    }
    setDraftItems((prev) =>
      prev.filter((item) => item.id !== id).map((item, idx) => ({ ...item, sortOrder: idx })),
    );
  };

  const handleDropGlobal = (targetIndex: number) => {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    setDraftItems((prev) => reorderFaqItemsList(prev, dragIndex, targetIndex));
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handlePersistGlobal = async (mode: 'draft' | 'published') => {
    const cleanedItems = draftItems.map((item, idx) => ({
      ...item,
      title: item.title.trim(),
      contentHtml: sanitizeFaqHtml(item.contentHtml),
      sortOrder: idx,
    }));
    const localCheck = validateAndNormalizePdpFaqItems(cleanedItems);
    if (!localCheck.valid) {
      onToast(localCheck.errors[0] || 'Check FAQ items before saving.', 'error');
      return;
    }

    setSavingMode(mode);
    try {
      const res = await adminFetch('/api/admin/pdp-faq/validate', {
        method: 'POST',
        body: JSON.stringify({
          items: localCheck.items,
          style: draftStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        onToast(data.error || 'FAQ validation failed.', 'error');
        return;
      }

      await onSavePdpFaq(
        {
          enabled,
          items: data.items,
          style: data.style,
        },
        mode,
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Unable to save PDP FAQ settings.',
        'error',
      );
    } finally {
      setSavingMode(null);
    }
  };

  const handleResetDefaults = () => {
    setEnabled(true);
    setDraftItems(DEFAULT_PDP_FAQ_ITEMS.map((item) => ({ ...item })));
    setDraftStyle({ ...DEFAULT_PDP_FAQ_STYLE });
    setExpandedEditorId(DEFAULT_PDP_FAQ_ITEMS[0].id);
    onToast('Reset FAQ items and styling to AVEZQARIO defaults. Save & Publish to apply live.', 'info');
  };

  const handleAddOverrideItem = () => {
    if (overrideItems.length >= MAX_FAQ_ITEMS) {
      onToast(`Maximum ${MAX_FAQ_ITEMS} FAQ items supported.`, 'error');
      return;
    }
    const newId = `pfaq-${Date.now().toString(36)}`;
    const nextItem: PdpFaqItem = {
      id: newId,
      title: 'PRODUCT NOTE',
      contentHtml: '<p>Product-specific specification or care instruction for {{product.name}}.</p>',
      enabled: true,
      sortOrder: overrideItems.length,
    };
    setOverrideItems((prev) => [...prev, nextItem]);
    setOverrideExpandedId(newId);
    if (!overrideEnabled) setOverrideEnabled(true);
  };

  const handleSaveProductOverride = async () => {
    if (!selectedOverrideProduct) return;
    const cleaned = overrideItems.map((item, idx) => ({
      ...item,
      title: item.title.trim(),
      contentHtml: sanitizeFaqHtml(item.contentHtml),
      sortOrder: idx,
    }));

    if (overrideEnabled) {
      const check = validateAndNormalizePdpFaqItems(cleaned);
      if (!check.valid || check.items.length === 0) {
        onToast(
          check.errors[0] || 'Add at least one valid FAQ item before enabling custom product FAQ.',
          'error',
        );
        return;
      }
    }

    setSavingOverride(true);
    try {
      const res = await adminFetch('/api/admin/pdp-faq/validate', {
        method: 'POST',
        body: JSON.stringify({
          items: cleaned.length > 0 ? cleaned : DEFAULT_PDP_FAQ_ITEMS,
          style: draftStyle,
          customFaq: {
            enabled: overrideEnabled,
            items: cleaned,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        onToast(data.error || 'Product FAQ validation failed.', 'error');
        return;
      }

      const updatedProduct: Product = {
        ...selectedOverrideProduct,
        customFaq: data.customFaq,
      };
      await onSaveProduct(updatedProduct, false);
      onToast(
        overrideEnabled
          ? `Saved custom FAQ for "${selectedOverrideProduct.name}". Other products remain unchanged.`
          : `Restored "${selectedOverrideProduct.name}" to global default FAQs.`,
        'success',
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Unable to save product-specific FAQ.',
        'error',
      );
    } finally {
      setSavingOverride(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E3DDD2]">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#777777]">
            Products · Product FAQ / Accordion Settings
          </p>
          <div className="flex flex-wrap items-center gap-2.5 mt-1">
            <h1 className="font-display text-2xl font-semibold text-[#111111]">
              PDP Accordion FAQ Manager
            </h1>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                hasUnpublishedChanges
                  ? 'bg-[#FEF3C7] text-[#92400E]'
                  : 'bg-[#DCFCE7] text-[#166534]'
              }`}
            >
              {hasUnpublishedChanges ? 'Unpublished edits' : `Published · v${config.version}`}
            </span>
          </div>
          <p className="text-xs text-[#666666] mt-1">
            Configure the accordion displayed directly beneath Add to Bag &amp; Wishlist on every product page, customize appearance, or assign per-product overrides.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white inline-flex items-center gap-2 text-xs font-medium text-[#111111] cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="accent-[#111111]"
            />
            <span>Show FAQ on PDP</span>
          </label>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium text-[#444444] hover:bg-[#F1EFE9] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => handlePersistGlobal('draft')}
            className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-semibold text-[#111111] hover:bg-[#F1EFE9] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingMode === 'draft' ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => handlePersistGlobal('published')}
            className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold hover:bg-[#2a2a2a] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {savingMode === 'published' ? 'Publishing...' : 'Save & Publish'}
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'items' as const, label: `FAQ Items (${draftItems.length})` },
          { id: 'design' as const, label: 'Design, Spacing & Behavior' },
          { id: 'product-overrides' as const, label: 'Product-Specific FAQs' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`h-9 px-4 rounded-lg text-xs font-semibold border transition-colors ${
              tab === t.id
                ? 'bg-[#111111] text-[#F4F1EA] border-[#111111]'
                : 'bg-white text-[#444444] border-[#D4CEC2] hover:border-[#111111]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Main 2-Column Workspace: Editor Left + Live PDP Preview Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT EDITOR COLUMN */}
        <div className="xl:col-span-7 space-y-4">
          {tab === 'items' && (
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#111111]">
                    Global Default Accordion Items
                  </h2>
                  <p className="text-xs text-[#666666]">
                    Drag rows to reorder, toggle visibility, or expand to edit formatted text, bullet points, and links.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddGlobalItem}
                  className="h-8 px-3 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add FAQ Item
                </button>
              </div>

              <div className="space-y-2.5">
                {draftItems.map((item, idx) => {
                  const isEditing = expandedEditorId === item.id;
                  return (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e: DragEvent) => {
                        e.preventDefault();
                        setDragOverIndex(idx);
                      }}
                      onDragLeave={() => setDragOverIndex(null)}
                      onDrop={(e: DragEvent) => {
                        e.preventDefault();
                        handleDropGlobal(idx);
                      }}
                      onDragEnd={() => {
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      className={`rounded-xl border transition-colors ${
                        dragOverIndex === idx
                          ? 'border-[#111111] bg-[#FAF6EE]'
                          : 'border-[#E3DDD2] bg-[#FAF9F6]'
                      }`}
                    >
                      <div className="p-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="cursor-grab text-[#888888] hover:text-[#111111] shrink-0"
                            title="Drag to reorder"
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p
                              className={`text-xs font-semibold tracking-wide truncate ${
                                item.enabled ? 'text-[#111111]' : 'text-[#888888] line-through'
                              }`}
                            >
                              {item.title || 'Untitled FAQ'}
                            </p>
                            <p className="text-[11px] text-[#777777]">
                              Position {idx + 1} · {item.enabled ? 'Visible' : 'Hidden'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setDraftItems((prev) => reorderFaqItemsList(prev, idx, idx - 1))
                            }
                            aria-label={`Move ${item.title} up`}
                            className="p-1.5 rounded border border-[#E3DDD2] bg-white text-[#444444] hover:border-[#111111] disabled:opacity-35"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draftItems.length - 1}
                            onClick={() =>
                              setDraftItems((prev) => reorderFaqItemsList(prev, idx, idx + 1))
                            }
                            aria-label={`Move ${item.title} down`}
                            className="p-1.5 rounded border border-[#E3DDD2] bg-white text-[#444444] hover:border-[#111111] disabled:opacity-35"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateGlobalItem(item.id, { enabled: !item.enabled })
                            }
                            aria-label={item.enabled ? 'Disable item' : 'Enable item'}
                            className="p-1.5 rounded border border-[#E3DDD2] bg-white text-[#444444] hover:border-[#111111]"
                          >
                            {item.enabled ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 text-[#9E2A2B]" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedEditorId((prev) => (prev === item.id ? null : item.id))
                            }
                            className={`h-7 px-2.5 rounded border text-[11px] font-medium inline-flex items-center gap-1 ${
                              isEditing
                                ? 'bg-[#111111] text-[#F4F1EA] border-[#111111]'
                                : 'bg-white text-[#111111] border-[#D4CEC2]'
                            }`}
                          >
                            <Pencil className="w-3 h-3" />
                            {isEditing ? 'Editing' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGlobalItem(item.id)}
                            aria-label={`Delete ${item.title}`}
                            className="p-1.5 rounded border border-[#E2CACA] bg-white text-[#9E2A2B] hover:bg-[#FDF2F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="p-4 pt-3 border-t border-[#E3DDD2] bg-white rounded-b-xl space-y-3">
                          <div className="grid sm:grid-cols-3 gap-3 items-end">
                            <div className="sm:col-span-2">
                              <label
                                htmlFor={`faq-title-${item.id}`}
                                className="block text-[11px] font-medium text-[#555555] mb-1"
                              >
                                Accordion Title *
                              </label>
                              <input
                                id={`faq-title-${item.id}`}
                                value={item.title}
                                maxLength={120}
                                onChange={(e) =>
                                  handleUpdateGlobalItem(item.id, { title: e.target.value })
                                }
                                placeholder="e.g. DESCRIPTION"
                                className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs font-semibold text-[#111111] outline-none focus:border-[#111111]"
                              />
                            </div>
                            <label className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-[#FAF9F6] inline-flex items-center gap-2 text-xs text-[#222222]">
                              <input
                                type="checkbox"
                                checked={item.enabled}
                                onChange={(e) =>
                                  handleUpdateGlobalItem(item.id, { enabled: e.target.checked })
                                }
                                className="accent-[#111111]"
                              />
                              Visible on Storefront
                            </label>
                          </div>

                          <div>
                            <label
                              htmlFor={`global-${item.id}-content`}
                              className="block text-[11px] font-medium text-[#555555] mb-1"
                            >
                              Accordion Content
                            </label>
                            <RichFaqHtmlEditor
                              idPrefix={`global-${item.id}`}
                              value={item.contentHtml}
                              onChange={(html) =>
                                handleUpdateGlobalItem(item.id, { contentHtml: html })
                              }
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'design' && (
            <div className="space-y-4">
              {/* Typography & Color Controls */}
              <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
                <h2 className="text-sm font-semibold text-[#111111]">
                  Typography &amp; Visual Palette
                </h2>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="faq-title-size" className="block text-xs font-medium text-[#555555] mb-1">
                      Title Font Size ({draftStyle.titleFontSize}px)
                    </label>
                    <input
                      id="faq-title-size"
                      type="range"
                      min={11}
                      max={22}
                      value={draftStyle.titleFontSize}
                      onChange={(e) =>
                        setDraftStyle((s) => ({ ...s, titleFontSize: Number(e.target.value) }))
                      }
                      className="w-full accent-[#111111]"
                    />
                  </div>
                  <div>
                    <label htmlFor="faq-content-size" className="block text-xs font-medium text-[#555555] mb-1">
                      Content Font Size ({draftStyle.contentFontSize}px)
                    </label>
                    <input
                      id="faq-content-size"
                      type="range"
                      min={11}
                      max={18}
                      value={draftStyle.contentFontSize}
                      onChange={(e) =>
                        setDraftStyle((s) => ({ ...s, contentFontSize: Number(e.target.value) }))
                      }
                      className="w-full accent-[#111111]"
                    />
                  </div>
                  <div>
                    <label htmlFor="faq-title-weight" className="block text-xs font-medium text-[#555555] mb-1">
                      Title Font Weight
                    </label>
                    <select
                      id="faq-title-weight"
                      value={draftStyle.titleFontWeight}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          titleFontWeight: Number(e.target.value) as 400 | 500 | 600 | 700,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs outline-none focus:border-[#111111]"
                    >
                      <option value={400}>400 · Regular</option>
                      <option value={500}>500 · Medium</option>
                      <option value={600}>600 · Semibold</option>
                      <option value={700}>700 · Bold</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-[#F0ECE4]">
                  <div>
                    <label htmlFor="faq-text-color" className="block text-xs font-medium text-[#555555] mb-1">
                      Title &amp; Text Color
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="faq-text-color"
                        type="color"
                        value={draftStyle.textColor}
                        onChange={(e) =>
                          setDraftStyle((s) => ({ ...s, textColor: e.target.value.toUpperCase() }))
                        }
                        className="w-10 h-9 rounded border border-[#D4CEC2] bg-white p-0.5 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={draftStyle.textColor}
                        onChange={(e) =>
                          setDraftStyle((s) => ({ ...s, textColor: e.target.value }))
                        }
                        className="flex-1 h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="faq-muted-color" className="block text-xs font-medium text-[#555555] mb-1">
                      Answer Content Color
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="faq-muted-color"
                        type="color"
                        value={draftStyle.mutedTextColor}
                        onChange={(e) =>
                          setDraftStyle((s) => ({
                            ...s,
                            mutedTextColor: e.target.value.toUpperCase(),
                          }))
                        }
                        className="w-10 h-9 rounded border border-[#D4CEC2] bg-white p-0.5 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={draftStyle.mutedTextColor}
                        onChange={(e) =>
                          setDraftStyle((s) => ({ ...s, mutedTextColor: e.target.value }))
                        }
                        className="flex-1 h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="faq-bg-color" className="block text-xs font-medium text-[#555555] mb-1">
                      Background Color
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="faq-bg-color"
                        type="color"
                        value={
                          draftStyle.backgroundColor === 'transparent'
                            ? '#F4F1EA'
                            : draftStyle.backgroundColor
                        }
                        onChange={(e) =>
                          setDraftStyle((s) => ({
                            ...s,
                            backgroundColor: e.target.value.toUpperCase(),
                          }))
                        }
                        className="w-10 h-9 rounded border border-[#D4CEC2] bg-white p-0.5 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={draftStyle.backgroundColor}
                        onChange={(e) =>
                          setDraftStyle((s) => ({ ...s, backgroundColor: e.target.value }))
                        }
                        placeholder="transparent or #F4F1EA"
                        className="flex-1 h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraftStyle((s) => ({ ...s, backgroundColor: 'transparent' }))
                        }
                        className="h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-[11px] hover:bg-[#FAF9F6]"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="faq-divider-color" className="block text-xs font-medium text-[#555555] mb-1">
                      Divider Color &amp; Thickness
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="faq-divider-color"
                        type="color"
                        value={draftStyle.dividerColor}
                        onChange={(e) =>
                          setDraftStyle((s) => ({
                            ...s,
                            dividerColor: e.target.value.toUpperCase(),
                          }))
                        }
                        className="w-10 h-9 rounded border border-[#D4CEC2] bg-white p-0.5 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={draftStyle.dividerColor}
                        onChange={(e) =>
                          setDraftStyle((s) => ({ ...s, dividerColor: e.target.value }))
                        }
                        className="flex-1 h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs font-mono"
                      />
                      <select
                        value={draftStyle.dividerThickness}
                        onChange={(e) =>
                          setDraftStyle((s) => ({
                            ...s,
                            dividerThickness: Number(e.target.value),
                          }))
                        }
                        aria-label="Divider thickness"
                        className="h-9 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-xs"
                      >
                        <option value={1}>1px</option>
                        <option value={2}>2px</option>
                        <option value={3}>3px</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Spacing Controls (Desktop & Mobile) */}
              <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
                <h2 className="text-sm font-semibold text-[#111111]">
                  Section Spacing (Desktop &amp; Mobile)
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="faq-d-top" className="block text-[11px] font-medium text-[#555555] mb-1">
                      Desktop Top (px)
                    </label>
                    <input
                      id="faq-d-top"
                      type="number"
                      min={0}
                      max={80}
                      value={draftStyle.desktopPaddingTop}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          desktopPaddingTop: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="faq-d-bottom" className="block text-[11px] font-medium text-[#555555] mb-1">
                      Desktop Bottom (px)
                    </label>
                    <input
                      id="faq-d-bottom"
                      type="number"
                      min={0}
                      max={80}
                      value={draftStyle.desktopPaddingBottom}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          desktopPaddingBottom: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="faq-m-top" className="block text-[11px] font-medium text-[#555555] mb-1">
                      Mobile Top (px)
                    </label>
                    <input
                      id="faq-m-top"
                      type="number"
                      min={0}
                      max={64}
                      value={draftStyle.mobilePaddingTop}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          mobilePaddingTop: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="faq-m-bottom" className="block text-[11px] font-medium text-[#555555] mb-1">
                      Mobile Bottom (px)
                    </label>
                    <input
                      id="faq-m-bottom"
                      type="number"
                      min={0}
                      max={64}
                      value={draftStyle.mobilePaddingBottom}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          mobilePaddingBottom: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Icon, Animation & Accordion State Behavior */}
              <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
                <h2 className="text-sm font-semibold text-[#111111]">
                  Icons, Animation &amp; Accordion Behavior
                </h2>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="faq-icon-style" className="block text-xs font-medium text-[#555555] mb-1">
                      Accordion Icon Style
                    </label>
                    <select
                      id="faq-icon-style"
                      value={draftStyle.iconStyle}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          iconStyle: e.target.value as PdpFaqIconStyle,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs"
                    >
                      <option value="chevron">Minimal Chevron (⌄)</option>
                      <option value="plus-minus">Plus / Minus (+ / −)</option>
                      <option value="arrow">Thin Arrow (↓)</option>
                      <option value="caret">Editorial Caret (▼)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="faq-icon-pos" className="block text-xs font-medium text-[#555555] mb-1">
                      Icon Position
                    </label>
                    <select
                      id="faq-icon-pos"
                      value={draftStyle.iconPosition}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          iconPosition: e.target.value === 'left' ? 'left' : 'right',
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs"
                    >
                      <option value="right">Right-aligned (Default)</option>
                      <option value="left">Left-aligned</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="faq-anim-speed" className="block text-xs font-medium text-[#555555] mb-1">
                      Animation Speed
                    </label>
                    <select
                      id="faq-anim-speed"
                      value={draftStyle.animationSpeed}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          animationSpeed: e.target.value as PdpFaqAnimationSpeed,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs"
                    >
                      <option value="fast">Fast (150ms)</option>
                      <option value="normal">Normal (260ms)</option>
                      <option value="slow">Slow (400ms)</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-[#F0ECE4]">
                  <div>
                    <label htmlFor="faq-default-state" className="block text-xs font-medium text-[#555555] mb-1">
                      Default Accordion State on Load
                    </label>
                    <select
                      id="faq-default-state"
                      value={draftStyle.defaultState}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          defaultState: e.target.value as PdpFaqDefaultState,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs"
                    >
                      <option value="all_collapsed">All collapsed (Recommended)</option>
                      <option value="first_expanded">First item expanded</option>
                      <option value="all_expanded">All items expanded</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="faq-expand-mode" className="block text-xs font-medium text-[#555555] mb-1">
                      Open Items Behavior
                    </label>
                    <select
                      id="faq-expand-mode"
                      value={draftStyle.expandMode}
                      onChange={(e) =>
                        setDraftStyle((s) => ({
                          ...s,
                          expandMode: e.target.value as PdpFaqExpandMode,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs"
                    >
                      <option value="single">Single item open at a time</option>
                      <option value="multiple">Allow multiple items open simultaneously</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'product-overrides' && (
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#111111]">
                    Product-Specific FAQ Overrides
                  </h2>
                  <p className="text-xs text-[#666666]">
                    Assign unique FAQ sections to individual products without modifying global defaults or unrelated products.
                  </p>
                </div>
                {selectedOverrideProduct && (
                  <button
                    type="button"
                    disabled={savingOverride}
                    onClick={handleSaveProductOverride}
                    className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold hover:bg-[#2a2a2a] inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {savingOverride ? 'Saving...' : 'Save Product FAQ'}
                  </button>
                )}
              </div>

              {selectedOverrideProduct ? (
                <>
                  <div className="grid sm:grid-cols-2 gap-3 p-3.5 rounded-xl border border-[#E3DDD2] bg-[#FAF9F6]">
                    <div>
                      <label htmlFor="override-product-select" className="block text-[11px] font-medium text-[#555555] mb-1">
                        Select Product
                      </label>
                      <select
                        id="override-product-select"
                        value={selectedOverrideProduct.id}
                        onChange={(e) => setOverrideProductId(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} {p.customFaq?.enabled ? '(Custom FAQ)' : '(Global Default)'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col justify-end gap-2">
                      <label className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white flex items-center justify-between text-xs font-medium text-[#111111] cursor-pointer">
                        <span>Use custom FAQ for this product</span>
                        <input
                          type="checkbox"
                          checked={overrideEnabled}
                          onChange={(e) => setOverrideEnabled(e.target.checked)}
                          className="accent-[#111111]"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOverrideItems(draftItems.map((i) => ({ ...i })));
                        setOverrideExpandedId(draftItems[0]?.id || null);
                        onToast('Copied global FAQ items into this product override.', 'info');
                      }}
                      className="h-8 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium text-[#333333] hover:bg-[#FAF9F6] inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy from Global Defaults
                    </button>
                    <button
                      type="button"
                      onClick={handleAddOverrideItem}
                      className="h-8 px-3 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Custom Item
                    </button>
                  </div>

                  {!overrideEnabled && (
                    <div className="rounded-lg border border-[#E5DFD4] bg-[#FAF9F6] px-4 py-3 text-xs text-[#666666]">
                      Custom FAQ is disabled for <strong>{selectedOverrideProduct.name}</strong>. This product currently displays the Global Default FAQ configuration. Toggle the checkbox above to activate product-specific items.
                    </div>
                  )}

                  <div className={`space-y-2.5 ${!overrideEnabled ? 'opacity-65' : ''}`}>
                    {overrideItems.map((item, idx) => {
                      const isOpen = overrideExpandedId === item.id;
                      return (
                        <div
                          key={item.id}
                          draggable
                          onDragStart={() => setOverrideDragIdx(idx)}
                          onDragOver={(e: DragEvent) => e.preventDefault()}
                          onDrop={(e: DragEvent) => {
                            e.preventDefault();
                            if (overrideDragIdx !== null && overrideDragIdx !== idx) {
                              setOverrideItems((prev) =>
                                reorderFaqItemsList(prev, overrideDragIdx, idx),
                              );
                            }
                            setOverrideDragIdx(null);
                          }}
                          className="rounded-xl border border-[#E3DDD2] bg-[#FAF9F6]"
                        >
                          <div className="p-3 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <GripVertical className="w-4 h-4 text-[#888888] shrink-0 cursor-grab" />
                              <span className="text-xs font-semibold text-[#111111] truncate">
                                {item.title || 'Untitled'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setOverrideItems((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id ? { ...x, enabled: !x.enabled } : x,
                                    ),
                                  )
                                }
                                aria-label="Toggle visibility"
                                className="p-1.5 rounded border border-[#E3DDD2] bg-white"
                              >
                                {item.enabled ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5 text-[#9E2A2B]" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setOverrideExpandedId((p) => (p === item.id ? null : item.id))
                                }
                                className="h-7 px-2.5 rounded border border-[#D4CEC2] bg-white text-[11px] font-medium"
                              >
                                {isOpen ? 'Done' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setOverrideItems((prev) =>
                                    prev
                                      .filter((x) => x.id !== item.id)
                                      .map((x, i) => ({ ...x, sortOrder: i })),
                                  )
                                }
                                aria-label="Delete item"
                                className="p-1.5 rounded border border-[#E2CACA] bg-white text-[#9E2A2B]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isOpen && (
                            <div className="p-4 pt-3 border-t border-[#E3DDD2] bg-white rounded-b-xl space-y-3">
                              <input
                                value={item.title}
                                maxLength={120}
                                onChange={(e) =>
                                  setOverrideItems((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id ? { ...x, title: e.target.value } : x,
                                    ),
                                  )
                                }
                                className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs font-semibold"
                              />
                              <RichFaqHtmlEditor
                                idPrefix={`override-${item.id}`}
                                value={item.contentHtml}
                                onChange={(html) =>
                                  setOverrideItems((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id ? { ...x, contentHtml: html } : x,
                                    ),
                                  )
                                }
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-xs text-[#666666]">Add products to assign custom product FAQs.</p>
              )}
            </div>
          )}
        </div>

        {/* RIGHT LIVE PREVIEW COLUMN */}
        <div className="xl:col-span-5 xl:sticky xl:top-20">
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#111111]">
                  Live Storefront Preview
                </h2>
                <p className="text-[11px] text-[#777777]">
                  Interactive preview before publishing
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-[#D4CEC2] p-0.5 bg-[#FAF9F6]">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  aria-label="Desktop preview"
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                    previewViewport === 'desktop'
                      ? 'bg-[#111111] text-[#F4F1EA]'
                      : 'text-[#555555]'
                  }`}
                >
                  <Monitor className="w-3 h-3" />
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  aria-label="Mobile preview"
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                    previewViewport === 'mobile'
                      ? 'bg-[#111111] text-[#F4F1EA]'
                      : 'text-[#555555]'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  Mobile
                </button>
              </div>
            </div>

            {tab !== 'product-overrides' && products.length > 0 && (
              <div>
                <label htmlFor="faq-preview-product" className="block text-[11px] font-medium text-[#555555] mb-1">
                  Sample Product Context
                </label>
                <select
                  id="faq-preview-product"
                  value={previewProduct.id}
                  onChange={(e) => setPreviewProductId(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg border border-[#D4CEC2] bg-[#FAF9F6] text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div
              className={`mx-auto rounded-xl border border-[#E5DFD4] bg-[#F4F1EA] p-5 transition-all ${
                previewViewport === 'mobile' ? 'max-w-[360px]' : 'w-full'
              }`}
            >
              <div className="space-y-2 pb-3">
                <p className="text-[11px] text-[#777777]">{previewProduct.categoryName}</p>
                <p className="font-display text-base font-semibold text-[#111111]">
                  {previewProduct.name}
                </p>
                <div className="flex gap-2">
                  <div className="flex-1 h-9 bg-[#111111] text-[#F4F1EA] text-[10px] font-semibold tracking-[0.14em] flex items-center justify-center">
                    ADD TO BAG
                  </div>
                  <div className="w-9 h-9 border border-[#CCC4B6] flex items-center justify-center text-xs">
                    ♡
                  </div>
                </div>
              </div>

              {!enabled ? (
                <div className="py-6 text-center text-xs text-[#777777] border-t border-[#DDD7CB]">
                  PDP FAQ Section is currently disabled.
                </div>
              ) : (
                <PdpFaqAccordion
                  product={previewProduct}
                  config={previewConfig}
                  useDraft={true}
                  previewViewport={previewViewport}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
