import { Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import type { CartItem, CountryCode, GlobalSellingConfig, Product, SizeCode } from '../types';
import { formatINR, isSizeInStock } from '../utils/commerce';
import {
  calculateOrderBreakdown,
  convertInrAmount,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  resolveProductMarketPrice,
} from '../utils/globalSelling';
import { SafeImage } from './SafeImage';

interface CartPageViewProps {
  items: CartItem[];
  products: Product[];
  selectedCountry?: CountryCode;
  globalConfig?: GlobalSellingConfig;
  onUpdateQuantity: (itemId: string, quantity: number) => void;
  onChangeVariant: (itemId: string, nextSize: SizeCode, nextColor: string) => void;
  onRemoveItem: (itemId: string) => void;
  onContinueShopping: () => void;
  onProceedToCheckout: () => void;
}

export function CartPageView({
  items,
  products,
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onUpdateQuantity,
  onChangeVariant,
  onRemoveItem,
  onContinueShopping,
  onProceedToCheckout,
}: CartPageViewProps) {
  const breakdown = calculateOrderBreakdown({
    items,
    products,
    countryCode: selectedCountry,
    config: globalConfig,
  });
  const threshold = breakdown.freeShippingThresholdLocal || 1;
  const progress = Math.min(100, (breakdown.subtotal / threshold) * 100);
  const fmt = (val: number) => formatCurrencyPrice(val, breakdown.currency);
  const unavailableItems = items.filter((item) => {
    const product = products.find((p) => p.id === item.productId);
    if (!product) return false;
    const resolved = resolveProductMarketPrice(product, breakdown.countryCode, globalConfig);
    return !resolved.availableInMarket || !resolved.priceConfigured;
  });

  return (
    <section className="max-w-[1280px] mx-auto px-6 md:px-10 py-14 md:py-20">
      <div className="pb-8 border-b border-[#DDD7CB] mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.16em] uppercase text-[#777777] mb-2">
            AVEZQARIO Bag · {breakdown.countryName} ({breakdown.currency})
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold text-[#111111] tabular-nums">
            Shopping Bag ({breakdown.itemCount})
          </h1>
        </div>
        <button
          type="button"
          onClick={onContinueShopping}
          className="text-xs font-semibold uppercase tracking-[0.14em] underline underline-offset-4 text-[#111111] hover:text-[#666666]"
        >
          Continue Shopping
        </button>
      </div>

      {items.length === 0 ? (
        <div className="border border-[#DDD7CB] bg-[#EBE6DC]/45 py-20 px-6 text-center max-w-2xl mx-auto">
          <ShoppingBag className="w-10 h-10 text-[#B5A58D] mx-auto mb-4 stroke-[1.5]" />
          <h2 className="font-display text-2xl font-semibold text-[#111111] mb-2">
            Your shopping bag is empty
          </h2>
          <p className="text-sm text-[#555555] max-w-sm mx-auto mb-7 leading-relaxed">
            Explore our 280 GSM oversized tees, printed editions, and 460 GSM washed French terry
            hoodies.
          </p>
          <button
            type="button"
            onClick={onContinueShopping}
            className="px-8 py-3.5 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] hover:bg-[#2a2a2a] transition-colors"
          >
            EXPLORE CATALOG
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Bag Line Items */}
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-[#EBE6DC] border border-[#DDD7CB] p-4">
              <p className="text-xs text-[#222222] mb-2 tabular-nums">
                {breakdown.remainingForFreeShippingLocal > 0
                  ? `Add ${fmt(breakdown.remainingForFreeShippingLocal)} more to unlock complimentary ${
                      breakdown.isInternational ? `${breakdown.countryName} express` : 'Pan-India express'
                    } shipping.`
                  : `Complimentary ${
                      breakdown.isInternational ? `${breakdown.countryName} express` : 'Pan-India express'
                    } shipping is active on your bag.`}
              </p>
              <div className="w-full h-1 bg-[#D2CABD] overflow-hidden">
                <div
                  className="h-full bg-[#111111] transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <ul className="divide-y divide-[#DDD7CB] border-y border-[#DDD7CB]">
              {items.map((item) => {
                const product = products.find((p) => p.id === item.productId);
                const resolved = product
                  ? resolveProductMarketPrice(product, breakdown.countryCode, globalConfig)
                  : null;
                const unitDisplay = resolved
                  ? resolved.effectivePrice
                  : convertInrAmount(item.unitPrice, breakdown.currency, globalConfig);
                const itemUnavailable = resolved ? !resolved.availableInMarket || !resolved.priceConfigured : false;
                return (
                  <li key={item.id} className="py-6 flex flex-col sm:flex-row gap-5">
                    <div className="w-24 sm:w-28 aspect-[3/4] bg-[#EAE5DB] overflow-hidden shrink-0">
                      <SafeImage
                        src={item.image}
                        alt={item.productName}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="flex-1 flex flex-col justify-between gap-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h2 className="font-display text-lg font-semibold text-[#111111]">
                            {item.productName}
                          </h2>
                          <p className="text-xs font-mono text-[#777777] mt-0.5">{item.sku}</p>
                          {itemUnavailable && (
                            <p className="text-xs font-medium text-[#9E2A2B] mt-1">
                              Unavailable in {breakdown.countryName}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${item.productName}`}
                          className="p-1.5 text-[#777777] hover:text-[#9E2A2B] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4">
                        {product ? (
                          <div className="flex flex-wrap gap-2">
                            <select
                              aria-label={`Size for ${item.productName}`}
                              value={item.size}
                              onChange={(e) =>
                                onChangeVariant(item.id, e.target.value as SizeCode, item.color)
                              }
                              className="h-9 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-xs text-[#111111]"
                            >
                              {product.sizes.map((sz) => (
                                <option
                                  key={sz}
                                  value={sz}
                                  disabled={!isSizeInStock(product, sz) && sz !== item.size}
                                >
                                  {sz}
                                  {!isSizeInStock(product, sz) ? ' (Out)' : ''}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label={`Color for ${item.productName}`}
                              value={item.color}
                              onChange={(e) => onChangeVariant(item.id, item.size, e.target.value)}
                              className="h-9 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-xs text-[#111111]"
                            >
                              {product.colors.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <p className="text-xs text-[#666666]">
                            {item.size} · {item.color}
                          </p>
                        )}

                        <div className="flex items-center gap-6">
                          <div className="flex items-center border border-[#CCC4B6] h-9">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
                              aria-label={`Decrease quantity for ${item.productName}`}
                              className="w-9 h-full flex items-center justify-center hover:bg-[#EAE5DB]"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-9 text-center text-xs font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                              aria-label={`Increase quantity for ${item.productName}`}
                              className="w-9 h-full flex items-center justify-center hover:bg-[#EAE5DB]"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-base font-semibold text-[#111111] tabular-nums min-w-[76px] text-right">
                            {itemUnavailable ? 'Unavailable' : fmt(unitDisplay * item.quantity)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Summary Card */}
          <aside className="lg:col-span-4 border border-[#DDD7CB] bg-[#EBE6DC] p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold text-[#111111] pb-3 border-b border-[#D2CABD]">
              Order Summary ({breakdown.currency})
            </h2>
            <div className="space-y-2.5 text-sm tabular-nums">
              <div className="flex justify-between text-[#555555]">
                <span>Subtotal</span>
                <span>{fmt(breakdown.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#555555]">
                <span>
                  {breakdown.isInternational
                    ? `Shipping (${breakdown.countryName})`
                    : 'Shipping'}
                </span>
                <span>
                  {breakdown.shippingFee === 0 ? 'Complimentary' : fmt(breakdown.shippingFee)}
                </span>
              </div>
              {breakdown.dutyAmount > 0 && (
                <div className="flex justify-between text-[#555555]">
                  <span>Import Duties ({breakdown.dutyMode})</span>
                  <span>{fmt(breakdown.dutyAmount)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-[#111111] pt-3 border-t border-[#D2CABD] text-base">
                <span>
                  {breakdown.isInternational
                    ? `Total (${breakdown.currency})`
                    : 'Total (Incl. GST)'}
                </span>
                <span>{fmt(breakdown.totalAmount)}</span>
              </div>
              {breakdown.isInternational && (
                <p className="text-[11px] text-[#666666]">
                  Base INR equivalent: {formatINR(breakdown.inrTotalAmount)} · Est. weight{' '}
                  {breakdown.totalWeightKg} kg
                </p>
              )}
            </div>

            {unavailableItems.length > 0 && (
              <p role="alert" className="text-xs text-[#9E2A2B] bg-[#FEF2F2] border border-[#F5C2C2] px-3 py-2">
                {unavailableItems[0].productName} is unavailable in {breakdown.countryName}. Remove it or change country to continue.
              </p>
            )}
            <button
              type="button"
              disabled={unavailableItems.length > 0}
              onClick={onProceedToCheckout}
              className="w-full h-12 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] hover:bg-[#2a2a2a] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {unavailableItems.length > 0 ? 'REMOVE UNAVAILABLE ITEMS' : 'PROCEED TO CHECKOUT'}
            </button>
            <p className="text-[11px] text-[#666666] leading-relaxed">
              {breakdown.isInternational
                ? `${breakdown.dutyDisclosureText} Dispatched from Surat, India.`
                : '7-day easy size exchange across India. Secured by verified INR checkout.'}
            </p>
          </aside>
        </div>
      )}
    </section>
  );
}
