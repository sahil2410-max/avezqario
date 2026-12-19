import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Globe,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  CountryCode,
  CountryProductPricing,
  GlobalPricingMode,
  GlobalSellingConfig,
  Product,
} from '../../types';
import {
  ALLOWED_COUNTRY_CODES,
  convertInrAmount,
  COUNTRY_META,
  formatCurrencyPrice,
  getEffectiveFxRate,
  resolveProductMarketPrice,
  roundMarketAmount,
  sanitizeCountryPricingMap,
} from '../../utils/globalSelling';
import { SafeImage } from '../SafeImage';

interface InternationalPricingViewProps {
  products: Product[];
  globalConfig: GlobalSellingConfig;
  onSaveProductsBatch: (updatedProducts: Product[]) => Promise<void>;
  onSaveGlobalConfig: (next: GlobalSellingConfig) => Promise<void>;
  onEditProduct?: (product: Product) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type FilterMode = 'all' | 'manual' | 'fallback' | 'disabled';
type BulkActionType =
  | 'pct_increase'
  | 'pct_decrease'
  | 'fixed_increase'
  | 'fixed_decrease'
  | 'fx_fill_empty'
  | 'fx_overwrite'
  | 'enable_market'
  | 'disable_market';

function parseOptionalPositiveNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function formatInputNum(val: number | null | undefined, isInr: boolean): string {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return '';
  return isInr ? String(Math.round(val)) : String(Number(val.toFixed(2)));
}

export function InternationalPricingView({
  products,
  globalConfig,
  onSaveProductsBatch,
  onSaveGlobalConfig,
  onEditProduct,
  onToast,
}: InternationalPricingViewProps) {
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('US');
  const [draftProducts, setDraftProducts] = useState<Product[]>(products);
  const [dirtyProductIds, setDirtyProductIds] = useState<Set<string>>(new Set());
  const [configDraft, setConfigDraft] = useState<GlobalSellingConfig>(globalConfig);
  const [configDirty, setConfigDirty] = useState(false);

  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());

  // Bulk Pricing controls
  const [bulkAction, setBulkAction] = useState<BulkActionType>('pct_increase');
  const [bulkValue, setBulkValue] = useState('10');

  // Copy Pricing controls
  const [copySourceCountry, setCopySourceCountry] = useState<CountryCode>('IN');
  const [copyScaleByFx, setCopyScaleByFx] = useState(true);
  const [copyOverwriteExisting, setCopyOverwriteExisting] = useState(false);

  // Preview Drawer & Saving
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewProductId, setPreviewProductId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (dirtyProductIds.size === 0) {
      setDraftProducts(products);
    }
  }, [products, dirtyProductIds.size]);

  useEffect(() => {
    if (!configDirty) {
      setConfigDraft(globalConfig);
    }
  }, [globalConfig, configDirty]);

  useEffect(() => {
    if (copySourceCountry === selectedCountry) {
      const alt = ALLOWED_COUNTRY_CODES.find((c) => c !== selectedCountry) || 'IN';
      setCopySourceCountry(alt);
    }
  }, [selectedCountry, copySourceCountry]);

  const activeMeta = COUNTRY_META[selectedCountry];
  const activeMarket = configDraft.markets[selectedCountry];
  const isIndia = selectedCountry === 'IN';

  const marketStats = useMemo(() => {
    let manualCount = 0;
    let fallbackCount = 0;
    let disabledCount = 0;
    for (const p of draftProducts) {
      const resolved = resolveProductMarketPrice(p, selectedCountry, configDraft);
      if (!resolved.availableInMarket) {
        disabledCount += 1;
      } else if (resolved.hasManualPrice) {
        manualCount += 1;
      } else {
        fallbackCount += 1;
      }
    }
    return { manualCount, fallbackCount, disabledCount };
  }, [draftProducts, selectedCountry, configDraft]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return draftProducts.filter((p) => {
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.categoryName.toLowerCase().includes(q)
      ) {
        return false;
      }
      const resolved = resolveProductMarketPrice(p, selectedCountry, configDraft);
      if (filterMode === 'manual') return resolved.hasManualPrice && resolved.availableInMarket;
      if (filterMode === 'fallback') return !resolved.hasManualPrice && resolved.availableInMarket;
      if (filterMode === 'disabled') return !resolved.availableInMarket;
      return true;
    });
  }, [draftProducts, query, filterMode, selectedCountry, configDraft]);

  const mutateProductCountryRule = (
    productId: string,
    updater: (product: Product) => Product,
  ) => {
    setDraftProducts((prev) =>
      prev.map((p) => (p.id === productId ? updater(p) : p)),
    );
    setDirtyProductIds((prev) => new Set(prev).add(productId));
  };

  const updateRowField = (
    product: Product,
    country: CountryCode,
    patch: {
      enabled?: boolean;
      regularPrice?: number;
      salePrice?: number | null;
      compareAtPrice?: number | null;
    },
  ) => {
    const currency = COUNTRY_META[country].currency;
    mutateProductCountryRule(product.id, (cur) => {
      const prevMap = sanitizeCountryPricingMap(cur.countryPricing);
      const currentEntry: CountryProductPricing = prevMap[country] || {
        enabled: true,
        currency,
        regularPrice: country === 'IN' ? cur.regularPrice : 0,
        ...(country === 'IN' && cur.salePrice ? { salePrice: cur.salePrice } : {}),
        ...(country === 'IN' && cur.compareAtPrice ? { compareAtPrice: cur.compareAtPrice } : {}),
      };

      const nextReg =
        patch.regularPrice !== undefined
          ? roundMarketAmount(Math.max(0, patch.regularPrice), currency)
          : currentEntry.regularPrice;
      const nextSale =
        patch.salePrice !== undefined
          ? patch.salePrice !== null && patch.salePrice > 0
            ? roundMarketAmount(patch.salePrice, currency)
            : undefined
          : currentEntry.salePrice;
      const nextCompare =
        patch.compareAtPrice !== undefined
          ? patch.compareAtPrice !== null && patch.compareAtPrice > 0
            ? roundMarketAmount(patch.compareAtPrice, currency)
            : undefined
          : currentEntry.compareAtPrice;
      const nextEnabled =
        patch.enabled !== undefined ? patch.enabled : currentEntry.enabled !== false;

      const updatedEntry: CountryProductPricing = {
        enabled: nextEnabled,
        currency,
        regularPrice: nextReg,
        ...(nextSale ? { salePrice: nextSale } : {}),
        ...(nextCompare ? { compareAtPrice: nextCompare } : {}),
      };

      const nextMap = sanitizeCountryPricingMap({
        ...prevMap,
        [country]: updatedEntry,
      });

      if (country === 'IN') {
        return {
          ...cur,
          regularPrice: nextReg > 0 ? nextReg : cur.regularPrice,
          salePrice: nextSale ?? null,
          compareAtPrice: nextCompare ?? null,
          countryPricing: nextMap,
        };
      }

      return {
        ...cur,
        countryPricing: nextMap,
      };
    });
  };

  const handleBulkApply = () => {
    const targetList =
      selectedRowIds.size > 0
        ? filteredProducts.filter((p) => selectedRowIds.has(p.id))
        : filteredProducts;
    if (targetList.length === 0) {
      onToast('No matching products to update.', 'info');
      return;
    }

    const numericVal = Number(bulkValue);
    if (
      ['pct_increase', 'pct_decrease', 'fixed_increase', 'fixed_decrease'].includes(bulkAction) &&
      (!Number.isFinite(numericVal) || numericVal <= 0)
    ) {
      onToast('Enter a positive adjustment value.', 'error');
      return;
    }

    const currency = COUNTRY_META[selectedCountry].currency;
    const targetIds = new Set(targetList.map((p) => p.id));
    let updatedCount = 0;

    setDraftProducts((prev) =>
      prev.map((prod) => {
        if (!targetIds.has(prod.id)) return prod;
        const resolved = resolveProductMarketPrice(prod, selectedCountry, configDraft);
        const existingEntry = prod.countryPricing?.[selectedCountry];
        const hasManual =
          selectedCountry === 'IN' ||
          Boolean(existingEntry && existingEntry.regularPrice > 0);

        if (bulkAction === 'enable_market' || bulkAction === 'disable_market') {
          const nextEnabled = bulkAction === 'enable_market';
          const prevMap = sanitizeCountryPricingMap(prod.countryPricing);
          const nextMap = sanitizeCountryPricingMap({
            ...prevMap,
            [selectedCountry]: {
              enabled: nextEnabled,
              currency,
              regularPrice:
                selectedCountry === 'IN'
                  ? prod.regularPrice
                  : existingEntry?.regularPrice || 0,
              ...(existingEntry?.salePrice ? { salePrice: existingEntry.salePrice } : {}),
              ...(existingEntry?.compareAtPrice
                ? { compareAtPrice: existingEntry.compareAtPrice }
                : {}),
            },
          });
          updatedCount += 1;
          return { ...prod, countryPricing: nextMap };
        }

        if (bulkAction === 'fx_fill_empty' || bulkAction === 'fx_overwrite') {
          if (selectedCountry === 'IN') return prod;
          if (bulkAction === 'fx_fill_empty' && hasManual) return prod;
          const sugReg = convertInrAmount(prod.regularPrice, currency, configDraft, {
            applyPsychologicalRounding: true,
          });
          const sugSale =
            prod.salePrice && prod.salePrice > 0 && prod.salePrice < prod.regularPrice
              ? convertInrAmount(prod.salePrice, currency, configDraft, {
                  applyPsychologicalRounding: true,
                })
              : undefined;
          const sugCompare =
            prod.compareAtPrice && prod.compareAtPrice > prod.regularPrice
              ? convertInrAmount(prod.compareAtPrice, currency, configDraft, {
                  applyPsychologicalRounding: true,
                })
              : undefined;
          const prevMap = sanitizeCountryPricingMap(prod.countryPricing);
          const nextMap = sanitizeCountryPricingMap({
            ...prevMap,
            [selectedCountry]: {
              enabled: existingEntry?.enabled !== false,
              currency,
              regularPrice: sugReg,
              ...(sugSale && sugSale < sugReg ? { salePrice: sugSale } : {}),
              ...(sugCompare ? { compareAtPrice: sugCompare } : {}),
            },
          });
          updatedCount += 1;
          return { ...prod, countryPricing: nextMap };
        }

        // Percentage / Fixed adjustment (skips unpriced manual items unless resolved has positive price)
        const baseReg =
          selectedCountry === 'IN'
            ? prod.regularPrice
            : existingEntry && existingEntry.regularPrice > 0
              ? existingEntry.regularPrice
              : resolved.regularPrice;
        if (baseReg <= 0) return prod;

        const baseSale =
          selectedCountry === 'IN'
            ? prod.salePrice || null
            : existingEntry?.salePrice ?? resolved.salePrice ?? null;
        const baseCompare =
          selectedCountry === 'IN'
            ? prod.compareAtPrice || null
            : existingEntry?.compareAtPrice ?? resolved.compareAtPrice ?? null;

        const transform = (amt: number): number => {
          let next = amt;
          if (bulkAction === 'pct_increase') next = amt * (1 + numericVal / 100);
          else if (bulkAction === 'pct_decrease') next = amt * Math.max(0.05, 1 - numericVal / 100);
          else if (bulkAction === 'fixed_increase') next = amt + numericVal;
          else if (bulkAction === 'fixed_decrease') next = Math.max(isIndia ? 1 : 0.5, amt - numericVal);
          return roundMarketAmount(next, currency);
        };

        const nextReg = transform(baseReg);
        const nextSale = baseSale && baseSale > 0 ? Math.min(nextReg, transform(baseSale)) : null;
        const nextCompare = baseCompare && baseCompare > 0 ? transform(baseCompare) : null;

        const prevMap = sanitizeCountryPricingMap(prod.countryPricing);
        const nextMap = sanitizeCountryPricingMap({
          ...prevMap,
          [selectedCountry]: {
            enabled: existingEntry?.enabled !== false,
            currency,
            regularPrice: nextReg,
            ...(nextSale && nextSale < nextReg ? { salePrice: nextSale } : {}),
            ...(nextCompare && nextCompare > nextReg ? { compareAtPrice: nextCompare } : {}),
          },
        });
        updatedCount += 1;
        if (selectedCountry === 'IN') {
          return {
            ...prod,
            regularPrice: nextReg,
            salePrice: nextSale && nextSale < nextReg ? nextSale : null,
            compareAtPrice: nextCompare && nextCompare > nextReg ? nextCompare : null,
            countryPricing: nextMap,
          };
        }
        return { ...prod, countryPricing: nextMap };
      }),
    );

    if (updatedCount > 0) {
      setDirtyProductIds((prev) => {
        const next = new Set(prev);
        targetList.forEach((p) => next.add(p.id));
        return next;
      });
      onToast(
        `Applied bulk pricing update to ${updatedCount} product(s) in ${activeMeta.name}. Click Save & Publish to commit.`,
        'success',
      );
    } else {
      onToast('No eligible rows needed updates (existing manual prices were preserved).', 'info');
    }
  };

  const handleCopyFromCountry = () => {
    if (copySourceCountry === selectedCountry) {
      onToast('Select a different source country.', 'info');
      return;
    }
    const targetList =
      selectedRowIds.size > 0
        ? filteredProducts.filter((p) => selectedRowIds.has(p.id))
        : filteredProducts;
    if (targetList.length === 0) {
      onToast('No products to update.', 'info');
      return;
    }

    const sourceCur = COUNTRY_META[copySourceCountry].currency;
    const targetCur = COUNTRY_META[selectedCountry].currency;
    const sourceFx = getEffectiveFxRate(configDraft, sourceCur).effectiveRate;
    const targetFx = getEffectiveFxRate(configDraft, targetCur).effectiveRate;

    const convertBetweenCurrencies = (val: number): number => {
      if (!copyScaleByFx || sourceCur === targetCur) {
        return roundMarketAmount(val, targetCur);
      }
      const inrEq = sourceCur === 'INR' ? val : val / Math.max(0.00001, sourceFx);
      return convertInrAmount(inrEq, targetCur, configDraft, {
        applyPsychologicalRounding: targetCur !== 'INR',
      });
    };

    const targetIds = new Set(targetList.map((p) => p.id));
    let copiedCount = 0;

    setDraftProducts((prev) =>
      prev.map((prod) => {
        if (!targetIds.has(prod.id)) return prod;
        const existingTarget = prod.countryPricing?.[selectedCountry];
        const targetAlreadyHasManual =
          selectedCountry === 'IN' ||
          Boolean(existingTarget && existingTarget.regularPrice > 0);
        if (!copyOverwriteExisting && targetAlreadyHasManual) {
          return prod;
        }

        const sourceResolved = resolveProductMarketPrice(prod, copySourceCountry, configDraft);
        if (sourceResolved.regularPrice <= 0) return prod;

        const nextReg = convertBetweenCurrencies(sourceResolved.regularPrice);
        const nextSale =
          sourceResolved.salePrice && sourceResolved.salePrice > 0
            ? convertBetweenCurrencies(sourceResolved.salePrice)
            : null;
        const nextCompare =
          sourceResolved.compareAtPrice && sourceResolved.compareAtPrice > sourceResolved.regularPrice
            ? convertBetweenCurrencies(sourceResolved.compareAtPrice)
            : null;

        const prevMap = sanitizeCountryPricingMap(prod.countryPricing);
        const nextMap = sanitizeCountryPricingMap({
          ...prevMap,
          [selectedCountry]: {
            enabled: existingTarget?.enabled !== false,
            currency: targetCur,
            regularPrice: nextReg,
            ...(nextSale && nextSale < nextReg ? { salePrice: nextSale } : {}),
            ...(nextCompare && nextCompare > nextReg ? { compareAtPrice: nextCompare } : {}),
          },
        });

        copiedCount += 1;
        if (selectedCountry === 'IN') {
          return {
            ...prod,
            regularPrice: nextReg,
            salePrice: nextSale && nextSale < nextReg ? nextSale : null,
            compareAtPrice: nextCompare && nextCompare > nextReg ? nextCompare : null,
            countryPricing: nextMap,
          };
        }
        return { ...prod, countryPricing: nextMap };
      }),
    );

    if (copiedCount > 0) {
      setDirtyProductIds((prev) => {
        const next = new Set(prev);
        targetList.forEach((p) => next.add(p.id));
        return next;
      });
      onToast(
        `Copied pricing from ${COUNTRY_META[copySourceCountry].name} to ${copiedCount} product(s) in ${activeMeta.name}.`,
        'success',
      );
    } else {
      onToast(
        'No rows updated because existing manual prices are protected (enable Overwrite if intended).',
        'info',
      );
    }
  };

  const handleSaveAll = async () => {
    const changedProducts = draftProducts.filter((p) => dirtyProductIds.has(p.id));
    if (changedProducts.length === 0 && !configDirty) {
      onToast('No pending pricing changes to save.', 'info');
      return;
    }

    // Validate salePrice <= regularPrice for any edited products
    for (const p of changedProducts) {
      if (p.salePrice && p.salePrice > p.regularPrice) {
        onToast(`${p.name}: India sale price cannot exceed regular price.`, 'error');
        return;
      }
      for (const code of ALLOWED_COUNTRY_CODES) {
        const entry = p.countryPricing?.[code];
        if (entry && entry.regularPrice > 0 && entry.salePrice && entry.salePrice > entry.regularPrice) {
          onToast(`${p.name} (${code}): Sale price cannot exceed regular price.`, 'error');
          return;
        }
      }
    }

    setSaving(true);
    try {
      if (configDirty) {
        await onSaveGlobalConfig(configDraft);
        setConfigDirty(false);
      }
      if (changedProducts.length > 0) {
        await onSaveProductsBatch(changedProducts);
        setDirtyProductIds(new Set());
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setDraftProducts(products);
    setDirtyProductIds(new Set());
    setConfigDraft(globalConfig);
    setConfigDirty(false);
    onToast('Discarded unsaved international pricing changes.', 'info');
  };

  const toggleAllVisible = () => {
    const visibleIds = filteredProducts.map((p) => p.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedRowIds.has(id));
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const previewItems = useMemo(() => {
    if (previewProductId) {
      return draftProducts.filter((p) => p.id === previewProductId);
    }
    return draftProducts.slice(0, 4);
  }, [draftProducts, previewProductId]);

  const totalPendingChanges = dirtyProductIds.size + (configDirty ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium text-[#666666] uppercase tracking-wider">
            Products / International Pricing
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#111111] mt-0.5">
            Country-Wise Product Pricing
          </h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Set independent prices, discounts, compare-at prices, and availability per market. Manual
            country prices are never auto-overwritten by exchange rates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPreviewProductId(null);
              setPreviewOpen((v) => !v);
            }}
            className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium text-[#111111] hover:bg-[#FAF9F6] inline-flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            {previewOpen ? 'Hide Preview' : 'Preview Storefront'}
          </button>
          {totalPendingChanges > 0 && (
            <button
              type="button"
              onClick={handleDiscard}
              className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium text-[#555555] hover:bg-[#FAF9F6] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Discard
            </button>
          )}
          <button
            type="button"
            disabled={saving || totalPendingChanges === 0}
            onClick={handleSaveAll}
            className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#2a2a2a] disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving
              ? 'Publishing...'
              : totalPendingChanges > 0
                ? `Save & Publish (${totalPendingChanges})`
                : 'Saved'}
          </button>
        </div>
      </div>

      {/* Global Default Country & Pricing Policy */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#111111]" />
            <h2 className="text-sm font-semibold text-[#111111]">
              Global Default Country Pricing Policy
            </h2>
          </div>
          <span className="text-[11px] text-[#666666]">
            Applies across Storefront, Cart &amp; Server Checkout
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label htmlFor="ip-default-country" className="block font-medium text-[#444444] mb-1">
              Default Country Pricing
            </label>
            <select
              id="ip-default-country"
              value={configDraft.defaultCountry || 'IN'}
              onChange={(e) => {
                const nextCountry = e.target.value as CountryCode;
                setConfigDraft((prev) => ({
                  ...prev,
                  defaultCountry: nextCountry,
                }));
                setConfigDirty(true);
              }}
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white font-medium text-[#111111]"
            >
              {ALLOWED_COUNTRY_CODES.map((code) => {
                const m = configDraft.markets[code];
                return (
                  <option key={code} value={code} disabled={!m.enabled && code !== 'IN'}>
                    {m.flag} {m.name} ({m.currency}){!m.enabled && code !== 'IN' ? ' — Disabled' : ''}
                  </option>
                );
              })}
            </select>
            <p className="text-[11px] text-[#777777] mt-1">
              Used when visitor location is unavailable or outside enabled markets.
            </p>
          </div>

          <div>
            <label htmlFor="ip-pricing-mode" className="block font-medium text-[#444444] mb-1">
              Missing Country Price Behavior
            </label>
            <select
              id="ip-pricing-mode"
              value={configDraft.pricingMode || 'manual_with_fx_fallback'}
              onChange={(e) => {
                setConfigDraft((prev) => ({
                  ...prev,
                  pricingMode: e.target.value as GlobalPricingMode,
                }));
                setConfigDirty(true);
              }}
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white font-medium text-[#111111]"
            >
              <option value="manual_with_fx_fallback">
                Manual first + FX fallback if empty (Recommended)
              </option>
              <option value="manual_only">
                Manual prices only (mark unpriced products unavailable)
              </option>
            </select>
            <p className="text-[11px] text-[#777777] mt-1">
              Manual prices ALWAYS override exchange-rate calculations.
            </p>
          </div>

          <div className="flex flex-col justify-between bg-[#FAF9F6] border border-[#E3DDD2] rounded-lg p-3">
            <label className="inline-flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={configDraft.autoDetectCountry ?? true}
                onChange={(e) => {
                  setConfigDraft((prev) => ({
                    ...prev,
                    autoDetectCountry: e.target.checked,
                  }));
                  setConfigDirty(true);
                }}
                className="w-4 h-4 mt-0.5 accent-[#111111]"
              />
              <div>
                <span className="font-semibold text-[#111111] block">
                  Auto-Detect Visitor Country
                </span>
                <span className="text-[11px] text-[#666666]">
                  Detects US, UK, CA, AU, AE, or IN on first visit without overriding manual selection.
                </span>
              </div>
            </label>
          </div>
        </div>
      </div>

      {/* Country & Currency Selector Tabs */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Select country market">
            {ALLOWED_COUNTRY_CODES.map((code) => {
              const meta = COUNTRY_META[code];
              const mConfig = configDraft.markets[code];
              const active = selectedCountry === code;
              const marketDisabled = code !== 'IN' && (!configDraft.internationalEnabled || !mConfig.enabled);
              return (
                <button
                  key={code}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedCountry(code);
                    setSelectedRowIds(new Set());
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors inline-flex items-center gap-2 ${
                    active
                      ? 'bg-[#111111] text-[#F4F1EA] border-[#111111]'
                      : 'bg-[#FAF9F6] text-[#222222] border-[#D4CEC2] hover:border-[#111111]'
                  }`}
                >
                  <span>{meta.flag}</span>
                  <span>{meta.name}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      active ? 'text-[#B5A58D]' : 'text-[#666666]'
                    }`}
                  >
                    {meta.currency}
                  </span>
                  {marketDisabled && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#9E2A2B]">
                      OFF
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Market status summary */}
          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span className="px-2.5 py-1 rounded-md bg-[#DCFCE7] text-[#166534] font-medium">
              {marketStats.manualCount} Manual
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#FEF3C7] text-[#92400E] font-medium">
              {marketStats.fallbackCount} FX Fallback
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#F3F4F6] text-[#4B5563] font-medium">
              {marketStats.disabledCount} Unavailable
            </span>
          </div>
        </div>

        {/* Storefront Live Preview Strip (collapsible) */}
        {previewOpen && (
          <div className="border-t border-[#EAE6DE] pt-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-[#111111]">
                Live Storefront Price Preview — {activeMeta.flag} {activeMeta.name} ({activeMeta.currency})
              </p>
              <button
                type="button"
                onClick={() => setPreviewProductId(null)}
                className="text-[11px] text-[#666666] underline underline-offset-4"
              >
                {previewProductId ? 'Show top 4 products' : `Showing ${previewItems.length} product(s)`}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {previewItems.map((prod) => {
                const resolved = resolveProductMarketPrice(prod, selectedCountry, configDraft);
                return (
                  <div
                    key={prod.id}
                    className="border border-[#DDD7CB] bg-[#F4F1EA] p-3 flex gap-3 items-center"
                  >
                    <div className="w-14 h-16 bg-[#EAE5DB] shrink-0 overflow-hidden">
                      <SafeImage
                        src={prod.images[0] || ''}
                        alt={prod.name}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold text-[#111111] truncate">{prod.name}</p>
                      {resolved.availableInMarket ? (
                        <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
                          <span className="text-sm font-semibold text-[#111111]">
                            {formatCurrencyPrice(resolved.effectivePrice, resolved.currency)}
                          </span>
                          {resolved.compareAtPrice && (
                            <span className="text-[11px] text-[#777777] line-through">
                              {formatCurrencyPrice(resolved.compareAtPrice, resolved.currency)}
                            </span>
                          )}
                          {resolved.discountPercent > 0 && (
                            <span className="text-[10px] font-semibold text-[#6F4E37]">
                              −{resolved.discountPercent}%
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] font-medium text-[#9E2A2B]">
                          Unavailable in {activeMeta.name}
                        </p>
                      )}
                      <p className="text-[10px] text-[#666666]">
                        {resolved.hasManualPrice ? 'Manual Country Price' : 'FX Fallback from INR'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bulk Update & Copy From Country Toolbars */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Bulk Update Pricing */}
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#111111] inline-flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" />
              Bulk Update Pricing ({activeMeta.name} · {activeMeta.currency})
            </h2>
            <span className="text-[11px] text-[#666666]">
              Target:{' '}
              {selectedRowIds.size > 0
                ? `${selectedRowIds.size} selected`
                : `All ${filteredProducts.length} shown`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk pricing operation"
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value as BulkActionType)}
              className="flex-1 min-w-[200px] h-9 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-xs"
            >
              <option value="pct_increase">Increase Regular &amp; Sale by %</option>
              <option value="pct_decrease">Decrease Regular &amp; Sale by %</option>
              <option value="fixed_increase">
                Increase by fixed amount ({activeMeta.symbol.trim()})
              </option>
              <option value="fixed_decrease">
                Decrease by fixed amount ({activeMeta.symbol.trim()})
              </option>
              {!isIndia && (
                <>
                  <option value="fx_fill_empty">
                    Calculate via FX from INR (empty rows only)
                  </option>
                  <option value="fx_overwrite">
                    Calculate via FX from INR (overwrite manual)
                  </option>
                </>
              )}
              <option value="enable_market">Enable in {activeMeta.name}</option>
              <option value="disable_market">Disable in {activeMeta.name}</option>
            </select>
            {['pct_increase', 'pct_decrease', 'fixed_increase', 'fixed_decrease'].includes(
              bulkAction,
            ) && (
              <input
                type="number"
                min={0.01}
                step="any"
                value={bulkValue}
                onChange={(e) => setBulkValue(e.target.value)}
                aria-label="Bulk adjustment value"
                className="w-24 h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs tabular-nums"
              />
            )}
            <button
              type="button"
              onClick={handleBulkApply}
              className="h-9 px-3.5 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold hover:bg-[#2a2a2a] whitespace-nowrap"
            >
              Apply Bulk
            </button>
          </div>
        </div>

        {/* Copy Pricing From Another Country */}
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#111111] inline-flex items-center gap-1.5">
              <Copy className="w-3.5 h-3.5" />
              Copy Pricing Into {activeMeta.name} ({activeMeta.currency})
            </h2>
            <span className="text-[11px] text-[#666666]">Protects manual prices by default</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Source country to copy pricing from"
              value={copySourceCountry}
              onChange={(e) => setCopySourceCountry(e.target.value as CountryCode)}
              className="h-9 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-xs"
            >
              {ALLOWED_COUNTRY_CODES.filter((c) => c !== selectedCountry).map((c) => (
                <option key={c} value={c}>
                  From {COUNTRY_META[c].flag} {COUNTRY_META[c].name} ({COUNTRY_META[c].currency})
                </option>
              ))}
            </select>
            <select
              aria-label="Copy conversion mode"
              value={copyScaleByFx ? 'fx' : 'exact'}
              onChange={(e) => setCopyScaleByFx(e.target.value === 'fx')}
              className="h-9 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-xs"
            >
              <option value="fx">Convert via exchange rate + rounding</option>
              <option value="exact">Copy exact numeric values (1:1)</option>
            </select>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#333333] cursor-pointer px-1">
              <input
                type="checkbox"
                checked={copyOverwriteExisting}
                onChange={(e) => setCopyOverwriteExisting(e.target.checked)}
                className="accent-[#111111]"
              />
              Overwrite existing
            </label>
            <button
              type="button"
              onClick={handleCopyFromCountry}
              className="h-9 px-3.5 rounded-lg border border-[#111111] bg-white text-[#111111] text-xs font-semibold hover:bg-[#111111] hover:text-[#F4F1EA] transition-colors whitespace-nowrap"
            >
              Copy Prices
            </button>
          </div>
        </div>
      </div>

      {/* Product-Wise Pricing Matrix */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="p-3.5 border-b border-[#EAE6DE] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'manual', label: 'Manual Priced' },
                { id: 'fallback', label: 'FX Fallback' },
                { id: 'disabled', label: 'Disabled' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  filterMode === tab.id
                    ? 'bg-[#EFECE4] text-[#111111]'
                    : 'text-[#666666] hover:bg-[#FAF9F6]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter products by name, SKU, or collection..."
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#DDD7CB] bg-[#FAF9F6] text-xs outline-none focus:border-[#111111]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[#EAE6DE] bg-[#FAF9F6] text-[#666666] font-medium">
                <th className="py-3 px-3 w-9">
                  <input
                    type="checkbox"
                    aria-label="Select all visible products"
                    checked={
                      filteredProducts.length > 0 &&
                      filteredProducts.every((p) => selectedRowIds.has(p.id))
                    }
                    onChange={toggleAllVisible}
                    className="accent-[#111111]"
                  />
                </th>
                <th className="py-3 px-3">Product</th>
                <th className="py-3 px-2.5 text-center">Available</th>
                <th className="py-3 px-2.5">Regular ({activeMeta.symbol.trim()})</th>
                <th className="py-3 px-2.5">Sale ({activeMeta.symbol.trim()})</th>
                <th className="py-3 px-2.5">Compare-at ({activeMeta.symbol.trim()})</th>
                <th className="py-3 px-2.5">Discount</th>
                <th className="py-3 px-2.5">Source</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#666666]">
                    No products match this filter.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const rule = product.countryPricing?.[selectedCountry];
                  const resolved = resolveProductMarketPrice(product, selectedCountry, configDraft);
                  const regVal = isIndia ? product.regularPrice : rule?.regularPrice || 0;
                  const saleVal = isIndia ? product.salePrice : rule?.salePrice;
                  const compVal = isIndia ? product.compareAtPrice : rule?.compareAtPrice;
                  const rowEnabled = rule ? rule.enabled !== false : true;
                  const isDirty = dirtyProductIds.has(product.id);
                  const fxPlaceholder = isIndia
                    ? ''
                    : String(
                        convertInrAmount(product.regularPrice, activeMeta.currency, configDraft, {
                          applyPsychologicalRounding: true,
                        }),
                      );

                  return (
                    <tr
                      key={product.id}
                      className={`border-b border-[#F0ECE4] ${
                        isDirty ? 'bg-[#FFFDF6]' : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${product.name}`}
                          checked={selectedRowIds.has(product.id)}
                          onChange={(e) => {
                            setSelectedRowIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(product.id);
                              else next.delete(product.id);
                              return next;
                            });
                          }}
                          className="accent-[#111111]"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5 min-w-[200px]">
                          <div className="w-9 h-10 rounded border border-[#E3DDD2] bg-[#EAE5DB] overflow-hidden shrink-0">
                            <SafeImage
                              src={product.images[0] || ''}
                              alt={product.name}
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onEditProduct?.(product)}
                              className="font-semibold text-[#111111] hover:underline text-left truncate block max-w-[210px]"
                            >
                              {product.name}
                            </button>
                            <p className="text-[10px] text-[#777777] font-mono">
                              {product.sku} · Base {formatCurrencyPrice(product.salePrice || product.regularPrice, 'INR')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Enable ${product.name} in ${activeMeta.name}`}
                          checked={rowEnabled}
                          onChange={(e) =>
                            updateRowField(product, selectedCountry, { enabled: e.target.checked })
                          }
                          className="w-4 h-4 accent-[#111111]"
                        />
                      </td>
                      <td className="py-3 px-2.5">
                        <input
                          type="number"
                          min={0}
                          step={isIndia ? '1' : '0.01'}
                          value={formatInputNum(regVal, isIndia)}
                          placeholder={fxPlaceholder ? `FX ~${fxPlaceholder}` : '0'}
                          aria-label={`Regular price for ${product.name} in ${activeMeta.currency}`}
                          onChange={(e) =>
                            updateRowField(product, selectedCountry, {
                              regularPrice: parseOptionalPositiveNumber(e.target.value) ?? 0,
                            })
                          }
                          className="w-28 h-8 px-2 rounded border border-[#D4CEC2] bg-white focus:border-[#111111] outline-none"
                        />
                      </td>
                      <td className="py-3 px-2.5">
                        <input
                          type="number"
                          min={0}
                          step={isIndia ? '1' : '0.01'}
                          value={formatInputNum(saleVal, isIndia)}
                          placeholder="Optional"
                          aria-label={`Sale price for ${product.name} in ${activeMeta.currency}`}
                          onChange={(e) =>
                            updateRowField(product, selectedCountry, {
                              salePrice: parseOptionalPositiveNumber(e.target.value),
                            })
                          }
                          className="w-24 h-8 px-2 rounded border border-[#D4CEC2] bg-white focus:border-[#111111] outline-none"
                        />
                      </td>
                      <td className="py-3 px-2.5">
                        <input
                          type="number"
                          min={0}
                          step={isIndia ? '1' : '0.01'}
                          value={formatInputNum(compVal, isIndia)}
                          placeholder="Optional"
                          aria-label={`Compare-at price for ${product.name} in ${activeMeta.currency}`}
                          onChange={(e) =>
                            updateRowField(product, selectedCountry, {
                              compareAtPrice: parseOptionalPositiveNumber(e.target.value),
                            })
                          }
                          className="w-24 h-8 px-2 rounded border border-[#D4CEC2] bg-white focus:border-[#111111] outline-none"
                        />
                      </td>
                      <td className="py-3 px-2.5 font-medium text-[#6F4E37]">
                        {resolved.discountPercent > 0 ? `−${resolved.discountPercent}%` : '—'}
                      </td>
                      <td className="py-3 px-2.5">
                        {!rowEnabled || !resolved.availableInMarket ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#FEE2E2] text-[#9E2A2B] text-[10px] font-medium">
                            Disabled
                          </span>
                        ) : resolved.hasManualPrice ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#DCFCE7] text-[#166534] text-[10px] font-medium">
                            <Check className="w-3 h-3" />
                            Manual
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-medium">
                            FX (~{formatCurrencyPrice(resolved.effectivePrice, activeMeta.currency)})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!isIndia && (
                            <button
                              type="button"
                              title="Suggest price from INR using exchange rate"
                              onClick={() => {
                                const sugReg = convertInrAmount(
                                  product.regularPrice,
                                  activeMeta.currency,
                                  configDraft,
                                  { applyPsychologicalRounding: true },
                                );
                                const sugSale =
                                  product.salePrice &&
                                  product.salePrice > 0 &&
                                  product.salePrice < product.regularPrice
                                    ? convertInrAmount(
                                        product.salePrice,
                                        activeMeta.currency,
                                        configDraft,
                                        { applyPsychologicalRounding: true },
                                      )
                                    : null;
                                updateRowField(product, selectedCountry, {
                                  regularPrice: sugReg,
                                  salePrice: sugSale,
                                });
                              }}
                              className="h-7 px-2 rounded border border-[#D4CEC2] bg-white hover:bg-[#EFECE4] text-[10px] font-medium inline-flex items-center gap-1"
                            >
                              <Sparkles className="w-3 h-3" />
                              FX
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewProductId(product.id);
                              setPreviewOpen(true);
                            }}
                            className="h-7 px-2 rounded border border-[#D4CEC2] bg-white hover:bg-[#EFECE4] text-[10px] font-medium"
                          >
                            Preview
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
