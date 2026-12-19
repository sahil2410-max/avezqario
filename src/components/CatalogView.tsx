import { ArrowRight, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  SIZES,
  type Category,
  type CountryCode,
  type GlobalSellingConfig,
  type Product,
  type SizeCode,
  type SortOption,
} from '../types';
import { HOODIE_DARK_IMAGE, OVERSIZED_IMAGE, PRINTED_IMAGE } from '../data/seedCatalog';
import { filterAndSortProducts } from '../utils/commerce';
import {
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  getMarketForCountry,
  resolveProductMarketPrice,
} from '../utils/globalSelling';
import { ProductCard } from './ProductCard';
import { SafeImage } from './SafeImage';

interface CatalogViewProps {
  mode?: 'shop' | 'collections';
  products: Product[];
  categories: Category[];
  wishlistIds: Set<string>;
  selectedCountry?: CountryCode;
  globalConfig?: GlobalSellingConfig;
  search: string;
  selectedCategory: string;
  selectedSize: SizeCode | 'all';
  maxPrice: number | null;
  sortBy: SortOption;
  onSearchChange: (value: string) => void;
  onCategoryChange: (categoryId: string) => void;
  onSizeChange: (size: SizeCode | 'all') => void;
  onMaxPriceChange: (price: number | null) => void;
  onSortChange: (sort: SortOption) => void;
  onResetFilters: () => void;
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
}

export function CatalogView({
  mode = 'shop',
  products,
  categories,
  wishlistIds,
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  search,
  selectedCategory,
  selectedSize,
  maxPrice,
  sortBy,
  onSearchChange,
  onCategoryChange,
  onSizeChange,
  onMaxPriceChange,
  onSortChange,
  onResetFilters,
  onSelectProduct,
  onToggleWishlist,
}: CatalogViewProps) {
  const activeMarket = getMarketForCountry(globalConfig, selectedCountry);
  const currency = activeMarket.currency;

  const getProductPrice = (p: Product): number => {
    const resolved = resolveProductMarketPrice(p, activeMarket.code, globalConfig);
    return resolved.priceConfigured ? resolved.effectivePrice : 0;
  };

  const priceStep = currency === 'INR' ? 250 : currency === 'AED' ? 10 : 5;
  const maxCatalogPrice = products.reduce((max, p) => Math.max(max, getProductPrice(p)), 0);
  const minBound =
    currency === 'INR' ? 1000 : Math.max(priceStep, priceStep * 2);
  const defaultUpper = currency === 'INR' ? 6000 : currency === 'AED' ? 300 : 120;
  const maxBound = Math.max(
    defaultUpper,
    Math.ceil(Math.max(maxCatalogPrice, minBound) / priceStep) * priceStep,
  );
  const sliderValue =
    maxPrice === null ? maxBound : Math.min(maxBound, Math.max(minBound, maxPrice));

  const filtered = filterAndSortProducts(products, {
    search,
    categoryId: selectedCategory,
    size: selectedSize,
    maxPrice: maxPrice !== null && maxPrice < maxBound ? maxPrice : null,
    sort: sortBy,
    getProductPrice,
  });

  const activeCategoryName =
    selectedCategory === 'all'
      ? mode === 'collections'
        ? 'Curated Collections'
        : 'All Collections'
      : categories.find((c) => c.id === selectedCategory)?.name || 'Collection';

  const fallbackCollectionImages: Record<string, string> = {
    'cat-oversized': OVERSIZED_IMAGE,
    'cat-printed': PRINTED_IMAGE,
    'cat-hoodies': HOODIE_DARK_IMAGE,
  };

  const hasActiveFilters =
    search.trim().length > 0 ||
    selectedCategory !== 'all' ||
    selectedSize !== 'all' ||
    (maxPrice !== null && maxPrice < maxBound) ||
    sortBy !== 'featured';

  return (
    <section className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-12 md:py-16">
      {/* Page Heading */}
      <div className="pb-8 border-b border-[#DDD7CB] mb-8">
        <p className="text-xs text-[#777777] mb-2">
          AVEZQARIO {mode === 'collections' ? 'Collections' : 'Catalog'} · {filtered.length}{' '}
          {filtered.length === 1 ? 'piece' : 'pieces'} · {activeMarket.flag} {activeMarket.name} ({currency})
          {products.some((p) => p.isSample) ? ' · Includes sample catalog data' : ''}
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-semibold text-[#111111] tracking-tight">
          {activeCategoryName}
        </h1>
      </div>

      {/* Editorial Collection Cards on /collections */}
      {mode === 'collections' && categories.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-12">
          {categories.map((cat) => {
            const count = products.filter((p) => p.categoryId === cat.id).length;
            const img =
              cat.image ||
              fallbackCollectionImages[cat.id] ||
              products.find((p) => p.categoryId === cat.id)?.images[0] ||
              OVERSIZED_IMAGE;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategoryChange(active ? 'all' : cat.id)}
                className={`group relative aspect-[16/10] w-full overflow-hidden bg-[#EAE5DB] text-left border transition-colors ${
                  active ? 'border-[#111111] ring-2 ring-[#111111]' : 'border-[#DDD7CB]'
                }`}
              >
                <SafeImage
                  src={img}
                  alt={cat.name}
                  fallbackTitle={cat.name}
                  className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.04]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
                />
                <div className="absolute bottom-0 inset-x-0 p-5 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-[#DDD7CB] tabular-nums mb-1">
                      {count} {count === 1 ? 'piece' : 'pieces'}
                    </p>
                    <h2 className="font-display text-lg font-semibold text-[#F4F1EA]">
                      {cat.name}
                    </h2>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#F4F1EA] shrink-0 transition-transform group-hover:translate-x-1" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Category & Filter Controls */}
      <div className="space-y-5 mb-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Category filter">
            <button
              type="button"
              onClick={() => onCategoryChange('all')}
              className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCategory === 'all'
                  ? 'bg-[#111111] text-[#F4F1EA]'
                  : 'bg-[#EAE5DB] text-[#222222] hover:bg-[#DDD7CB]'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategoryChange(cat.id)}
                className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedCategory === cat.id
                    ? 'bg-[#111111] text-[#F4F1EA]'
                    : 'bg-[#EAE5DB] text-[#222222] hover:bg-[#DDD7CB]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="catalog-search" className="sr-only">
                Search products
              </label>
              <input
                id="catalog-search"
                type="search"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search tees, hoodies, SKU..."
                className="w-full h-10 pl-9 pr-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm text-[#111111] placeholder:text-[#777777] focus:border-[#111111] outline-none"
              />
            </div>

            <label htmlFor="catalog-sort" className="sr-only">
              Sort products
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-xs font-medium text-[#111111] focus:border-[#111111] outline-none"
            >
              <option value="featured">Featured</option>
              <option value="newest">New Arrivals</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Size & Price Row */}
        <div className="flex flex-wrap items-center justify-between gap-6 pt-4 border-t border-[#E5DFD4]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#777777] mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Size in stock:
            </span>
            <button
              type="button"
              onClick={() => onSizeChange('all')}
              className={`h-8 px-3 text-xs font-medium border transition-colors ${
                selectedSize === 'all'
                  ? 'border-[#111111] bg-[#111111] text-[#F4F1EA]'
                  : 'border-[#CCC4B6] text-[#222222] hover:border-[#111111]'
              }`}
            >
              All
            </button>
            {SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onSizeChange(sz)}
                className={`h-8 min-w-[40px] px-2.5 text-xs font-medium border transition-colors ${
                  selectedSize === sz
                    ? 'border-[#111111] bg-[#111111] text-[#F4F1EA]'
                    : 'border-[#CCC4B6] text-[#222222] hover:border-[#111111]'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4">
            <label htmlFor="price-range" className="text-xs text-[#555555] whitespace-nowrap tabular-nums">
              Max price:{' '}
              <span className="font-semibold text-[#111111]">
                {formatCurrencyPrice(sliderValue, currency)}
              </span>
            </label>
            <input
              id="price-range"
              type="range"
              min={minBound}
              max={maxBound}
              step={priceStep}
              value={sliderValue}
              onChange={(e) => {
                const next = Number(e.target.value);
                onMaxPriceChange(next >= maxBound ? null : next);
              }}
              className="w-36 accent-[#111111]"
            />
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#555555] hover:text-[#111111] whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Product Grid or Empty State */}
      {filtered.length === 0 ? (
        <div className="border border-[#DDD7CB] bg-[#EBE6DC]/50 py-20 px-6 text-center">
          <h2 className="text-xl font-semibold text-[#111111] mb-2">No pieces match those filters</h2>
          <p className="text-sm text-[#555555] mb-6">
            Try clearing your search query, increasing the max price, or selecting another size.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="px-6 py-3 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.12em] hover:bg-[#2a2a2a] transition-colors"
          >
            RESET FILTERS
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 lg:gap-x-8 gap-y-12">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlistIds.has(product.id)}
              selectedCountry={selectedCountry}
              globalConfig={globalConfig}
              onSelect={onSelectProduct}
              onToggleWishlist={onToggleWishlist}
            />
          ))}
        </div>
      )}
    </section>
  );
}
