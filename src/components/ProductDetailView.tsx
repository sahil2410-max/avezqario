import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Heart, Minus, Plus, Ruler, Star } from 'lucide-react';
import type {
  CountryCode,
  CurrencyCode,
  GlobalSellingConfig,
  NavigationTarget,
  PdpFaqConfig,
  Product,
  ProductReview,
  SizeCode,
} from '../types';
import {
  getSizeStock,
  isSizeInStock,
} from '../utils/commerce';
import {
  COUNTRY_META,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  resolveProductMarketPrice,
} from '../utils/globalSelling';
import { computeReviewSummary } from '../utils/reviews';
import { ProductCard } from './ProductCard';
import { ProductReviewsSection } from './ProductReviewsSection';
import { PdpFaqAccordion } from './PdpFaqAccordion';
import { SafeImage } from './SafeImage';
import { SizeGuideModal } from './SizeGuideModal';

interface ProductDetailViewProps {
  product: Product;
  relatedProducts: Product[];
  reviews: ProductReview[];
  pdpFaqConfig: PdpFaqConfig;
  defaultReviewerName?: string;
  defaultReviewerEmail?: string;
  isWishlisted: boolean;
  wishlistIds: Set<string>;
  formatPrice?: (inrAmount: number) => string;
  selectedCountry?: CountryCode;
  currency?: CurrencyCode;
  globalConfig?: GlobalSellingConfig;
  onBack: () => void;
  onNavigateUrl?: (url: string, target?: NavigationTarget) => void;
  onAddToCart: (product: Product, size: SizeCode, color: string, quantity: number) => void;
  onBuyNow: (product: Product, size: SizeCode, color: string, quantity: number) => void;
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onSubmitReview: (payload: {
    productId: string;
    productName: string;
    rating: number;
    title: string;
    content: string;
    displayName: string;
    email: string;
    mediaUrls: string[];
    mediaTypes: ('image' | 'video')[];
  }) => Promise<void>;
  onMarkHelpfulReview: (reviewId: string) => Promise<void>;
}

export function ProductDetailView({
  product,
  relatedProducts,
  reviews,
  pdpFaqConfig,
  defaultReviewerName,
  defaultReviewerEmail,
  isWishlisted,
  wishlistIds,
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onBack,
  onNavigateUrl,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onSelectProduct,
  onSubmitReview,
  onMarkHelpfulReview,
}: ProductDetailViewProps) {
  const firstInStock = product.sizes.find((s) => isSizeInStock(product, s)) || null;
  const [activeImage, setActiveImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState<SizeCode | null>(firstInStock);
  const [selectedColor, setSelectedColor] = useState(product.colors[0] || '');
  const [quantity, setQuantity] = useState(1);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [sizeError, setSizeError] = useState('');

  useEffect(() => {
    const available = product.sizes.find((s) => isSizeInStock(product, s)) || null;
    setActiveImage(0);
    setSelectedSize(available);
    setSelectedColor(product.colors[0] || '');
    setQuantity(1);
    setSizeError('');
  }, [product]);

  const resolved = resolveProductMarketPrice(product, selectedCountry, globalConfig);
  const marketMeta = COUNTRY_META[resolved.countryCode] || COUNTRY_META.IN;
  const selectedStock = selectedSize ? getSizeStock(product, selectedSize) : 0;
  const canPurchaseInMarket = resolved.availableInMarket && resolved.priceConfigured;
  const reviewSummary = useMemo(() => computeReviewSummary(reviews), [reviews]);

  const scrollToReviews = () => {
    document.getElementById('customer-reviews')?.scrollIntoView({ behavior: 'smooth' });
  };

  const validateAndRun = (cb: (size: SizeCode) => void) => {
    if (!selectedSize || !isSizeInStock(product, selectedSize)) {
      setSizeError('Please select an available size before adding to your bag.');
      return;
    }
    if (quantity > selectedStock) {
      setSizeError(`Only ${selectedStock} left in size ${selectedSize}.`);
      return;
    }
    setSizeError('');
    cb(selectedSize);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-10 md:py-14">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#555555] hover:text-[#111111] transition-colors mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Catalog
      </button>

      {/* Main PDP Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left: Product Image Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[3/4] w-full overflow-hidden bg-[#EAE5DB]">
            <SafeImage
              src={product.images[activeImage] || product.images[0] || ''}
              alt={`${product.name} image ${activeImage + 1}`}
              loading="eager"
              fallbackTitle={product.sku}
              className="w-full h-full object-cover object-top"
            />
          </div>

          {product.images.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  aria-label={`View image ${idx + 1} of ${product.name}`}
                  className={`aspect-[3/4] overflow-hidden bg-[#EAE5DB] border-2 transition-colors ${
                    activeImage === idx ? 'border-[#111111]' : 'border-transparent hover:border-[#B5A58D]'
                  }`}
                >
                  <SafeImage
                    src={img}
                    alt={`${product.name} thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover object-top"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-6">
          <div className="space-y-2 border-b border-[#DDD7CB] pb-6">
            <p className="text-xs text-[#777777]">
              {product.categoryName} · SKU {product.sku}
              {product.isSample ? ' · Sample' : ''}
            </p>
            <h1 className="font-display text-3xl font-semibold text-[#111111] tracking-tight leading-tight">
              {product.name}
            </h1>
            <button
              type="button"
              onClick={scrollToReviews}
              className="inline-flex items-center gap-2 text-xs text-[#555555] hover:text-[#111111] transition-colors pt-0.5"
            >
              <span className="inline-flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`w-3.5 h-3.5 ${
                      star <= Math.round(reviewSummary.average)
                        ? 'text-[#EAB308] fill-[#EAB308]'
                        : 'text-[#D6A61C] fill-transparent'
                    }`}
                  />
                ))}
              </span>
              <span className="underline underline-offset-4">
                {reviewSummary.total > 0
                  ? `${reviewSummary.average.toFixed(1)} (${reviewSummary.total} ${
                      reviewSummary.total === 1 ? 'review' : 'reviews'
                    })`
                  : 'Write a review'}
              </span>
            </button>
            <div className="flex items-baseline gap-3 pt-1 tabular-nums">
              {resolved.priceConfigured ? (
                <>
                  <span className="text-2xl font-semibold text-[#111111]">
                    {formatCurrencyPrice(resolved.effectivePrice, resolved.currency)}
                  </span>
                  {resolved.compareAtPrice !== null && resolved.discountPercent > 0 && (
                    <>
                      <span className="text-base text-[#777777] line-through">
                        {formatCurrencyPrice(resolved.compareAtPrice, resolved.currency)}
                      </span>
                      <span className="text-xs font-semibold text-[#6F4E37]">
                        Save {resolved.discountPercent}%
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span className="text-base font-semibold text-[#9E2A2B]">
                  Unavailable in {marketMeta.name}
                </span>
              )}
            </div>
            <p className="text-xs text-[#777777]">
              {!canPurchaseInMarket
                ? `This piece is currently not available for delivery to ${marketMeta.name}. Switch country in the header to check other markets.`
                : resolved.countryCode === 'IN'
                  ? 'Inclusive of all taxes (GST).'
                  : resolved.hasManualPrice
                    ? `Country-specific pricing in ${resolved.currency} (${marketMeta.name}). Shipping & destination duties shown at checkout.`
                    : `Displayed in ${resolved.currency} (FX converted from INR). Shipping & destination duties shown at checkout.`}
            </p>
          </div>

          {/* Color Selector */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#111111]">
              Color: <span className="font-normal text-[#555555]">{selectedColor}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                  className={`px-4 py-2 text-xs font-medium border transition-colors ${
                    selectedColor === color
                      ? 'border-[#111111] bg-[#111111] text-[#F4F1EA]'
                      : 'border-[#CCC4B6] text-[#222222] hover:border-[#111111]'
                  }`}
                >
                  {color}
                </button>
              ))}
            </div>
          </div>

          {/* Size Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs font-semibold text-[#111111]">
                Size:{' '}
                <span className="font-normal text-[#555555]">
                  {selectedSize ? `${selectedSize} (${selectedStock} in stock)` : 'Select size'}
                </span>
              </p>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111111] underline underline-offset-4 hover:text-[#777777]"
              >
                <Ruler className="w-3.5 h-3.5" />
                Size Guide
              </button>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {product.sizes.map((size) => {
                const inStock = isSizeInStock(product, size);
                const isSelected = selectedSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    disabled={!inStock}
                    onClick={() => {
                      setSelectedSize(size);
                      setQuantity(1);
                      setSizeError('');
                    }}
                    aria-label={inStock ? `Select size ${size}` : `Size ${size} unavailable`}
                    className={`h-11 text-xs font-medium border transition-colors ${
                      !inStock
                        ? 'border-[#DDD7CB] text-[#A8A196] line-through bg-[#EBE6DC]/50 cursor-not-allowed'
                        : isSelected
                          ? 'border-[#111111] bg-[#111111] text-[#F4F1EA]'
                          : 'border-[#CCC4B6] text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
            {sizeError && (
              <p role="alert" className="text-xs text-[#9E2A2B]">
                {sizeError}
              </p>
            )}
          </div>

          {/* Quantity + CTAs */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-[#CCC4B6] h-12">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-11 h-full flex items-center justify-center hover:bg-[#EAE5DB] transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center text-sm font-medium tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, selectedStock), q + 1))}
                  aria-label="Increase quantity"
                  className="w-11 h-full flex items-center justify-center hover:bg-[#EAE5DB] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!selectedSize || selectedStock === 0 || !canPurchaseInMarket}
                onClick={() => validateAndRun((size) => onAddToCart(product, size, selectedColor, quantity))}
                className="flex-1 h-12 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] hover:bg-[#2a2a2a] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {!canPurchaseInMarket
                  ? `UNAVAILABLE IN ${resolved.countryCode}`
                  : selectedStock === 0
                    ? 'OUT OF STOCK'
                    : 'ADD TO BAG'}
              </button>

              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                className="w-12 h-12 border border-[#CCC4B6] flex items-center justify-center hover:border-[#111111] transition-colors"
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current text-[#111111]' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              disabled={!selectedSize || selectedStock === 0 || !canPurchaseInMarket}
              onClick={() => validateAndRun((size) => onBuyNow(product, size, selectedColor, quantity))}
              className="w-full h-12 border border-[#111111] text-[#111111] text-xs font-semibold tracking-[0.14em] hover:bg-[#111111] hover:text-[#F4F1EA] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {canPurchaseInMarket ? 'BUY NOW' : `UNAVAILABLE IN ${marketMeta.name.toUpperCase()}`}
            </button>
          </div>

          {/* Product FAQ / Details Accordion directly below Add to Bag & Wishlist */}
          <PdpFaqAccordion
            product={product}
            config={pdpFaqConfig}
            onNavigateLink={(href) => {
              if (href === '/size-guide') {
                setSizeGuideOpen(true);
                return;
              }
              if (onNavigateUrl) {
                onNavigateUrl(href, '_self');
              }
            }}
          />
        </div>
      </div>

      {/* Customer Reviews App */}
      <ProductReviewsSection
        product={product}
        reviews={reviews}
        defaultName={defaultReviewerName}
        defaultEmail={defaultReviewerEmail}
        onSubmitReview={onSubmitReview}
        onMarkHelpful={onMarkHelpfulReview}
      />

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-24 pt-12 border-t border-[#DDD7CB]">
          <h2 className="text-2xl font-semibold text-[#111111] tracking-tight mb-8">
            Pair With
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {relatedProducts.map((rel) => (
              <ProductCard
                key={rel.id}
                product={rel}
                isWishlisted={wishlistIds.has(rel.id)}
                selectedCountry={selectedCountry}
                globalConfig={globalConfig}
                onSelect={onSelectProduct}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        </section>
      )}

      <SizeGuideModal
        open={sizeGuideOpen}
        defaultCategory={product.categoryName}
        onClose={() => setSizeGuideOpen(false)}
      />
    </div>
  );
}
