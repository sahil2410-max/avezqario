import { useState, type FormEvent } from 'react';
import { ChevronLeft, Globe, Trash2, Upload } from 'lucide-react';
import type { Category, Product } from '../../types';
import { formatINR, slugify } from '../../utils/commerce';
import { SafeImage } from '../SafeImage';

interface CollectionEditorProps {
  category: Category | null;
  products: Product[];
  onSave: (category: Category) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onSelectProduct: (product: Product) => void;
  onCancel: () => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function CollectionEditor({
  category,
  products,
  onSave,
  onDelete,
  onSelectProduct,
  onCancel,
  onToast,
}: CollectionEditorProps) {
  const isNew = !category;
  const [name, setName] = useState(category?.name || '');
  const [description, setDescription] = useState(category?.description || '');
  const [image, setImage] = useState(category?.image || '');
  const [conditionText, setConditionText] = useState(
    category?.conditionText || (category ? `Category is equal to ${category.name}` : 'Manual selection'),
  );
  const [sortOrder, setSortOrder] = useState(String(category?.sortOrder ?? 1));
  const [seoOpen, setSeoOpen] = useState(false);
  const [seoTitle, setSeoTitle] = useState(category?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(category?.seoDescription || '');
  const [saving, setSaving] = useState(false);

  const slug = slugify(name || 'new-collection');
  const collectionItems = category
    ? products.filter((p) => p.categoryId === category.id)
    : [];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      onToast('Collection title must be at least 2 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: category?.id || `cat-${slug}`,
        name: name.trim(),
        slug,
        description: description.trim() || `${name.trim()} collection.`,
        sortOrder: Math.max(0, Math.floor(Number(sortOrder) || 0)),
        ...(image.trim() ? { image: image.trim() } : {}),
        ...(conditionText.trim() ? { conditionText: conditionText.trim() } : {}),
        ...(seoTitle.trim() ? { seoTitle: seoTitle.trim() } : {}),
        ...(seoDescription.trim() ? { seoDescription: seoDescription.trim() } : {}),
      });
      onCancel();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E3DDD2]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="w-8 h-8 rounded-lg border border-[#D4CEC2] bg-white flex items-center justify-center text-[#111111] hover:bg-[#F1EFE9] shrink-0"
            aria-label="Back to collections"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-[11px] text-[#777777]">Collections / {isNew ? 'Create' : name}</p>
            <h1 className="text-lg md:text-xl font-semibold text-[#111111] truncate">
              {isNew ? 'Create Collection' : name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {!isNew && onDelete && category && (
            <button
              type="button"
              onClick={async () => {
                await onDelete(category.id);
                onCancel();
              }}
              className="h-9 px-3.5 rounded-lg border border-[#E2CACA] bg-white text-xs font-medium text-[#9E2A2B] hover:bg-[#FDF2F2] inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium text-[#222222] hover:bg-[#F1EFE9]"
          >
            Discard
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-5 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold hover:bg-[#2a2a2a] transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save collection'}
          </button>
        </div>
      </div>

      {/* Shopify 2-Column Split Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* LEFT COLUMN */}
        <div className="xl:col-span-2 space-y-5">
          {/* Header & Description Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 items-start">
              <div className="w-24 h-28 rounded-lg overflow-hidden border border-[#E3DDD2] bg-[#F4F1EA] shrink-0">
                <SafeImage
                  src={image || collectionItems[0]?.images[0] || ''}
                  alt={name || 'Collection cover'}
                  fallbackTitle="AVZ"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="flex-1 w-full space-y-3">
                <div>
                  <label htmlFor="ce-title" className="block text-xs font-medium text-[#333333] mb-1">
                    Collection title *
                  </label>
                  <input
                    id="ce-title"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Oversized T-Shirts"
                    className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm font-medium text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
                <p className="text-[11px] text-[#777777]">
                  1 online store channel · {collectionItems.length} product
                  {collectionItems.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="ce-desc" className="block text-xs font-medium text-[#333333] mb-1.5">
                Editorial description
              </label>
              <textarea
                id="ce-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe this collection's fabric, silhouette, and styling..."
                className="w-full p-3 rounded-lg border border-[#D4CEC2] text-sm text-[#222222] leading-relaxed outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          {/* 4-Column Visual Collection Items Grid (like screenshot 8) */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111111]">
                Collection items ({collectionItems.length})
              </h2>
              <span className="text-xs text-[#777777]">Click any product to edit</span>
            </div>

            {collectionItems.length === 0 ? (
              <p className="text-xs text-[#666666] py-8 text-center border border-dashed border-[#DDD7CB] rounded-lg">
                No products assigned to this collection yet. Assign products from the Product Editor.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {collectionItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectProduct(item)}
                    className="group text-left rounded-lg border border-[#EAE6DE] bg-[#FAF9F6] overflow-hidden hover:border-[#111111] transition-colors"
                  >
                    <div className="aspect-[3/4] overflow-hidden bg-[#EAE5DB]">
                      <SafeImage
                        src={item.images[0] || ''}
                        alt={item.name}
                        fallbackTitle="AVZ"
                        className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-medium text-[#111111] truncate">{item.name}</p>
                      <p className="text-[11px] text-[#666666] tabular-nums mt-0.5">
                        {formatINR(item.salePrice || item.regularPrice)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Search Engine Listing (SEO) */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#666666]" />
                <h2 className="text-sm font-semibold text-[#111111]">Search engine listing</h2>
              </div>
              <button
                type="button"
                onClick={() => setSeoOpen((o) => !o)}
                className="text-xs font-medium text-[#111111] underline underline-offset-4"
              >
                {seoOpen ? 'Done' : 'Edit'}
              </button>
            </div>

            <div className="rounded-lg border border-[#ECE8E0] bg-[#FAF9F6] p-4 space-y-1">
              <p className="text-[11px] text-[#555555] truncate">
                https://avezqario.in/collections/{slug}
              </p>
              <p className="text-sm font-medium text-[#1A0DAB] truncate">
                {seoTitle || name || 'Collection title'}
              </p>
              <p className="text-xs text-[#4D5156] line-clamp-2">
                {seoDescription ||
                  description ||
                  'Add a description to preview how this collection appears in search results.'}
              </p>
            </div>

            {seoOpen && (
              <div className="space-y-3 pt-1">
                <div>
                  <label htmlFor="ce-seo-title" className="block text-xs font-medium text-[#555555] mb-1">
                    SEO title
                  </label>
                  <input
                    id="ce-seo-title"
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="ce-seo-desc" className="block text-xs font-medium text-[#555555] mb-1">
                    Meta description
                  </label>
                  <textarea
                    id="ce-seo-desc"
                    rows={2}
                    value={seoDescription}
                    onChange={(e) => setSeoDescription(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-[#D4CEC2] text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SIDEBAR */}
        <div className="space-y-5">
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h2 className="text-sm font-semibold text-[#111111]">Conditions</h2>
            <div>
              <label htmlFor="ce-cond" className="block text-xs font-medium text-[#555555] mb-1">
                Rule summary
              </label>
              <input
                id="ce-cond"
                value={conditionText}
                onChange={(e) => setConditionText(e.target.value)}
                placeholder="Category is equal to..."
                className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
              />
            </div>
            <div>
              <label htmlFor="ce-sort" className="block text-xs font-medium text-[#555555] mb-1">
                Display sort order
              </label>
              <input
                id="ce-sort"
                type="number"
                min={0}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h2 className="text-sm font-semibold text-[#111111]">Cover image URL</h2>
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#777777] shrink-0" />
              <input
                value={image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="/src/assets/images/... or https://..."
                className="flex-1 h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
              />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
