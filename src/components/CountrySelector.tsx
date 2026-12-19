import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import type { CountryCode, GlobalSellingConfig } from '../types';
import { COUNTRY_META, getEnabledMarkets } from '../utils/globalSelling';

interface CountrySelectorProps {
  selectedCountry: CountryCode;
  globalConfig: GlobalSellingConfig;
  onSelectCountry: (code: CountryCode) => void;
  variant?: 'header' | 'drawer' | 'footer';
}

export function CountrySelector({
  selectedCountry,
  globalConfig,
  onSelectCountry,
  variant = 'header',
}: CountrySelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const enabledMarkets = getEnabledMarkets(globalConfig);
  const activeMarket =
    enabledMarkets.find((m) => m.code === selectedCountry) ||
    enabledMarkets[0] || {
      code: 'IN' as CountryCode,
      name: COUNTRY_META.IN.name,
      currency: COUNTRY_META.IN.currency,
      symbol: COUNTRY_META.IN.symbol,
      flag: COUNTRY_META.IN.flag,
    };

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  if (variant === 'footer') {
    return (
      <div className="pt-3 space-y-1.5">
        <label
          htmlFor="footer-country-select"
          className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B5A58D]"
        >
          Country / Currency
        </label>
        <div className="relative">
          <select
            id="footer-country-select"
            data-testid="footer-country-selector"
            value={activeMarket.code}
            onChange={(e) => onSelectCountry(e.target.value as CountryCode)}
            aria-label="Select shipping country and currency"
            className="w-full h-9 px-3 bg-[#1A1A1A] border border-[#333333] hover:border-[#B5A58D] text-xs text-[#F4F1EA] outline-none focus:border-[#F4F1EA] transition-colors cursor-pointer"
          >
            {enabledMarkets.map((market) => (
              <option key={market.code} value={market.code} className="bg-[#111111] text-[#F4F1EA]">
                {market.flag} {market.name} · {market.currency} ({market.symbol.trim()})
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  }

  if (variant === 'drawer') {
    return (
      <div className="pt-3 mt-2 border-t border-[#DDD7CB]">
        <div className="flex items-center justify-between px-1 pb-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#666666] inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" />
            Country / Currency
          </span>
          <span className="text-xs font-medium text-[#111111]">
            {activeMarket.flag} {activeMarket.name} ({activeMarket.currency})
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {enabledMarkets.map((market) => {
            const active = market.code === activeMarket.code;
            return (
              <button
                key={market.code}
                type="button"
                onClick={() => onSelectCountry(market.code)}
                className={`min-h-[40px] px-2.5 py-2 border text-left text-xs transition-colors flex items-center justify-between gap-1.5 ${
                  active
                    ? 'border-[#111111] bg-[#111111] text-[#F4F1EA]'
                    : 'border-[#DDD7CB] bg-[#F4F1EA] text-[#222222] hover:border-[#111111]'
                }`}
              >
                <span className="truncate">
                  {market.flag} {market.name}
                </span>
                <span className={`text-[10px] font-mono shrink-0 ${active ? 'text-[#B5A58D]' : 'text-[#666666]'}`}>
                  {market.currency}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[#666666] mt-2 px-1">
          Showing {activeMarket.name} pricing in {activeMarket.currency}. Availability &amp; shipping update automatically.
        </p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select shipping country and currency, current ${activeMarket.name} ${activeMarket.currency}`}
        data-testid="country-selector-trigger"
        className="h-9 sm:h-10 px-1.5 sm:px-2.5 border border-[#DDD7CB] bg-[#F4F1EA] hover:border-[#111111] text-xs font-medium text-[#111111] inline-flex items-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap"
      >
        <span aria-hidden="true" className="text-sm leading-none">
          {activeMarket.flag}
        </span>
        <span className="hidden xl:inline">{activeMarket.name}</span>
        <span className="hidden sm:inline xl:hidden font-semibold tracking-wide">{activeMarket.code}</span>
        <span className="text-[#666666] hidden sm:inline">·</span>
        <span className="font-mono text-[11px] text-[#333333]">{activeMarket.currency}</span>
        <ChevronDown
          className={`w-3 h-3 text-[#666666] transition-transform duration-200 ${
            open ? 'rotate-180 text-[#111111]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Shipping countries and currencies"
          className="absolute right-0 top-full mt-2 w-72 bg-[#F4F1EA] border border-[#DDD7CB] shadow-[0_16px_36px_rgba(17,17,17,0.14)] z-50"
        >
          <div className="px-4 py-2.5 border-b border-[#E5DFD4]">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#666666]">
              Shipping Country &amp; Currency
            </p>
          </div>
          <div className="py-1 max-h-80 overflow-y-auto">
            {enabledMarkets.map((market) => {
              const active = market.code === activeMarket.code;
              return (
                <button
                  key={market.code}
                  role="option"
                  aria-selected={active}
                  type="button"
                  data-testid={`country-option-${market.code}`}
                  onClick={() => {
                    onSelectCountry(market.code);
                    setOpen(false);
                  }}
                  className={`w-full px-4 py-2.5 text-left text-xs flex items-center justify-between gap-3 transition-colors ${
                    active
                      ? 'bg-[#111111] text-[#F4F1EA]'
                      : 'text-[#222222] hover:bg-[#EAE5DB]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span aria-hidden="true" className="text-base leading-none shrink-0">
                      {market.flag}
                    </span>
                    <span className="truncate font-medium">{market.name}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className={`font-mono text-[11px] ${active ? 'text-[#B5A58D]' : 'text-[#666666]'}`}>
                      {market.currency} ({market.symbol.trim()})
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-[#B5A58D]" />}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="px-4 py-2.5 border-t border-[#E5DFD4] bg-[#EBE6DC]/70">
            <p className="text-[11px] text-[#555555] leading-snug">
              Showing {activeMarket.name} pricing in {activeMarket.currency}. Availability &amp; shipping update automatically.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
