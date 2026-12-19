import { useMemo, useState, type DragEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Category,
  NavigationConfig,
  NavigationItem,
  NavigationLinkType,
  NavigationTarget,
  Product,
} from '../../types';
import {
  DEFAULT_NAVIGATION_ITEMS,
  INTERNAL_PAGE_OPTIONS,
  MAX_NAV_DEPTH,
  addNavItemToTree,
  deleteNavItemFromTree,
  findNavItemById,
  flattenParentCandidates,
  getNavItemDepth,
  getVisibleNavigationItems,
  moveNavItem,
  normalizeId,
  reorderNavSiblings,
  sanitizeNavigationUrl,
  updateNavItemInTree,
  validateAndNormalizeNavigationTree,
} from '../../utils/navigation';
import { BLOG_ARTICLES } from '../../data/editorialContent';
import { adminFetch } from '../../lib/firebase';

interface NavigationManagerViewProps {
  config: NavigationConfig;
  categories: Category[];
  products: Product[];
  onSaveNavigation: (
    nextItems: NavigationItem[],
    mode: 'draft' | 'published',
  ) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface EditorFormState {
  mode: 'create' | 'edit';
  editId: string | null;
  parentId: string | null;
  title: string;
  linkType: NavigationLinkType;
  url: string;
  target: NavigationTarget;
  enabled: boolean;
}

export function NavigationManagerView({
  config,
  categories,
  products,
  onSaveNavigation,
  onToast,
}: NavigationManagerViewProps) {
  const [draftItems, setDraftItems] = useState<NavigationItem[]>(() =>
    config.items.length > 0 ? config.items : DEFAULT_NAVIGATION_ITEMS,
  );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(['nav-pages']));
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [savingMode, setSavingMode] = useState<'draft' | 'published' | null>(null);
  const [validationError, setValidationError] = useState('');
  const [editor, setEditor] = useState<EditorFormState | null>(null);

  const hasUnpublishedEdits = useMemo(
    () => JSON.stringify(draftItems) !== JSON.stringify(config.publishedItems),
    [draftItems, config.publishedItems],
  );

  const livePreviewItems = useMemo(() => getVisibleNavigationItems(draftItems), [draftItems]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openCreateModal = (parentId: string | null = null) => {
    setEditor({
      mode: 'create',
      editId: null,
      parentId,
      title: '',
      linkType: 'page',
      url: '/shop',
      target: '_self',
      enabled: true,
    });
  };

  const openEditModal = (item: NavigationItem, parentId: string | null) => {
    setEditor({
      mode: 'edit',
      editId: item.id,
      parentId,
      title: item.title,
      linkType: item.linkType,
      url: item.url,
      target: item.target,
      enabled: item.enabled,
    });
  };

  const handlePickerSelect = (type: NavigationLinkType, selectedValue: string) => {
    if (!editor) return;
    if (type === 'page') {
      const opt = INTERNAL_PAGE_OPTIONS.find((p) => p.url === selectedValue);
      setEditor({
        ...editor,
        linkType: 'page',
        url: selectedValue,
        title: editor.title.trim() ? editor.title : opt?.label || '',
      });
    } else if (type === 'collection') {
      const cat = categories.find((c) => `/collections/${c.slug}` === selectedValue);
      setEditor({
        ...editor,
        linkType: 'collection',
        url: selectedValue,
        title: editor.title.trim() ? editor.title : cat?.name || 'Collection',
      });
    } else if (type === 'product') {
      const prod = products.find((p) => `/product/${p.slug}` === selectedValue);
      setEditor({
        ...editor,
        linkType: 'product',
        url: selectedValue,
        title: editor.title.trim() ? editor.title : prod?.name || 'Product',
      });
    } else if (type === 'blog') {
      const art = BLOG_ARTICLES.find((b) => `/blogs/${b.slug}` === selectedValue);
      setEditor({
        ...editor,
        linkType: 'blog',
        url: selectedValue,
        title: editor.title.trim() ? editor.title : art?.title.slice(0, 40) || 'Blogs',
      });
    }
  };

  const handleEditorSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!editor) return;

    const cleanTitle = editor.title.trim();
    if (!cleanTitle || cleanTitle.length > 60) {
      onToast('Menu title must be between 1 and 60 characters.', 'error');
      return;
    }

    const urlCheck = sanitizeNavigationUrl(editor.url);
    if (!urlCheck.valid) {
      onToast(urlCheck.error || 'Enter a valid destination URL.', 'error');
      return;
    }

    if (editor.mode === 'create') {
      if (editor.parentId) {
        const parentDepth = getNavItemDepth(draftItems, editor.parentId);
        if (parentDepth >= MAX_NAV_DEPTH) {
          onToast(`Maximum submenu depth (${MAX_NAV_DEPTH} levels) reached.`, 'error');
          return;
        }
      }

      const idBase = normalizeId(
        `nav-${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        'nav',
      );
      const uniqueId = findNavItemById(draftItems, idBase)
        ? `${idBase}-${Date.now().toString(36).slice(-4)}`
        : idBase;

      const created: NavigationItem = {
        id: uniqueId,
        title: cleanTitle,
        url: urlCheck.normalized,
        linkType: editor.linkType,
        target: editor.target,
        enabled: editor.enabled,
        sortOrder: 0,
        children: [],
      };

      const next = addNavItemToTree(draftItems, editor.parentId, created);
      setDraftItems(next);
      if (editor.parentId) {
        setExpandedIds((prev) => new Set(prev).add(editor.parentId!));
      }
      setEditor(null);
      onToast(`Added "${cleanTitle}" to navigation draft.`, 'info');
      return;
    }

    if (editor.mode === 'edit' && editor.editId) {
      let next = updateNavItemInTree(draftItems, editor.editId, (existing) => ({
        ...existing,
        title: cleanTitle,
        url: urlCheck.normalized,
        linkType: editor.linkType,
        target: editor.target,
        enabled: editor.enabled,
      }));

      // Move parent if changed
      const currentParentId = findParentId(draftItems, editor.editId);
      if (currentParentId !== editor.parentId) {
        const moved = moveNavItem(next, editor.editId, editor.parentId);
        if (!moved.ok) {
          onToast(moved.error || 'Could not move menu item.', 'error');
          return;
        }
        next = moved.items;
        if (editor.parentId) {
          setExpandedIds((prev) => new Set(prev).add(editor.parentId!));
        }
      }

      setDraftItems(next);
      setEditor(null);
      onToast(`Updated "${cleanTitle}". Click Save & Publish to go live.`, 'info');
    }
  };

  const handlePersist = async (mode: 'draft' | 'published') => {
    setValidationError('');
    const localCheck = validateAndNormalizeNavigationTree(draftItems);
    if (!localCheck.valid) {
      const msg = localCheck.errors[0] || 'Please fix navigation validation issues.';
      setValidationError(msg);
      onToast(msg, 'error');
      return;
    }

    setSavingMode(mode);
    try {
      const res = await adminFetch('/api/admin/navigation/validate', {
        method: 'POST',
        body: JSON.stringify({ items: localCheck.items }),
      });
      const payload = (await res.json()) as {
        valid?: boolean;
        items?: NavigationItem[];
        error?: string;
        errors?: string[];
      };

      if (!res.ok || !payload.valid || !payload.items) {
        const errMsg = payload.error || payload.errors?.[0] || 'Backend navigation validation failed.';
        setValidationError(errMsg);
        onToast(errMsg, 'error');
        return;
      }

      setDraftItems(payload.items);
      await onSaveNavigation(payload.items, mode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to validate navigation.';
      setValidationError(msg);
      onToast(msg, 'error');
    } finally {
      setSavingMode(null);
    }
  };

  const handleResetDefaults = () => {
    setDraftItems(DEFAULT_NAVIGATION_ITEMS);
    setExpandedIds(new Set(['nav-pages']));
    onToast('Reset draft to default AVEZQARIO navigation. Click Publish Changes to apply live.', 'info');
  };

  const handleDropOnItem = (targetId: string, asChild: boolean) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    if (asChild) {
      const res = moveNavItem(draftItems, draggedId, targetId);
      if (!res.ok) {
        onToast(res.error || 'Could not nest menu item.', 'error');
      } else {
        setDraftItems(res.items);
        setExpandedIds((prev) => new Set(prev).add(targetId));
      }
    } else {
      const targetParentId = findParentId(draftItems, targetId);
      const siblings = targetParentId
        ? findNavItemById(draftItems, targetParentId)?.children || []
        : draftItems;
      const targetIndex = Math.max(
        0,
        siblings.findIndex((s) => s.id === targetId),
      );
      const res = moveNavItem(draftItems, draggedId, targetParentId, targetIndex);
      if (!res.ok) {
        onToast(res.error || 'Could not reorder menu item.', 'error');
      } else {
        setDraftItems(res.items);
      }
    }
    setDraggedId(null);
    setDragOverId(null);
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE6DE] pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-[#111111]">Navigation Management</h2>
            <span className="text-[11px] text-[#666666] tabular-nums">
              · v{config.version} · {hasUnpublishedEdits ? 'Unsaved draft edits' : 'Live & synced'}
            </span>
          </div>
          <p className="text-xs text-[#666666] mt-0.5">
            Drag items to reorder or nest submenus (up to {MAX_NAV_DEPTH} levels). Changes update the storefront immediately on publish.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateModal(null)}
            className="h-9 px-3.5 rounded-lg border border-[#111111] text-[#111111] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#EFECE4] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Menu
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="h-9 px-3 rounded-lg border border-[#D4CEC2] text-[#555555] text-xs font-medium inline-flex items-center gap-1.5 hover:text-[#111111]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => handlePersist('draft')}
            className="h-9 px-3.5 rounded-lg border border-[#CCC4B6] bg-white text-[#111111] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#FAF9F6] disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {savingMode === 'draft' ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => handlePersist('published')}
            className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#2a2a2a] disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            {savingMode === 'published' ? 'Publishing...' : 'Save & Publish'}
          </button>
        </div>
      </div>

      {validationError && (
        <div role="alert" className="rounded-lg border border-[#F5C2C7] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#9E2A2B]">
          {validationError}
        </div>
      )}

      {/* Live Desktop Header Preview */}
      <div className="bg-[#FAF9F6] border border-[#E3DDD2] rounded-xl p-4">
        <p className="text-[11px] font-medium text-[#777777] mb-3">Live Storefront Preview</p>
        <div className="bg-[#F4F1EA] border border-[#DDD7CB] px-5 h-12 flex items-center justify-between gap-4 overflow-x-auto">
          <span className="font-display text-sm font-bold tracking-[0.2em] text-[#111111] shrink-0">
            AVEZQARIO
          </span>
          <div className="flex items-center gap-6 text-xs font-medium text-[#444444]">
            {livePreviewItems.map((item) => (
              <span key={item.id} className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <span>{item.title}</span>
                {item.children.length > 0 && <ChevronDown className="w-3 h-3 text-[#777777]" />}
              </span>
            ))}
          </div>
          <span className="text-[11px] text-[#777777] shrink-0">Bag (0)</span>
        </div>
      </div>

      {/* Interactive Menu Tree */}
      <div className="space-y-2">
        {draftItems.length === 0 ? (
          <div className="border border-dashed border-[#CCC4B6] rounded-xl py-12 text-center space-y-3">
            <p className="text-sm font-medium text-[#111111]">No menu items yet</p>
            <button
              type="button"
              onClick={() => openCreateModal(null)}
              className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Menu
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {draftItems.map((item, idx) => (
              <NavTreeRow
                key={item.id}
                item={item}
                parentId={null}
                depth={1}
                index={idx}
                siblingCount={draftItems.length}
                expandedIds={expandedIds}
                draggedId={draggedId}
                dragOverId={dragOverId}
                onToggleExpand={toggleExpand}
                onAddSubmenu={(pid) => openCreateModal(pid)}
                onEdit={(it, pid) => openEditModal(it, pid)}
                onDelete={(id, title) => {
                  setDraftItems((prev) => deleteNavItemFromTree(prev, id));
                  onToast(`Removed "${title}" from draft.`, 'info');
                }}
                onToggleEnabled={(id) =>
                  setDraftItems((prev) =>
                    updateNavItemInTree(prev, id, (it) => ({ ...it, enabled: !it.enabled })),
                  )
                }
                onReorder={(id, dir) =>
                  setDraftItems((prev) => reorderNavSiblings(prev, id, dir))
                }
                onDragStart={setDraggedId}
                onDragOver={setDragOverId}
                onDropOnItem={handleDropOnItem}
              />
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Item Drawer Modal */}
      {editor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editor.mode === 'create' ? 'Add menu item' : `Edit ${editor.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setEditor(null)}
        >
          <form
            onSubmit={handleEditorSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border border-[#DDD7CB] rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#EAE6DE] flex items-center justify-between bg-[#FAF9F6]">
              <h3 className="text-sm font-semibold text-[#111111]">
                {editor.mode === 'create'
                  ? editor.parentId
                    ? 'Add Submenu Item'
                    : 'Add Main Menu Item'
                  : `Edit Menu Item`}
              </h3>
              <button
                type="button"
                onClick={() => setEditor(null)}
                aria-label="Close menu item editor"
                className="p-1 text-[#666666] hover:text-[#111111]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <label htmlFor="nav-title" className="block font-medium text-[#222222] mb-1">
                  Menu Title *
                </label>
                <input
                  id="nav-title"
                  required
                  maxLength={60}
                  value={editor.title}
                  onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                  placeholder="e.g. Hoodies, About, New Drop"
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm focus:border-[#111111] outline-none"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="nav-link-type" className="block font-medium text-[#222222] mb-1">
                    Destination Type
                  </label>
                  <select
                    id="nav-link-type"
                    value={editor.linkType}
                    onChange={(e) => {
                      const nextType = e.target.value as NavigationLinkType;
                      let defaultUrl = editor.url;
                      if (nextType === 'page') defaultUrl = '/';
                      if (nextType === 'collection') {
                        defaultUrl = categories[0] ? `/collections/${categories[0].slug}` : '/collections';
                      }
                      if (nextType === 'product') {
                        defaultUrl = products[0] ? `/product/${products[0].slug}` : '/shop';
                      }
                      if (nextType === 'blog') defaultUrl = '/blogs';
                      if (nextType === 'external' && !defaultUrl.startsWith('http')) {
                        defaultUrl = 'https://';
                      }
                      setEditor({ ...editor, linkType: nextType, url: defaultUrl });
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm"
                  >
                    <option value="page">Internal Store Page</option>
                    <option value="collection">Collection</option>
                    <option value="product">Product</option>
                    <option value="blog">Blog / Article</option>
                    <option value="external">External URL (https://)</option>
                    <option value="custom">Custom Path (/...)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="nav-target" className="block font-medium text-[#222222] mb-1">
                    Open Behavior
                  </label>
                  <select
                    id="nav-target"
                    value={editor.target}
                    onChange={(e) =>
                      setEditor({ ...editor, target: e.target.value as NavigationTarget })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm"
                  >
                    <option value="_self">Same Tab</option>
                    <option value="_blank">New Tab</option>
                  </select>
                </div>
              </div>

              {/* Contextual Destination Selector */}
              {editor.linkType === 'page' && (
                <div>
                  <label htmlFor="nav-page-pick" className="block font-medium text-[#222222] mb-1">
                    Select Store Page
                  </label>
                  <select
                    id="nav-page-pick"
                    value={INTERNAL_PAGE_OPTIONS.some((o) => o.url === editor.url) ? editor.url : ''}
                    onChange={(e) => handlePickerSelect('page', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm"
                  >
                    <option value="" disabled>
                      Choose a storefront page...
                    </option>
                    {INTERNAL_PAGE_OPTIONS.map((opt) => (
                      <option key={opt.url} value={opt.url}>
                        {opt.label} ({opt.url})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editor.linkType === 'collection' && (
                <div>
                  <label htmlFor="nav-col-pick" className="block font-medium text-[#222222] mb-1">
                    Select Collection
                  </label>
                  <select
                    id="nav-col-pick"
                    value={editor.url}
                    onChange={(e) => handlePickerSelect('collection', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm"
                  >
                    <option value="/collections">All Collections (/collections)</option>
                    {categories.map((c) => (
                      <option key={c.id} value={`/collections/${c.slug}`}>
                        {c.name} (/collections/{c.slug})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editor.linkType === 'product' && (
                <div>
                  <label htmlFor="nav-prod-pick" className="block font-medium text-[#222222] mb-1">
                    Select Product
                  </label>
                  <select
                    id="nav-prod-pick"
                    value={editor.url}
                    onChange={(e) => handlePickerSelect('product', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm"
                  >
                    <option value="/shop">All Products (/shop)</option>
                    {products.map((p) => (
                      <option key={p.id} value={`/product/${p.slug}`}>
                        {p.name} (/product/{p.slug})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editor.linkType === 'blog' && (
                <div>
                  <label htmlFor="nav-blog-pick" className="block font-medium text-[#222222] mb-1">
                    Select Blog Destination
                  </label>
                  <select
                    id="nav-blog-pick"
                    value={editor.url}
                    onChange={(e) => handlePickerSelect('blog', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm"
                  >
                    <option value="/blogs">All Blogs / Journal (/blogs)</option>
                    {BLOG_ARTICLES.map((art) => (
                      <option key={art.id} value={`/blogs/${art.slug}`}>
                        {art.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="nav-url" className="block font-medium text-[#222222] mb-1">
                  Destination URL *
                </label>
                <input
                  id="nav-url"
                  required
                  value={editor.url}
                  onChange={(e) => setEditor({ ...editor, url: e.target.value })}
                  placeholder="/collections/hoodies or https://..."
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] font-mono text-xs focus:border-[#111111] outline-none"
                />
              </div>

              <div>
                <label htmlFor="nav-parent" className="block font-medium text-[#222222] mb-1">
                  Menu Location / Parent
                </label>
                <select
                  id="nav-parent"
                  value={editor.parentId || ''}
                  onChange={(e) =>
                    setEditor({ ...editor, parentId: e.target.value ? e.target.value : null })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm"
                >
                  <option value="">Main Bar (Top-Level Menu)</option>
                  {flattenParentCandidates(draftItems, editor.editId || undefined).map((cand) => (
                    <option key={cand.id} value={cand.id}>
                      Submenu of: {cand.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editor.enabled}
                  onChange={(e) => setEditor({ ...editor, enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#111111]"
                />
                <span className="font-medium text-[#111111]">
                  Visible in live navigation bar
                </span>
              </label>
            </div>

            <div className="px-6 py-4 border-t border-[#EAE6DE] bg-[#FAF9F6] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="h-9 px-4 rounded-lg border border-[#D4CEC2] text-xs font-medium text-[#333333]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold"
              >
                {editor.mode === 'create' ? 'Add Item' : 'Apply Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function _findParent(
  items: NavigationItem[],
  targetId: string,
  parentId: string | null,
): string | null | undefined {
  for (const item of items) {
    if (item.id === targetId) return parentId;
    if (item.children && item.children.length > 0) {
      const nested = _findParent(item.children, targetId, item.id);
      if (nested !== undefined) return nested;
    }
  }
  return undefined;
}

function findParentId(items: NavigationItem[], targetId: string): string | null {
  return _findParent(items, targetId, null) ?? null;
}

interface NavTreeRowProps {
  item: NavigationItem;
  parentId: string | null;
  depth: number;
  index: number;
  siblingCount: number;
  expandedIds: Set<string>;
  draggedId: string | null;
  dragOverId: string | null;
  onToggleExpand: (id: string) => void;
  onAddSubmenu: (parentId: string) => void;
  onEdit: (item: NavigationItem, parentId: string | null) => void;
  onDelete: (id: string, title: string) => void;
  onToggleEnabled: (id: string) => void;
  onReorder: (id: string, direction: 'up' | 'down') => void;
  onDragStart: (id: string) => void;
  onDragOver: (id: string | null) => void;
  onDropOnItem: (targetId: string, asChild: boolean) => void;
}

function NavTreeRow({
  item,
  parentId,
  depth,
  index,
  siblingCount,
  expandedIds,
  draggedId,
  dragOverId,
  onToggleExpand,
  onAddSubmenu,
  onEdit,
  onDelete,
  onToggleEnabled,
  onReorder,
  onDragStart,
  onDragOver,
  onDropOnItem,
}: NavTreeRowProps) {
  const hasChildren = item.children && item.children.length > 0;
  const isExpanded = expandedIds.has(item.id);
  const canNestDeeper = depth < MAX_NAV_DEPTH;

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (dragOverId !== item.id) onDragOver(item.id);
  };

  return (
    <div className="space-y-1.5">
      <div
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          onDragStart(item.id);
        }}
        onDragEnd={() => {
          onDragOver(null);
        }}
        onDragOver={handleDragOver}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDropOnItem(item.id, e.shiftKey);
        }}
        className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-colors ${
          dragOverId === item.id && draggedId !== item.id
            ? 'border-[#111111] bg-[#EFECE4]'
            : item.enabled
              ? 'border-[#E3DDD2] bg-white'
              : 'border-[#EAE6DE] bg-[#FAF9F6] opacity-70'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="cursor-grab text-[#8A857C] hover:text-[#111111] shrink-0"
            title="Drag to reorder (Shift+Drop nests inside menu)"
          >
            <GripVertical className="w-4 h-4" />
          </span>

          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleExpand(item.id)}
              aria-label={isExpanded ? `Collapse ${item.title}` : `Expand ${item.title}`}
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#EFECE4] text-[#444444] shrink-0"
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <span className="w-6 shrink-0" />
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#111111] truncate">{item.title}</span>
              {item.target === '_blank' && (
                <ExternalLink className="w-3 h-3 text-[#777777] shrink-0" />
              )}
              {hasChildren && (
                <span className="text-[11px] text-[#777777] tabular-nums">
                  · {item.children.length} submenu{item.children.length === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono text-[#777777] truncate">
              {item.url} · {item.linkType}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onReorder(item.id, 'up')}
            aria-label={`Move ${item.title} up`}
            className="w-7 h-7 flex items-center justify-center rounded hover:bg-[#EFECE4] text-[#444444] disabled:opacity-30"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={index === siblingCount - 1}
            onClick={() => onReorder(item.id, 'down')}
            aria-label={`Move ${item.title} down`}
            className="w-7 h-7 flex items-center justify-center rounded hover:bg-[#EFECE4] text-[#444444] disabled:opacity-30"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToggleEnabled(item.id)}
            aria-label={item.enabled ? `Hide ${item.title}` : `Show ${item.title}`}
            className="w-7 h-7 flex items-center justify-center rounded hover:bg-[#EFECE4] text-[#444444]"
            title={item.enabled ? 'Enabled — click to hide' : 'Hidden — click to show'}
          >
            {item.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-[#9E2A2B]" />}
          </button>
          {canNestDeeper && (
            <button
              type="button"
              onClick={() => onAddSubmenu(item.id)}
              aria-label={`Add submenu under ${item.title}`}
              className="h-7 px-2 rounded border border-[#E3DDD2] text-[11px] font-medium text-[#333333] hover:border-[#111111] inline-flex items-center gap-1"
            >
              <Layers className="w-3 h-3" />
              Submenu
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(item, parentId)}
            aria-label={`Edit ${item.title}`}
            className="w-7 h-7 flex items-center justify-center rounded hover:bg-[#EFECE4] text-[#333333]"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(item.id, item.title)}
            aria-label={`Delete ${item.title}`}
            className="w-7 h-7 flex items-center justify-center rounded hover:bg-[#FEE2E2] text-[#9E2A2B]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <div className="pl-6 ml-3 border-l border-[#DDD7CB] space-y-1.5">
          {item.children.map((child, cIdx) => (
            <NavTreeRow
              key={child.id}
              item={child}
              parentId={item.id}
              depth={depth + 1}
              index={cIdx}
              siblingCount={item.children.length}
              expandedIds={expandedIds}
              draggedId={draggedId}
              dragOverId={dragOverId}
              onToggleExpand={onToggleExpand}
              onAddSubmenu={onAddSubmenu}
              onEdit={onEdit}
              onDelete={onDelete}
              onToggleEnabled={onToggleEnabled}
              onReorder={onReorder}
              onDragStart={onDragStart}
              onDragOver={onDragOver}
              onDropOnItem={onDropOnItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}
