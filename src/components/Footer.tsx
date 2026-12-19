import type { AppView, Category, CountryCode, GlobalSellingConfig, SiteSettings } from '../types';
import { DEFAULT_GLOBAL_SELLING_CONFIG, getMarketForCountry } from '../utils/globalSelling';
import { CountrySelector } from './CountrySelector';

interface FooterProps {
  siteSettings: SiteSettings;
  categories?: Category[];
  selectedCountry?: CountryCode;
  globalConfig?: GlobalSellingConfig;
  onSelectCountry?: (code: CountryCode) => void;
  onNavigate: (view: AppView, categoryId?: string) => void;
}

function isCustomizedSocialUrl(url: string | undefined, bareHosts: string[]): boolean {
  if (!url) return false;
  const trimmed = url.trim().replace(/\/+$/, '').toLowerCase();
  if (!trimmed || !trimmed.startsWith('http')) return false;
  return !bareHosts.includes(trimmed);
}

export function Footer({
  siteSettings,
  categories = [],
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onSelectCountry,
  onNavigate,
}: FooterProps) {
  const year = new Date().getFullYear();
  const market = getMarketForCountry(globalConfig, selectedCountry);
  const cleanWa = siteSettings.whatsappNumber.replace(/[^0-9]/g, '') || '919876543210';

  const hasCustomTwitter = isCustomizedSocialUrl(siteSettings.twitterUrl, [
    'https://x.com',
    'https://www.x.com',
    'https://twitter.com',
    'https://www.twitter.com',
  ]);
  const hasCustomYoutube = isCustomizedSocialUrl(siteSettings.youtubeUrl, [
    'https://youtube.com',
    'https://www.youtube.com',
  ]);

  const collectionLinks =
    categories.length > 0
      ? categories
      : [
          { id: 'cat-oversized', name: 'Oversized T-Shirts' },
          { id: 'cat-printed', name: 'Printed T-Shirts' },
          { id: 'cat-hoodies', name: 'Hoodies' },
        ];

  return (
    <footer className="bg-[#111111] text-[#F4F1EA] border-t border-[#262626]">
      <div className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-16 md:py-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-8">
          {/* Brand column */}
          <div className="space-y-4 lg:pr-4">
            <p className="font-display text-xl font-bold tracking-[0.18em]">AVEZQARIO</p>
            <p className="text-xs tracking-[0.12em] text-[#B5A58D]">
              {siteSettings.brandTagline}
            </p>
            <p className="text-sm text-[#B8B4AC] leading-relaxed max-w-xs">
              Independent Indian streetwear house crafting heavyweight combed cotton essentials in
              measured, limited drops.
            </p>
          </div>

          {/* Collections */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-[#B5A58D]">Collections</h3>
            <ul className="space-y-2.5 text-sm text-[#DDD7CB]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('shop', 'all')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Shop All
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('collections', 'all')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Curated Collections
                </button>
              </li>
              {collectionLinks.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate('shop', cat.id)}
                    className="hover:text-[#F4F1EA] transition-colors"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Client Care */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-[#B5A58D]">Client Care</h3>
            <ul className="space-y-2.5 text-sm text-[#DDD7CB]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  About
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Contact
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('faq')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  FAQ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('store-location')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Store Location
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('size-guide')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Size Guide
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Track Orders &amp; Account
                </button>
              </li>
            </ul>
          </div>

          {/* Policies */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-[#B5A58D]">Policies</h3>
            <ul className="space-y-2.5 text-sm text-[#DDD7CB]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('privacy-policy')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('refund-policy')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Refund Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('shipping-return')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Shipping &amp; Return
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('terms-and-conditions')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
          </div>

          {/* Connect & Region */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-[#B5A58D]">Connect</h3>
            <ul className="space-y-2.5 text-sm text-[#DDD7CB]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('blogs')}
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  Journal / Blogs
                </button>
              </li>
              <li>
                <a
                  href={`https://wa.me/${cleanWa}?text=Hi%20AVEZQARIO%2C%20I%20have%20a%20question%20about%20my%20order.`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#F4F1EA] transition-colors"
                >
                  WhatsApp Concierge
                </a>
              </li>
              {siteSettings.instagramUrl && (
                <li>
                  <a
                    href={siteSettings.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#F4F1EA] transition-colors"
                  >
                    Instagram ({siteSettings.instagramHandle || '@avezqario'})
                  </a>
                </li>
              )}
              {hasCustomTwitter && (
                <li>
                  <a
                    href={siteSettings.twitterUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#F4F1EA] transition-colors"
                  >
                    X / Twitter
                  </a>
                </li>
              )}
              {hasCustomYoutube && (
                <li>
                  <a
                    href={siteSettings.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#F4F1EA] transition-colors"
                  >
                    YouTube Lookbooks
                  </a>
                </li>
              )}
            </ul>
            {onSelectCountry ? (
              <CountrySelector
                variant="footer"
                selectedCountry={selectedCountry}
                globalConfig={globalConfig}
                onSelectCountry={onSelectCountry}
              />
            ) : (
              <p className="text-xs text-[#9E9A92] pt-3">
                {market.flag} {market.name} · {market.currency} ({market.symbol.trim()})
              </p>
            )}
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-[#262626] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#9E9A92]">
          <p>© {year} AVEZQARIO. Dispatched from Surat, Gujarat, India.</p>
          <p>
            {market.code === 'IN'
              ? '7-day easy size exchange (India) · Prices inclusive of GST'
              : `Shipping to India, US, UK, Canada, Australia & UAE · ${market.currency} pricing active`}
          </p>
        </div>
      </div>
    </footer>
  );
}
