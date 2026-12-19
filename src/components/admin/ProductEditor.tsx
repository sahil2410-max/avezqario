import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ChevronLeft,
  Globe,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  SIZES,
  type Category,
  type CountryCode,
  type CountryProductPricing,
  type GlobalSellingConfig,
  type PdpFaqItem,
  type Product,
  type SizeCode,
} from '../../types';
import { adminFetch } from '../../lib/firebase';
import { getTotalStock, slugify } from '../../utils/commerce';
import {
  ALLOWED_COUNTRY_CODES,
  convertInrAmount,
  COUNTRY_META,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  resolveProductMarketPrice,
  roundMarketAmount,
  sanitizeCountryPricingMap,
} from '../../utils/globalSelling';
import {
  DEFAULT_PDP_FAQ_ITEMS,
  normalizeProductCustomFaq,
  reorderFaqItemsList,
} from '../../utils/pdpFaq';
import { SafeImage } from '../SafeImage';
import { RichFaqHtmlEditor } from './PdpFaqManagerView';

interface ProductEditorProps {
  product: Product | null;
  categories: Category[];
  globalConfig?: GlobalSellingConfig;
  onSave: (product: Product, isNew: boolean) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onCancel: () => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ProductEditor({
  product,
  categories,
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onSave,
  onDelete,
  onCancel,
  onToast,
}: ProductEditorProps) {
  const isNew = !product;
  const [name, setName] = useState(product?.name || '');
  const [description, setDescription] = useState(product?.description || '');
  const [images, setImages] = useState<string[]>(
    product?.images?.length ? product.images : [],
  );
  const [newImageUrl, setNewImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);

  const [regularPrice, setRegularPrice] = useState(String(product?.regularPrice ?? 2499));
  const [salePrice, setSalePrice] = useState(product?.salePrice ? String(product.salePrice) : '');
  const [compareAtPrice, setCompareAtPrice] = useState(
    product?.compareAtPrice ? String(product.compareAtPrice) : '',
  );
  const [costPerItem, setCostPerItem] = useState(
    product?.costPerItem ? String(product.costPerItem) : '',
  );
  const [countryPricing, setCountryPricing] = useState<
    Partial<Record<CountryCode, CountryProductPricing>>
  >(() => sanitizeCountryPricingMap(product?.countryPricing));

  const [sku, setSku] = useState(product?.sku || `AVZ-${Date.now().toString().slice(-4)}`);
  const [sizes, setSizes] = useState<SizeCode[]>(product?.sizes?.length ? product.sizes : [...SIZES]);
  const [colorsInput, setColorsInput] = useState(product?.colors?.join(', ') || 'Jet Black');
  const [inventory, setInventory] = useState<Partial<Record<SizeCode, number>>>(
    product?.inventory || { XS: 5, S: 10, M: 12, L: 10, XL: 6, XXL: 4 },
  );

  const [gsm, setGsm] = useState(product?.gsm || '280 GSM');
  const [fit, setFit] = useState(product?.fit || 'Boxy Oversized');
  const [weightKg, setWeightKg] = useState(product?.weightKg ? String(product.weightKg) : '0.35');

  const [status, setStatus] = useState<'active' | 'draft'>(product?.status || 'active');
  const [available, setAvailable] = useState(product?.available ?? true);
  const [isNewArrival, setIsNewArrival] = useState(product?.isNewArrival ?? true);
  const [isBestSeller, setIsBestSeller] = useState(product?.isBestSeller ?? false);
  const [isFeatured, setIsFeatured] = useState(product?.isFeatured ?? true);

  const [categoryId, setCategoryId] = useState(
    product?.categoryId || categories[0]?.id || 'cat-oversized',
  );
  const [productType, setProductType] = useState(product?.productType || 'Streetwear');
  const [vendor, setVendor] = useState(product?.vendor || 'AVEZQARIO');
  const [tags, setTags] = useState<string[]>(product?.tags || ['drop-01', 'combed-cotton']);
  const [tagInput, setTagInput] = useState('');

  const [seoOpen, setSeoOpen] = useState(false);
  const [seoTitle, setSeoTitle] = useState(product?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(product?.seoDescription || '');
  const [customFaqOpen, setCustomFaqOpen] = useState(Boolean(product?.customFaq?.enabled));
  const [customFaqEnabled, setCustomFaqEnabled] = useState(Boolean(product?.customFaq?.enabled));
  const [customFaqItems, setCustomFaqItems] = useState<PdpFaqItem[]>(() =>
    product?.customFaq?.items?.length
      ? product.customFaq.items
      : DEFAULT_PDP_FAQ_ITEMS.map((item) => ({ ...item })),
  );
  const [expandedCustomFaqId, setExpandedCustomFaqId] = useState<string | null>(null);
  const [optimizingSeo, setOptimizingSeo] = useState(false);
  const [saving, setSaving] = useState(false);

  const slug = slugify(name || 'new-product');
  const totalStock = SIZES.reduce((sum, sz) => sum + (sizes.includes(sz) ? inventory[sz] ?? 0 : 0), 0);

  const handleAiOptimizeSeo = async () => {
    const productTitle = name.trim();
    if (!productTitle) {
      onToast('Enter a product title before generating AI SEO keywords.', 'info');
      return;
    }
    setOptimizingSeo(true);
    try {
      const cat = categories.find((c) => c.id === categoryId) || categories[0];
      const targetId = product?.id || 'draft-product';
      const res = await adminFetch('/api/admin/ai/seo-research', {
        method: 'POST',
        body: JSON.stringify({
          focusTopic: `${productTitle} ${cat?.name || 'Streetwear'} ${gsm} ${fit} India`,
          targetMarket: 'India',
          siteSettings: { brandTagline: 'BUILT DIFFERENT. WORN DIFFERENT.' },
          categories: categories.map((c) => ({ id: c.id, name: c.name })),
          products: [
            {
              id: targetId,
              name: productTitle,
              categoryName: cat?.name || 'Streetwear',
              gsm,
              fit,
              description: description.trim() || `${productTitle} heavyweight streetwear piece.`,
              regularPrice: Number(regularPrice) || 2499,
              salePrice: salePrice.trim() ? Number(salePrice) : null,
              seoTitle,
              seoDescription,
              tags,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI SEO optimization failed.');
      const opt = Array.isArray(data.productOptimizations) ? data.productOptimizations[0] : null;
      if (opt) {
        if (opt.seoTitle) setSeoTitle(opt.seoTitle);
        if (opt.seoDescription) setSeoDescription(opt.seoDescription);
        if (Array.isArray(opt.tags) && opt.tags.length > 0) {
          setTags(Array.from(new Set([...tags, ...opt.tags])).slice(0, 20));
        }
        setSeoOpen(true);
        onToast('Google-grounded SEO title, description & tags populated.', 'success');
      } else {
        onToast('AI research finished without a product match.', 'info');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI SEO failed.', 'error');
    } finally {
      setOptimizingSeo(false);
    }
  };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await adminFetch('/api/uploads/image', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setImages((prev) => [...prev, data.url].slice(0, 8));
      onToast('Image uploaded to gallery.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) return;
    if (images.length >= 8) {
      onToast('Maximum 8 images per product.', 'info');
      return;
    }
    setImages((prev) => [...prev, trimmed]);
    setNewImageUrl('');
  };

  const toggleSize = (sz: SizeCode) => {
    setSizes((prev) => {
      if (prev.includes(sz)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== sz);
      }
      return SIZES.filter((s) => prev.includes(s) || s === sz);
    });
  };

  const handleAddTag = () => {
    const t = tagInput.trim().toLowerCase().replace(/[^a-z0-9_\-\s]/g, '');
    if (!t || tags.includes(t) || tags.length >= 20) return;
    setTags((prev) => [...prev, t]);
    setTagInput('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const reg = Number(regularPrice);
    const sale = salePrice.trim() ? Number(salePrice) : null;
    const compare = compareAtPrice.trim() ? Number(compareAtPrice) : null;
    const cost = costPerItem.trim() ? Number(costPerItem) : null;
    const weight = weightKg.trim() ? Number(weightKg) : null;

    if (!name.trim() || !sku.trim() || !Number.isFinite(reg) || reg <= 0) {
      onToast('Enter a valid product title, SKU, and India regular price.', 'error');
      return;
    }
    if (sale !== null && (!Number.isFinite(sale) || sale <= 0 || sale > reg)) {
      onToast('India sale price must be between ₹1 and regular price.', 'error');
      return;
    }
    if (compare !== null && (!Number.isFinite(compare) || compare <= 0)) {
      onToast('Enter a valid India compare-at price or leave it blank.', 'error');
      return;
    }

    for (const code of ALLOWED_COUNTRY_CODES) {
      if (code === 'IN') continue;
      const entry = countryPricing[code];
      if (!entry) continue;
      if (
        entry.regularPrice > 0 &&
        entry.salePrice &&
        entry.salePrice > entry.regularPrice
      ) {
        onToast(`${COUNTRY_META[code].name}: Sale price cannot exceed regular price.`, 'error');
        return;
      }
    }

    const sanitizedCountries = sanitizeCountryPricingMap({
      ...countryPricing,
      IN: {
        enabled: countryPricing.IN?.enabled !== false,
        currency: 'INR',
        regularPrice: Math.round(reg),
        ...(sale !== null && sale < reg ? { salePrice: Math.round(sale) } : {}),
        ...(compare !== null && compare > 0 ? { compareAtPrice: Math.round(compare) } : {}),
      },
    });

    const cat = categories.find((c) => c.id === categoryId) || categories[0];
    const finalImages =
      images.length > 0
        ? images
        : ['/src/assets/images/avezqario_oversized_tee_1797052080563.jpg'];
    const finalColors = colorsInput
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    const payload: Product = {
      id: product?.id || `prod-${slug}-${Date.now().toString().slice(-4)}`,
      name: name.trim(),
      slug,
      sku: sku.trim().toUpperCase(),
      categoryId: cat?.id || 'cat-oversized',
      categoryName: cat?.name || 'Oversized T-Shirts',
      description: description.trim() || 'Heavyweight combed cotton streetwear essential.',
      gsm: gsm.trim(),
      fit: fit.trim(),
      status,
      productType: productType.trim() || 'Streetwear',
      vendor: vendor.trim() || 'AVEZQARIO',
      tags,
      costPerItem: cost !== null && Number.isFinite(cost) ? cost : null,
      weightKg: weight !== null && Number.isFinite(weight) ? weight : null,
      seoTitle: seoTitle.trim() || name.trim(),
      seoDescription: seoDescription.trim() || description.trim().slice(0, 160),
      regularPrice: Math.round(reg),
      salePrice: sale !== null ? Math.round(sale) : null,
      compareAtPrice: compare !== null ? Math.round(compare) : null,
      countryPricing: sanitizedCountries,
      images: finalImages,
      sizes,
      colors: finalColors.length > 0 ? finalColors : ['Jet Black'],
      inventory,
      available: status === 'active' ? available : false,
      isNewArrival,
      isBestSeller,
      isFeatured,
      ...(customFaqEnabled || product?.customFaq?.items?.length
        ? {
            customFaq: normalizeProductCustomFaq({
              enabled: customFaqEnabled,
              items: customFaqItems,
            }),
          }
        : {}),
    };

    setSaving(true);
    try {
      await onSave(payload, isNew);
      onCancel();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
      {/* Top Breadcrumb Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#E3DDD2]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="w-8 h-8 rounded-lg border border-[#D4CEC2] bg-white flex items-center justify-center text-[#111111] hover:bg-[#F1EFE9] shrink-0"
            aria-label="Back to products"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-[11px] text-[#777777]">Products / {isNew ? 'Add product' : name}</p>
            <h1 className="text-lg md:text-xl font-semibold text-[#111111] truncate">
              {isNew ? 'Create Product' : name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isNew && onDelete && product && (
            <button
              type="button"
              onClick={async () => {
                await onDelete(product.id);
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
            {saving ? 'Saving...' : isNew ? 'Save product' : 'Save changes'}
          </button>
        </div>
      </div>

      {/* Shopify 2-Column Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* LEFT MAIN COLUMN (2/3) */}
        <div className="lg:col-span-2 min-w-0 space-y-4">
          {/* Media Strip Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111111]">Media Gallery</h2>
              <span className="text-[11px] text-[#777777]">{images.length} / 8 images</span>
            </div>

            <div className="flex flex-wrap gap-3">
              {images.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="group relative w-20 h-24 rounded-lg overflow-hidden border border-[#E3DDD2] bg-[#F4F1EA]"
                >
                  <SafeImage
                    src={url}
                    alt={`Product view ${idx + 1}`}
                    fallbackTitle="IMG"
                    className="w-full h-full object-cover object-top"
                  />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove image"
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X className="w-3 h-3" />
                  </button>
                  {idx === 0 && (
                    <span className="absolute bottom-0 inset-x-0 bg-black/65 text-[9px] text-white text-center py-0.5 tracking-wider">
                      COVER
                    </span>
                  )}
                </div>
              ))}

              {images.length < 8 && (
                <label className="w-20 h-24 rounded-lg border border-dashed border-[#BEB8AC] bg-[#FAF9F6] hover:border-[#111111] flex flex-col items-center justify-center gap-1 cursor-pointer text-[#555555] transition-colors">
                  {uploading ? (
                    <span className="text-[10px]">...</span>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span className="text-[10px] font-medium">Upload</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={handleUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div className="flex gap-2">
              <input
                value={newImageUrl}
                onChange={(e) => setNewImageUrl(e.target.value)}
                placeholder="Paste image URL (/uploads/... or https://...)"
                className="flex-1 h-9 px-3 rounded-lg border border-[#D4CEC2] bg-[#FAF9F6] text-xs outline-none focus:border-[#111111]"
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium text-[#111111] hover:bg-[#F1EFE9] inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Add URL
              </button>
            </div>
          </div>

          {/* Title & Description Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div>
              <label htmlFor="pe-title" className="block text-xs font-medium text-[#333333] mb-1.5">
                Product title *
              </label>
              <input
                id="pe-title"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Obsidian Core Oversized Tee"
                className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm font-medium text-[#111111] outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <label htmlFor="pe-desc" className="block text-xs font-medium text-[#333333] mb-1.5">
                Description
              </label>
              <textarea
                id="pe-desc"
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe fabric weight, silhouette drape, printing technique, and care..."
                className="w-full p-3 rounded-lg border border-[#D4CEC2] bg-white text-sm text-[#222222] leading-relaxed outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          {/* Pricing Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#111111]">India Base Pricing (INR ₹)</h2>
              <label className="inline-flex items-center gap-1.5 text-xs text-[#333333] cursor-pointer">
                <input
                  type="checkbox"
                  checked={countryPricing.IN?.enabled !== false}
                  onChange={(e) =>
                    setCountryPricing((prev) => ({
                      ...prev,
                      IN: {
                        enabled: e.target.checked,
                        currency: 'INR',
                        regularPrice: Number(regularPrice) || 0,
                      },
                    }))
                  }
                  className="accent-[#111111]"
                />
                Available in India
              </label>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="pe-price" className="block text-xs font-medium text-[#555555] mb-1">
                  Regular Price (₹) *
                </label>
                <input
                  id="pe-price"
                  type="number"
                  min={1}
                  required
                  value={regularPrice}
                  onChange={(e) => setRegularPrice(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm tabular-nums outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label htmlFor="pe-sale" className="block text-xs font-medium text-[#555555] mb-1">
                  Sale Price (₹)
                </label>
                <input
                  id="pe-sale"
                  type="number"
                  min={0}
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  placeholder="Optional discount"
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm tabular-nums outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label htmlFor="pe-compare" className="block text-xs font-medium text-[#555555] mb-1">
                  Compare-at Price (₹)
                </label>
                <input
                  id="pe-compare"
                  type="number"
                  min={0}
                  value={compareAtPrice}
                  onChange={(e) => setCompareAtPrice(e.target.value)}
                  placeholder="MRP strike-through"
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm tabular-nums outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label htmlFor="pe-cost" className="block text-xs font-medium text-[#555555] mb-1">
                  Cost per item (₹)
                </label>
                <input
                  id="pe-cost"
                  type="number"
                  min={0}
                  value={costPerItem}
                  onChange={(e) => setCostPerItem(e.target.value)}
                  placeholder="Internal only"
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm tabular-nums outline-none focus:border-[#111111]"
                />
              </div>
            </div>
          </div>

          {/* Country-Wise Pricing & Availability Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#111111]">
                  Country-Wise Pricing &amp; Availability
                </h2>
                <p className="text-[11px] text-[#666666] mt-0.5">
                  Manual prices per market never get overwritten by exchange rates. Leave blank to
                  use FX fallback or click Suggest from INR.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[#EAE6DE] bg-[#FAF9F6] text-[#666666] font-medium">
                    <th className="py-2.5 px-3">Country / Currency</th>
                    <th className="py-2.5 px-2 text-center">Available</th>
                    <th className="py-2.5 px-2">Regular</th>
                    <th className="py-2.5 px-2">Sale</th>
                    <th className="py-2.5 px-2">Compare-at</th>
                    <th className="py-2.5 px-2">Discount</th>
                    <th className="py-2.5 px-2 text-right">FX Assist</th>
                  </tr>
                </thead>
                <tbody>
                  {ALLOWED_COUNTRY_CODES.filter((c) => c !== 'IN').map((code) => {
                    const meta = COUNTRY_META[code];
                    const entry = countryPricing[code];
                    const regInrNum = Number(regularPrice) || 0;
                    const saleInrNum = salePrice.trim() ? Number(salePrice) : null;
                    const compInrNum = compareAtPrice.trim() ? Number(compareAtPrice) : null;

                    const resolved = resolveProductMarketPrice(
                      {
                        regularPrice: regInrNum,
                        salePrice: saleInrNum,
                        compareAtPrice: compInrNum,
                        countryPricing,
                        available,
                      },
                      code,
                      globalConfig,
                    );

                    const updateEntry = (patch: Partial<CountryProductPricing>) => {
                      setCountryPricing((prev) => {
                        const existing = prev[code] || {
                          enabled: true,
                          currency: meta.currency,
                          regularPrice: 0,
                        };
                        const nextEntry: CountryProductPricing = {
                          ...existing,
                          ...patch,
                          currency: meta.currency,
                        };
                        return sanitizeCountryPricingMap({
                          ...prev,
                          [code]: nextEntry,
                        });
                      });
                    };

                    const fxSuggest = convertInrAmount(regInrNum, meta.currency, globalConfig, {
                      applyPsychologicalRounding: true,
                    });

                    return (
                      <tr key={code} className="border-b border-[#F0ECE4] last:border-b-0">
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-[#111111] whitespace-nowrap">
                            {meta.flag} {meta.name}
                          </p>
                          <p className="text-[10px] font-mono text-[#777777]">
                            {meta.currency} ({meta.symbol.trim()})
                          </p>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <input
                            type="checkbox"
                            aria-label={`Available in ${meta.name}`}
                            checked={entry ? entry.enabled !== false : true}
                            onChange={(e) => updateEntry({ enabled: e.target.checked })}
                            className="w-4 h-4 accent-[#111111]"
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={entry?.regularPrice ? String(entry.regularPrice) : ''}
                            placeholder={fxSuggest > 0 ? `~${fxSuggest}` : '0.00'}
                            aria-label={`${meta.name} regular price (${meta.currency})`}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              updateEntry({
                                regularPrice:
                                  e.target.value.trim() && Number.isFinite(n) && n > 0
                                    ? roundMarketAmount(n, meta.currency)
                                    : 0,
                              });
                            }}
                            className="w-24 h-8 px-2 rounded border border-[#D4CEC2] bg-white focus:border-[#111111] outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={entry?.salePrice ? String(entry.salePrice) : ''}
                            placeholder="Optional"
                            aria-label={`${meta.name} sale price (${meta.currency})`}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              updateEntry({
                                salePrice:
                                  e.target.value.trim() && Number.isFinite(n) && n > 0
                                    ? roundMarketAmount(n, meta.currency)
                                    : null,
                              });
                            }}
                            className="w-20 h-8 px-2 rounded border border-[#D4CEC2] bg-white focus:border-[#111111] outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={entry?.compareAtPrice ? String(entry.compareAtPrice) : ''}
                            placeholder="Optional"
                            aria-label={`${meta.name} compare-at price (${meta.currency})`}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              updateEntry({
                                compareAtPrice:
                                  e.target.value.trim() && Number.isFinite(n) && n > 0
                                    ? roundMarketAmount(n, meta.currency)
                                    : null,
                              });
                            }}
                            className="w-20 h-8 px-2 rounded border border-[#D4CEC2] bg-white focus:border-[#111111] outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-2 text-[#6F4E37] font-medium">
                          {resolved.discountPercent > 0 ? `−${resolved.discountPercent}%` : '—'}
                          <span className="block text-[10px] text-[#777777] font-normal">
                            {resolved.hasManualPrice
                              ? 'Manual'
                              : resolved.priceConfigured
                                ? `FX ${formatCurrencyPrice(resolved.effectivePrice, meta.currency)}`
                                : 'No price'}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              if (regInrNum <= 0) return;
                              const sugReg = convertInrAmount(regInrNum, meta.currency, globalConfig, {
                                applyPsychologicalRounding: true,
                              });
                              const sugSale =
                                saleInrNum && saleInrNum > 0 && saleInrNum < regInrNum
                                  ? convertInrAmount(saleInrNum, meta.currency, globalConfig, {
                                      applyPsychologicalRounding: true,
                                    })
                                  : null;
                              const sugCompare =
                                compInrNum && compInrNum > regInrNum
                                  ? convertInrAmount(compInrNum, meta.currency, globalConfig, {
                                      applyPsychologicalRounding: true,
                                    })
                                  : null;
                              updateEntry({
                                regularPrice: sugReg,
                                salePrice: sugSale && sugSale < sugReg ? sugSale : null,
                                compareAtPrice: sugCompare && sugCompare > sugReg ? sugCompare : null,
                              });
                            }}
                            className="h-7 px-2 rounded border border-[#D4CEC2] bg-[#FAF9F6] hover:bg-[#EFECE4] text-[10px] font-medium whitespace-nowrap"
                          >
                            Fill from INR
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Options, Variants & Inventory Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111111]">Inventory & Variants</h2>
              <span className="text-xs text-[#666666] tabular-nums">
                {totalStock} total units across {sizes.length} sizes
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pe-sku" className="block text-xs font-medium text-[#555555] mb-1">
                  SKU (Stock Keeping Unit) *
                </label>
                <input
                  id="pe-sku"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm font-mono outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label htmlFor="pe-colors" className="block text-xs font-medium text-[#555555] mb-1">
                  Colors (comma separated)
                </label>
                <input
                  id="pe-colors"
                  value={colorsInput}
                  onChange={(e) => setColorsInput(e.target.value)}
                  placeholder="Jet Black, Washed Charcoal"
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#555555] mb-2">Available sizes</p>
              <div className="flex flex-wrap gap-2">
                {SIZES.map((sz) => {
                  const active = sizes.includes(sz);
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => toggleSize(sz)}
                      className={`h-8 px-3.5 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#111111] text-[#F4F1EA] border-[#111111]'
                          : 'bg-white text-[#666666] border-[#D4CEC2] hover:border-[#111111]'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#555555] mb-2">Stock quantity per size</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
                {SIZES.map((sz) => (
                  <div
                    key={sz}
                    className={`rounded-lg border p-2 ${
                      sizes.includes(sz) ? 'border-[#D4CEC2] bg-[#FAF9F6]' : 'border-[#EAE6DE] opacity-40'
                    }`}
                  >
                    <label htmlFor={`pe-inv-${sz}`} className="block text-[11px] font-medium text-[#666666] mb-1">
                      {sz}
                    </label>
                    <input
                      id={`pe-inv-${sz}`}
                      type="number"
                      min={0}
                      disabled={!sizes.includes(sz)}
                      value={inventory[sz] ?? 0}
                      onChange={(e) =>
                        setInventory((prev) => ({
                          ...prev,
                          [sz]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-full h-8 px-2 rounded border border-[#D4CEC2] bg-white text-xs tabular-nums outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            {product && (
              <p className="text-[11px] text-[#777777]">
                Previous total stock: {getTotalStock(product)} units
              </p>
            )}
          </div>

          {/* Shipping & Fabric Specs Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <h2 className="text-sm font-semibold text-[#111111]">Shipping & Garment Specs</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pe-weight" className="block text-xs font-medium text-[#555555] mb-1">
                  Product weight (kg)
                </label>
                <input
                  id="pe-weight"
                  type="number"
                  step="0.01"
                  min={0}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pe-gsm" className="block text-xs font-medium text-[#555555] mb-1">
                  Fabric weight (GSM)
                </label>
                <input
                  id="pe-gsm"
                  value={gsm}
                  onChange={(e) => setGsm(e.target.value)}
                  placeholder="280 GSM"
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                />
              </div>
              <div>
                <label htmlFor="pe-fit" className="block text-xs font-medium text-[#555555] mb-1">
                  Fit silhouette
                </label>
                <input
                  id="pe-fit"
                  value={fit}
                  onChange={(e) => setFit(e.target.value)}
                  placeholder="Boxy Oversized"
                  className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                />
              </div>
            </div>
          </div>

          {/* Search Engine Listing (SEO) Preview */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#666666]" />
                <h2 className="text-sm font-semibold text-[#111111]">Search engine listing</h2>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={optimizingSeo}
                  onClick={handleAiOptimizeSeo}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#111111] text-[#F4F1EA] text-[11px] font-medium hover:bg-[#2a2a2a] disabled:opacity-60"
                >
                  <Sparkles className="w-3 h-3 text-[#B5A58D]" />
                  {optimizingSeo ? 'Searching Google...' : 'AI Auto-SEO'}
                </button>
                <button
                  type="button"
                  onClick={() => setSeoOpen((o) => !o)}
                  className="text-xs font-medium text-[#111111] underline underline-offset-4"
                >
                  {seoOpen ? 'Done' : 'Edit SEO'}
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-[#ECE8E0] bg-[#FAF9F6] p-4 space-y-1">
              <p className="text-xs font-semibold text-[#222222]">AVEZQARIO</p>
              <p className="text-[11px] text-[#555555] truncate">
                https://avezqario.in/products/{slug}
              </p>
              <p className="text-sm font-medium text-[#1A0DAB] truncate">
                {seoTitle || name || 'Product title preview'}
              </p>
              <p className="text-xs text-[#4D5156] line-clamp-2">
                {seoDescription ||
                  description ||
                  'Add a description to preview how this garment appears on Google Search.'}
              </p>
            </div>

            {seoOpen && (
              <div className="space-y-3 pt-2">
                <div>
                  <label htmlFor="pe-seo-title" className="block text-xs font-medium text-[#555555] mb-1">
                    Page title
                  </label>
                  <input
                    id="pe-seo-title"
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    placeholder={name || 'Product SEO title'}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pe-seo-desc" className="block text-xs font-medium text-[#555555] mb-1">
                    Meta description
                  </label>
                  <textarea
                    id="pe-seo-desc"
                    rows={2}
                    value={seoDescription}
                    onChange={(e) => setSeoDescription(e.target.value)}
                    placeholder="Concise summary for search results..."
                    className="w-full p-2.5 rounded-lg border border-[#D4CEC2] text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Product-Specific PDP Accordion FAQ Override */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#111111]">
                  Product FAQ / Accordion Override
                </h2>
                <p className="text-[11px] text-[#777777]">
                  {customFaqEnabled
                    ? `Using ${customFaqItems.filter((i) => i.enabled).length} custom accordion section(s) for this product.`
                    : 'Currently inheriting the global PDP FAQ defaults.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#222222] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customFaqEnabled}
                    onChange={(e) => {
                      setCustomFaqEnabled(e.target.checked);
                      if (e.target.checked) setCustomFaqOpen(true);
                    }}
                    className="accent-[#111111]"
                  />
                  Custom FAQ
                </label>
                <button
                  type="button"
                  onClick={() => setCustomFaqOpen((o) => !o)}
                  className="text-xs font-medium text-[#111111] underline underline-offset-4"
                >
                  {customFaqOpen ? 'Collapse' : 'Customize'}
                </button>
              </div>
            </div>

            {customFaqOpen && (
              <div className="space-y-2.5 pt-2 border-t border-[#EFECE4]">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const newId = `pfaq-${Date.now().toString(36)}`;
                      setCustomFaqItems((prev) => [
                        ...prev,
                        {
                          id: newId,
                          title: 'CUSTOM SECTION',
                          contentHtml: '<p>Enter product-specific details here.</p>',
                          enabled: true,
                          sortOrder: prev.length,
                        },
                      ]);
                      setExpandedCustomFaqId(newId);
                      setCustomFaqEnabled(true);
                    }}
                    className="h-7 px-2.5 rounded-md bg-[#111111] text-[#F4F1EA] text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Add FAQ Section
                  </button>
                </div>

                {customFaqItems.map((item, idx) => {
                  const isOpen = expandedCustomFaqId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-lg border border-[#E3DDD2] bg-[#FAF9F6]"
                    >
                      <div className="p-2.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111111] truncate">
                          {idx + 1}. {item.title || 'Untitled'}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setCustomFaqItems((prev) => reorderFaqItemsList(prev, idx, idx - 1))
                            }
                            className="px-1.5 py-0.5 rounded border border-[#D4CEC2] bg-white text-[10px] disabled:opacity-35"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={idx === customFaqItems.length - 1}
                            onClick={() =>
                              setCustomFaqItems((prev) => reorderFaqItemsList(prev, idx, idx + 1))
                            }
                            className="px-1.5 py-0.5 rounded border border-[#D4CEC2] bg-white text-[10px] disabled:opacity-35"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCustomFaqId((p) => (p === item.id ? null : item.id))
                            }
                            className="px-2 py-0.5 rounded border border-[#D4CEC2] bg-white text-[11px] font-medium"
                          >
                            {isOpen ? 'Done' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setCustomFaqItems((prev) =>
                                prev
                                  .filter((x) => x.id !== item.id)
                                  .map((x, i) => ({ ...x, sortOrder: i })),
                              )
                            }
                            aria-label="Remove FAQ item"
                            className="p-1 rounded border border-[#E2CACA] bg-white text-[#9E2A2B]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      {isOpen && (
                        <div className="p-3 border-t border-[#E3DDD2] bg-white rounded-b-lg space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              value={item.title}
                              maxLength={120}
                              onChange={(e) =>
                                setCustomFaqItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id ? { ...x, title: e.target.value } : x,
                                  ),
                                )
                              }
                              className="flex-1 h-8 px-2.5 rounded border border-[#D4CEC2] text-xs font-semibold"
                            />
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#333333]">
                              <input
                                type="checkbox"
                                checked={item.enabled}
                                onChange={(e) =>
                                  setCustomFaqItems((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id ? { ...x, enabled: e.target.checked } : x,
                                    ),
                                  )
                                }
                              />
                              Visible
                            </label>
                          </div>
                          <RichFaqHtmlEditor
                            idPrefix={`pe-faq-${item.id}`}
                            value={item.contentHtml}
                            onChange={(html) =>
                              setCustomFaqItems((prev) =>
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
            )}
          </div>
        </div>

        {/* RIGHT ORGANIZATION SIDEBAR (1/3 - sticky so zero tall vertical void while scrolling) */}
        <div className="min-w-0 space-y-4 lg:sticky lg:top-20">
          {/* Status Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h2 className="text-sm font-semibold text-[#111111]">Status</h2>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'draft')}
              aria-label="Product status"
              className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm outline-none focus:border-[#111111]"
            >
              <option value="active">Active</option>
              <option value="draft">Draft</option>
            </select>
            <label className="flex items-center gap-2 text-xs text-[#444444] pt-1">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
              />
              Available for online purchase
            </label>
          </div>

          {/* Publishing / Merchandising Flags */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h2 className="text-sm font-semibold text-[#111111]">Publishing Channels</h2>
            <div className="space-y-2.5 text-xs text-[#333333]">
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={isNewArrival}
                  onChange={(e) => setIsNewArrival(e.target.checked)}
                />
                Show in New Arrivals
              </label>
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={isBestSeller}
                  onChange={(e) => setIsBestSeller(e.target.checked)}
                />
                Show in Best Sellers
              </label>
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                Featured on Homepage
              </label>
            </div>
          </div>

          {/* Product Organization Card */}
          <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <h2 className="text-sm font-semibold text-[#111111]">Product organization</h2>
            <div>
              <label htmlFor="pe-cat" className="block text-xs font-medium text-[#555555] mb-1">
                Collection / Category
              </label>
              <select
                id="pe-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] bg-white text-sm outline-none focus:border-[#111111]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pe-type" className="block text-xs font-medium text-[#555555] mb-1">
                Product type
              </label>
              <input
                id="pe-type"
                value={productType}
                onChange={(e) => setProductType(e.target.value)}
                placeholder="e.g. Oversized Tee"
                className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm outline-none focus:border-[#111111]"
              />
            </div>
            <div>
              <label htmlFor="pe-vendor" className="block text-xs font-medium text-[#555555] mb-1">
                Vendor
              </label>
              <input
                id="pe-vendor"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="AVEZQARIO"
                className="w-full h-10 px-3 rounded-lg border border-[#D4CEC2] text-sm outline-none focus:border-[#111111]"
              />
            </div>
            <div>
              <label htmlFor="pe-tags" className="block text-xs font-medium text-[#555555] mb-1">
                Tags
              </label>
              <div className="flex gap-2 mb-2">
                <input
                  id="pe-tags"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="Add tag & press Enter"
                  className="flex-1 h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs outline-none focus:border-[#111111]"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-[#FAF9F6] text-xs font-medium hover:bg-[#EFECE4]"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EFECE4] text-[#222222] text-[11px] font-medium"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      aria-label={`Remove tag ${tag}`}
                      className="text-[#666666] hover:text-[#111111]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
