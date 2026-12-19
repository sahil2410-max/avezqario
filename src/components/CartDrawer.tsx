import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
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

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  products: Product[];
  selectedCountry?: CountryCode;
  globalConfig?: GlobalSellingConfig;
  onClose: () => void;
  onUpdateQuantity: (itemId: string, quantity: number) => void;
  onChangeVariant: (itemId: string, nextSize: SizeCode, nextColor: string) => void;
  onRemoveItem: (itemId: string) => void;
  onContinueShopping: () => void;
  onProceedToCheckout: () => void;
  onOpenFullCart?: () => void;
}

export function CartDrawer({
  open,
  items,
  products,
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onClose,
  onUpdateQuantity,
  onChangeVariant,
  onRemoveItem,
  onContinueShopping,
  onProceedToCheckout,
  onOpenFullCart,
}: CartDrawerProps) {
  if (!open) return null;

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
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#F4F1EA] h-full flex flex-col border-l border-[#DDD7CB]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#DDD7CB] flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#111111] tabular-nums">
            Shopping Bag ({breakdown.itemCount})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-9 h-9 flex items-center justify-center text-[#111111] hover:bg-[#EAE5DB] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Free shipping indicator */}
        {items.length > 0 && (
          <div className="px-6 py-3.5 bg-[#EBE6DC] border-b border-[#DDD7CB]">
            <p className="text-xs text-[#222222] mb-2 tabular-nums">
              {breakdown.remainingForFreeShippingLocal > 0
                ? `Add ${fmt(breakdown.remainingForFreeShippingLocal)} more for complimentary ${
                    breakdown.isInternational ? `${breakdown.countryName} express` : 'Pan-India'
                  } shipping.`
                : `You unlocked complimentary ${
                    breakdown.isInternational ? `${breakdown.countryName} express` : 'Pan-India express'
                  } shipping.`}
            </p>
            <div className="w-full h-1 bg-[#D2CABD] overflow-hidden">
              <div
                className="h-full bg-[#111111] transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-[#B5A58D] mb-4 stroke-[1.5]" />
              <h3 className="text-lg font-semibold text-[#111111] mb-2">Your bag is empty</h3>
              <p className="text-sm text-[#555555] max-w-xs mb-6">
                Explore our heavyweight oversized tees, graphic prints, and French terry hoodies.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onContinueShopping();
                }}
                className="px-6 py-3 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.12em] hover:bg-[#2a2a2a] transition-colors"
              >
                CONTINUE SHOPPING
              </button>
            </div>
          ) : (
            <ul className="space-y-6">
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
                  <li
                    key={item.id}
                    className="flex gap-4 pb-6 border-b border-[#E5DFD4] last:border-b-0"
                  >
                    <div className="w-20 aspect-[3/4] bg-[#EAE5DB] shrink-0 overflow-hidden">
                      <SafeImage
                        src={item.image}
                        alt={item.productName}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#111111] leading-snug">
                            {item.productName}
                          </h3>
                          {itemUnavailable && (
                            <p className="text-[11px] font-medium text-[#9E2A2B] mt-0.5">
                              Unavailable in {breakdown.countryName}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${item.productName} from bag`}
                          className="text-[#777777] hover:text-[#9E2A2B] transition-colors p-1 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Variant selectors */}
                      {product ? (
                        <div className="flex flex-wrap gap-2">
                          <label className="sr-only" htmlFor={`size-${item.id}`}>
                            Size for {item.productName}
                          </label>
                          <select
                            id={`size-${item.id}`}
                            value={item.size}
                            onChange={(e) =>
                              onChangeVariant(item.id, e.target.value as SizeCode, item.color)
                            }
                            className="h-7 px-2 bg-[#F4F1EA] border border-[#CCC4B6] text-xs text-[#111111]"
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

                          <label className="sr-only" htmlFor={`color-${item.id}`}>
                            Color for {item.productName}
                          </label>
                          <select
                            id={`color-${item.id}`}
                            value={item.color}
                            onChange={(e) => onChangeVariant(item.id, item.size, e.target.value)}
                            className="h-7 px-2 bg-[#F4F1EA] border border-[#CCC4B6] text-xs text-[#111111] max-w-[140px]"
                          >
                            {product.colors.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <p className="text-xs text-[#777777]">
                          {item.size} · {item.color}
                        </p>
                      )}

                      <div className="mt-auto flex items-center justify-between pt-1">
                        <div className="flex items-center border border-[#CCC4B6] h-8">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
                            aria-label={`Decrease quantity for ${item.productName}`}
                            className="w-8 h-full flex items-center justify-center hover:bg-[#EAE5DB]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-7 text-center text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                            aria-label={`Increase quantity for ${item.productName}`}
                            className="w-8 h-full flex items-center justify-center hover:bg-[#EAE5DB]"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold text-[#111111] tabular-nums">
                          {itemUnavailable ? 'Unavailable' : fmt(unitDisplay * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="px-6 py-5 border-t border-[#DDD7CB] bg-[#F4F1EA] space-y-4">
            <div className="space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between text-[#555555]">
                <span>Subtotal ({breakdown.currency})</span>
                <span>{fmt(breakdown.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#555555]">
                <span>
                  {breakdown.isInternational ? `Shipping (${breakdown.countryName})` : 'Shipping'}
                </span>
                <span>
                  {breakdown.shippingFee === 0 ? 'Complimentary' : fmt(breakdown.shippingFee)}
                </span>
              </div>
              {breakdown.dutyAmount > 0 && (
                <div className="flex justify-between text-[#555555]">
                  <span>Estimated Duties ({breakdown.dutyMode})</span>
                  <span>{fmt(breakdown.dutyAmount)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-[#111111] pt-2 border-t border-[#DDD7CB] text-base">
                <span>Total</span>
                <span>{fmt(breakdown.totalAmount)}</span>
              </div>
              {breakdown.isInternational && (
                <p className="text-[11px] text-[#666666]">
                  Base store equivalent: {formatINR(breakdown.inrTotalAmount)} · {breakdown.dutyMode}{' '}
                  {breakdown.dutyMode === 'DDU' ? '(duties collected on delivery)' : '(duties included)'}
                </p>
              )}
            </div>

            <div className="space-y-2">
              {unavailableItems.length > 0 && (
                <p role="alert" className="text-xs text-[#9E2A2B] bg-[#FEF2F2] border border-[#F5C2C2] px-3 py-2">
                  {unavailableItems[0].productName} is unavailable in {breakdown.countryName}. Remove unavailable items or switch country.
                </p>
              )}
              <button
                type="button"
                disabled={unavailableItems.length > 0}
                onClick={() => {
                  onClose();
                  onProceedToCheckout();
                }}
                className="w-full h-12 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] hover:bg-[#2a2a2a] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {unavailableItems.length > 0 ? 'REMOVE UNAVAILABLE ITEMS' : 'PROCEED TO CHECKOUT'}
              </button>
              <div className="flex items-center gap-2">
                {onOpenFullCart && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFullCart();
                    }}
                    className="flex-1 h-10 border border-[#CCC4B6] text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors"
                  >
                    View Full Bag
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onContinueShopping();
                  }}
                  className="flex-1 h-10 text-xs font-medium text-[#555555] hover:text-[#111111] transition-colors"
                >
                  Continue Shopping
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
