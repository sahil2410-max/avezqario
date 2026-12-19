import { Heart } from 'lucide-react';
import type { CountryCode, GlobalSellingConfig, Product } from '../types';
import { getTotalStock } from '../utils/commerce';
import {
  COUNTRY_META,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  resolveProductMarketPrice,
} from '../utils/globalSelling';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  selectedCountry?: CountryCode;
  globalConfig?: GlobalSellingConfig;
  formatPrice?: (inrAmount: number) => string;
  onSelect: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
}

export function ProductCard({
  product,
  isWishlisted,
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onSelect,
  onToggleWishlist,
}: ProductCardProps) {
  const resolved = resolveProductMarketPrice(product, selectedCountry, globalConfig);
  const marketMeta = COUNTRY_META[resolved.countryCode] || COUNTRY_META.IN;
  const outOfStock = !product.available || getTotalStock(product) === 0;
  const marketUnavailable = !resolved.availableInMarket;
  const soldOutOrUnavailable = outOfStock || marketUnavailable;
  const secondaryImage = product.images[1];

  const badgeLabel = outOfStock
    ? 'SOLD OUT'
    : marketUnavailable
      ? `UNAVAILABLE IN ${resolved.countryCode}`
      : resolved.discountPercent > 0
        ? `−${resolved.discountPercent}%`
        : null;

  const displayEffective = resolved.priceConfigured
    ? formatCurrencyPrice(resolved.effectivePrice, resolved.currency)
    : `Unavailable in ${marketMeta.name}`;

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#EAE5DB]">
        <button
          type="button"
          onClick={() => onSelect(product)}
          aria-label={`View ${product.name}`}
          className="block w-full h-full text-left"
        >
          <SafeImage
            src={product.images[0] || ''}
            alt={`${product.name} editorial view`}
            fallbackTitle={product.sku}
            className={`w-full h-full object-cover object-top transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] ${
              secondaryImage ? 'group-hover:opacity-0' : ''
            }`}
          />
          {secondaryImage && (
            <SafeImage
              src={secondaryImage}
              alt={`${product.name} alternate angle`}
              fallbackTitle={product.sku}
              className="absolute inset-0 w-full h-full object-cover object-top opacity-0 transition-opacity duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100"
            />
          )}
        </button>

        {/* Minimal wishlist toggle icon */}
        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Add ${product.name} to wishlist`
          }
          className="absolute top-3 right-3 w-9 h-9 flex items-center justify-center bg-[#F4F1EA]/90 backdrop-blur-sm text-[#111111] hover:bg-[#111111] hover:text-[#F4F1EA] transition-colors"
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>

        {/* Subtle luxury hover quick-view strip */}
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="hidden sm:flex absolute inset-x-0 bottom-0 h-11 bg-[#F4F1EA]/95 backdrop-blur-sm border-t border-[#DDD7CB] items-center justify-between px-4 text-[11px] font-semibold tracking-[0.14em] text-[#111111] translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        >
          <span>
            {outOfStock
              ? 'VIEW ARCHIVE'
              : marketUnavailable
                ? 'VIEW DETAILS'
                : 'QUICK VIEW'}
          </span>
          <span className="tabular-nums text-[#555555] font-normal">
            {outOfStock
              ? 'Sold out'
              : marketUnavailable
                ? `Unavailable in ${resolved.countryCode}`
                : displayEffective}
          </span>
        </button>

        {/* Subtle single badge only when discounted, sold out, or unavailable in market */}
        {badgeLabel && (
          <div className="pointer-events-none absolute top-3 left-3 bg-[#111111]/85 text-[#F4F1EA] px-2.5 py-1 text-[10px] font-medium tracking-[0.1em]">
            {badgeLabel}
          </div>
        )}
      </div>

      {/* Uniform unboxed metadata hierarchy */}
      <div className="pt-4 flex flex-col gap-1 flex-1">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#777777] tracking-[0.02em]">
          <span>
            {product.categoryName}
            {product.gsm ? ` · ${product.gsm}` : ''}
          </span>
          {product.colors.length > 1 && <span>{product.colors.length} tones</span>}
        </div>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className="text-left text-[15px] font-semibold text-[#111111] hover:text-[#666666] transition-colors leading-snug tracking-[-0.01em]"
        >
          {product.name}
        </button>

        <div className="mt-auto pt-1 flex items-baseline gap-2.5 tabular-nums text-sm">
          {resolved.priceConfigured ? (
            <>
              <span className={`font-semibold ${soldOutOrUnavailable ? 'text-[#666666]' : 'text-[#111111]'}`}>
                {displayEffective}
              </span>
              {resolved.compareAtPrice !== null && resolved.discountPercent > 0 && (
                <span className="text-[#777777] line-through text-xs">
                  {formatCurrencyPrice(resolved.compareAtPrice, resolved.currency)}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs font-medium text-[#777777]">
              Unavailable in {marketMeta.name}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
