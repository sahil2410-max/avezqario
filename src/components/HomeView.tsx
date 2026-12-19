import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import type { AppView, Category, CountryCode, GlobalSellingConfig, Product, SiteSettings } from '../types';
import { formatINR } from '../utils/commerce';
import {
  convertInrAmount,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  getMarketForCountry,
} from '../utils/globalSelling';
import {
  HERO_IMAGE,
  HOODIE_DARK_IMAGE,
  HOODIE_STONE_IMAGE,
  OVERSIZED_IMAGE,
  PRINTED_IMAGE,
  STORY_IMAGE,
} from '../data/seedCatalog';
import { ProductCard } from './ProductCard';
import { SafeImage } from './SafeImage';

interface HomeViewProps {
  products: Product[];
  categories: Category[];
  siteSettings: SiteSettings;
  wishlistIds: Set<string>;
  selectedCountry?: CountryCode;
  globalConfig?: GlobalSellingConfig;
  formatPrice?: (inrAmount: number) => string;
  onNavigate: (view: AppView, categoryId?: string) => void;
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onSubscribe: (email: string) => Promise<'created' | 'exists'>;
}

const GALLERY_ITEMS = [
  { src: HERO_IMAGE, label: 'Drop 01 · Architectural Drape' },
  { src: OVERSIZED_IMAGE, label: '280 GSM · Obsidian Core' },
  { src: PRINTED_IMAGE, label: 'Monolith Series · Cream' },
  { src: HOODIE_DARK_IMAGE, label: '460 GSM · Washed Terry' },
  { src: HOODIE_STONE_IMAGE, label: 'Sandstone Silhouette' },
  { src: STORY_IMAGE, label: 'Inside the Atelier' },
];

const MARQUEE_PHRASES = [
  '280 GSM COMBED COTTON',
  '460 GSM FRENCH TERRY',
  'ENGINEERED BOXY DRAPE',
  'SMALL-BATCH NUMBERED DROPS',
  'PAN-INDIA & GLOBAL DISPATCH',
  'BUILT DIFFERENT. WORN DIFFERENT.',
];

const EASE_LUXE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function HomeView({
  products,
  categories,
  siteSettings,
  wishlistIds,
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  formatPrice = formatINR,
  onNavigate,
  onSelectProduct,
  onToggleWishlist,
  onSubscribe,
}: HomeViewProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribedState, setSubscribedState] = useState<'none' | 'created' | 'exists'>('none');
  const [subscribeError, setSubscribeError] = useState('');

  const newArrivals = products.filter((p) => p.isNewArrival).slice(0, 3);
  const bestSellers = products.filter((p) => p.isBestSeller).slice(0, 3);
  const oversized = products.filter((p) => p.categoryId === 'cat-oversized').slice(0, 3);
  const printed = products.filter((p) => p.categoryId === 'cat-printed').slice(0, 3);
  const hoodies = products.filter((p) => p.categoryId === 'cat-hoodies').slice(0, 3);

  const categoryImages: Record<string, string> = {
    'cat-oversized': OVERSIZED_IMAGE,
    'cat-printed': PRINTED_IMAGE,
    'cat-hoodies': HOODIE_DARK_IMAGE,
  };

  const handleNewsletterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubscribeError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setSubscribeError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await onSubscribe(email.trim().toLowerCase());
      setSubscribedState(result);
      setEmail('');
    } catch (err) {
      setSubscribeError(err instanceof Error ? err.message : 'Unable to subscribe right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full">
      {/* 3. Full-screen Fashion Hero Banner */}
      <section className="relative w-full min-h-[82vh] md:min-h-[88vh] flex items-end overflow-hidden bg-[#111111]">
        <motion.div
          initial={{ scale: 1.045, opacity: 0.92 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.15, ease: EASE_LUXE }}
          className="absolute inset-0"
        >
          <SafeImage
            src={siteSettings.heroImage || HERO_IMAGE}
            alt="AVEZQARIO luxury streetwear campaign model in heavyweight black oversized tee"
            loading="eager"
            fallbackTitle="AVEZQARIO"
            className="w-full h-full object-cover object-[50%_20%]"
          />
        </motion.div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/32 to-black/15"
        />

        <div className="relative z-10 w-full max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 pb-14 md:pb-20 pt-24 flex flex-col md:flex-row md:items-end justify-between gap-10">
          <div>
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1, ease: EASE_LUXE }}
              className="text-[11px] tracking-[0.24em] text-[#D7CEBE] mb-4"
            >
              {siteSettings.heroEyebrow}
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2, ease: EASE_LUXE }}
              className="font-display text-[clamp(2.6rem,5.4vw,4.9rem)] font-bold text-[#F4F1EA] leading-[0.98] tracking-[-0.025em] max-w-3xl mb-5"
            >
              {siteSettings.heroHeadline}
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.34, ease: EASE_LUXE }}
              className="font-serif italic text-xl md:text-2xl text-[#E6E0D5] max-w-xl mb-9 leading-snug"
            >
              {siteSettings.heroSubtitle}
            </motion.p>
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.44, ease: EASE_LUXE }}
              onClick={() => onNavigate('shop', 'all')}
              className="group inline-flex items-center gap-3.5 px-8 py-4 bg-[#F4F1EA] text-[#111111] text-[11px] font-semibold tracking-[0.18em] hover:bg-[#B5A58D] transition-colors"
            >
              <span>{siteSettings.heroCtaLabel}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
            </motion.button>
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.6 }}
            className="hidden lg:flex flex-col items-end text-right text-[11px] tracking-[0.16em] text-[#CFC7B8] gap-1.5"
          >
            <span>{siteSettings.heroSeasonTop}</span>
            <span className="text-[#F4F1EA] font-medium">{siteSettings.heroSeasonBottom}</span>
          </motion.div>
        </div>
      </section>

      {/* Luxury Craftsmanship Ticker Ribbon */}
      <div
        aria-label="Brand craftsmanship highlights"
        className="marquee-wrapper bg-[#111111] text-[#D7CEBE] border-y border-[#242424] py-3.5 overflow-hidden select-none"
      >
        <div className="marquee-track">
          {[...(siteSettings.marqueePhrases.length ? siteSettings.marqueePhrases : MARQUEE_PHRASES), ...(siteSettings.marqueePhrases.length ? siteSettings.marqueePhrases : MARQUEE_PHRASES)].map((phrase, idx) => (
            <span
              key={`${phrase}-${idx}`}
              className="inline-flex items-center gap-8 px-6 text-[10px] sm:text-[11px] tracking-[0.22em] font-medium whitespace-nowrap"
            >
              <span>{phrase}</span>
              <span aria-hidden="true" className="w-1 h-1 rounded-full bg-[#B5A58D]" />
            </span>
          ))}
        </div>
      </div>

      {/* 4. Shop by Category */}
      <section className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-20 md:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs text-[#777777] mb-1.5">Curated silhouettes</p>
            <h2 className="text-2xl md:text-3xl font-semibold text-[#111111] tracking-tight">
              Shop by Category
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop', 'all')}
            className="text-sm font-medium text-[#111111] underline underline-offset-4 hover:text-[#777777] transition-colors self-start sm:self-auto"
          >
            View full catalog
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('shop', cat.id)}
              className="group relative aspect-[3/4] w-full overflow-hidden bg-[#EAE5DB] text-left"
            >
              <SafeImage
                src={cat.image || categoryImages[cat.id] || OVERSIZED_IMAGE}
                alt={cat.name}
                fallbackTitle={cat.name}
                className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.04]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
              />
              <div className="absolute bottom-0 inset-x-0 p-6 flex items-end justify-between gap-4">
                <div>
                  <h3 className="text-xl font-semibold text-[#F4F1EA]">{cat.name}</h3>
                  <p className="text-xs text-[#DDD7CB] mt-1 line-clamp-2 max-w-xs">
                    {cat.description}
                  </p>
                </div>
                <ArrowRight className="w-5 h-5 text-[#F4F1EA] shrink-0 transition-transform group-hover:translate-x-1" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 5. New Arrivals */}
      <section className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 pb-20 md:pb-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-10 border-b border-[#DDD7CB]">
          <div>
            <p className="text-xs text-[#777777] mb-1.5">Latest release · Sample catalog</p>
            <h2 className="text-2xl md:text-3xl font-semibold text-[#111111] tracking-tight">
              New Arrivals
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop', 'all')}
            className="text-sm font-medium text-[#111111] underline underline-offset-4 hover:text-[#777777] transition-colors self-start sm:self-auto"
          >
            Explore new drops
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {newArrivals.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlistIds.has(product.id)}
              selectedCountry={selectedCountry}
              globalConfig={globalConfig}
              formatPrice={formatPrice}
              onSelect={onSelectProduct}
              onToggleWishlist={onToggleWishlist}
            />
          ))}
        </div>
      </section>

      {/* 6. Best Sellers */}
      <section className="bg-[#EBE6DC] py-20 md:py-24">
        <div className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-10 border-b border-[#D2CABD]">
            <div>
              <p className="text-xs text-[#777777] mb-1.5">Most requested silhouettes</p>
              <h2 className="text-2xl md:text-3xl font-semibold text-[#111111] tracking-tight">
                Best Sellers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shop', 'all')}
              className="text-sm font-medium text-[#111111] underline underline-offset-4 hover:text-[#777777] transition-colors self-start sm:self-auto"
            >
              Shop all favorites
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {bestSellers.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlistIds.has(product.id)}
                formatPrice={formatPrice}
                onSelect={onSelectProduct}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 7. Brand Story / Editorial Banner */}
      <section className="bg-[#111111] text-[#F4F1EA]">
        <div className="max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-2 items-stretch">
          <div className="aspect-[16/10] lg:aspect-auto w-full overflow-hidden">
            <SafeImage
              src={STORY_IMAGE}
              alt="AVEZQARIO design studio with heavyweight cotton garments and fabric bolts"
              fallbackTitle="AVEZQARIO ATELIER"
              className="w-full h-full object-cover"
            />
          </div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.75, ease: EASE_LUXE }}
            className="px-6 md:px-12 lg:px-16 py-16 md:py-24 flex flex-col justify-center"
          >
            <p className="text-[11px] tracking-[0.22em] text-[#B5A58D] mb-4">
              {siteSettings.storyLabel}
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-semibold leading-[1.12] mb-5 max-w-lg">
              {siteSettings.storyHeadline}
            </h2>
            <p className="font-serif italic text-xl md:text-2xl text-[#DDD7CB] mb-6 max-w-lg leading-snug">
              “{siteSettings.storyQuote}”
            </p>
            <p className="text-sm md:text-[15px] text-[#BFB9AE] leading-relaxed mb-10 max-w-lg">
              {siteSettings.storyBody}
            </p>
            <div className="grid grid-cols-3 gap-6 pt-7 border-t border-[#2A2A2A] max-w-md tabular-nums">
              {siteSettings.storyStats.slice(0, 3).map((stat) => (
                <div key={stat.label}>
                  <p className="text-xl font-semibold text-[#F4F1EA]">{stat.value}</p>
                  <p className="text-xs text-[#A39E95] mt-1">{stat.label}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* 8. Featured Oversized Collection */}
      <section className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-20 md:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-10 border-b border-[#DDD7CB]">
          <div>
            <p className="text-xs text-[#777777] mb-1.5">Collection 01</p>
            <h2 className="text-2xl md:text-3xl font-semibold text-[#111111] tracking-tight">
              Oversized T-Shirts
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop', 'cat-oversized')}
            className="text-sm font-medium text-[#111111] underline underline-offset-4 hover:text-[#777777] transition-colors self-start sm:self-auto"
          >
            View oversized tees
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {oversized.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlistIds.has(product.id)}
              formatPrice={formatPrice}
              onSelect={onSelectProduct}
              onToggleWishlist={onToggleWishlist}
            />
          ))}
        </div>
      </section>

      {/* 9. Printed T-Shirt Collection */}
      <section className="bg-[#EBE6DC] py-20 md:py-24">
        <div className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-10 border-b border-[#D2CABD]">
            <div>
              <p className="text-xs text-[#777777] mb-1.5">Collection 02</p>
              <h2 className="text-2xl md:text-3xl font-semibold text-[#111111] tracking-tight">
                Printed T-Shirts
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shop', 'cat-printed')}
              className="text-sm font-medium text-[#111111] underline underline-offset-4 hover:text-[#777777] transition-colors self-start sm:self-auto"
            >
              View printed tees
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {printed.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlistIds.has(product.id)}
                formatPrice={formatPrice}
                onSelect={onSelectProduct}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 10. Hoodie Collection */}
      <section className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-20 md:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-10 border-b border-[#DDD7CB]">
          <div>
            <p className="text-xs text-[#777777] mb-1.5">Collection 03</p>
            <h2 className="text-2xl md:text-3xl font-semibold text-[#111111] tracking-tight">
              Heavyweight Hoodies
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop', 'cat-hoodies')}
            className="text-sm font-medium text-[#111111] underline underline-offset-4 hover:text-[#777777] transition-colors self-start sm:self-auto"
          >
            View hoodies
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {hoodies.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlistIds.has(product.id)}
              formatPrice={formatPrice}
              onSelect={onSelectProduct}
              onToggleWishlist={onToggleWishlist}
            />
          ))}
        </div>
      </section>

      {/* 11. Why Choose Avezqario */}
      <section className="border-y border-[#DDD7CB] bg-[#EBE6DC]/65">
        <div className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-20 md:py-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-14">
            <div>
              <p className="text-[11px] tracking-[0.2em] text-[#777777] mb-2">The Standard</p>
              <h2 className="text-2xl md:text-3xl font-semibold text-[#111111] tracking-tight">
                Why Choose AVEZQARIO
              </h2>
            </div>
            <p className="font-serif italic text-lg text-[#555555]">
              Built to outlast trends.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
            <div className="border-t border-[#111111] pt-6 space-y-3">
              <p className="font-mono text-xs text-[#777777] tabular-nums">01</p>
              <h3 className="text-lg font-semibold text-[#111111]">Heavyweight Fabric</h3>
              <p className="text-sm text-[#555555] leading-relaxed">
                Bio-washed combed cotton milled from 260 GSM to 460 GSM for lasting structure and soft
                skin feel.
              </p>
            </div>
            <div className="border-t border-[#111111] pt-6 space-y-3">
              <p className="font-mono text-xs text-[#777777] tabular-nums">02</p>
              <h3 className="text-lg font-semibold text-[#111111]">Tailored Boxy Fit</h3>
              <p className="text-sm text-[#555555] leading-relaxed">
                Engineered drop-shoulder patterns proportioned specifically for modern Indian
                streetwear styling.
              </p>
            </div>
            <div className="border-t border-[#111111] pt-6 space-y-3">
              <p className="font-mono text-xs text-[#777777] tabular-nums">03</p>
              <h3 className="text-lg font-semibold text-[#111111]">Limited Small Batches</h3>
              <p className="text-sm text-[#555555] leading-relaxed">
                Measured production runs keep quality tight and ensure every drop feels deliberate
                and rare.
              </p>
            </div>
            <div className="border-t border-[#111111] pt-6 space-y-3">
              <p className="font-mono text-xs text-[#777777] tabular-nums">04</p>
              <h3 className="text-lg font-semibold text-[#111111]">Pan-India &amp; Global Dispatch</h3>
              <p className="text-sm text-[#555555] leading-relaxed">
                {(() => {
                  const market = getMarketForCountry(globalConfig, selectedCountry);
                  const thresholdInr =
                    market.code === 'IN'
                      ? siteSettings.freeShippingThreshold || market.freeShippingThresholdInr || 2999
                      : market.freeShippingThresholdInr;
                  const thresholdFormatted = formatCurrencyPrice(
                    convertInrAmount(thresholdInr, market.currency, globalConfig, {
                      applyPsychologicalRounding: false,
                    }),
                    market.currency,
                  );
                  return market.code === 'IN'
                    ? `Tracked express delivery across India (free above ${thresholdFormatted}) and selected global destinations including the US, UK, Canada, Australia, and UAE.`
                    : `Tracked international air express to ${market.name}${thresholdInr > 0 ? ` (free above ${thresholdFormatted})` : ''} from Surat, India.`;
                })()}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 12. Instagram-Style Fashion Gallery */}
      <section className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-20 md:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs text-[#777777] mb-1.5">@avezqario</p>
            <h2 className="text-2xl md:text-3xl font-semibold text-[#111111] tracking-tight">
              Worn in the Wild
            </h2>
          </div>
          <a
            href="https://instagram.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-[#111111] underline underline-offset-4 hover:text-[#777777] transition-colors"
          >
            Follow on Instagram
          </a>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4">
          {GALLERY_ITEMS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate('shop', 'all')}
              className="group relative aspect-[3/4] overflow-hidden bg-[#EAE5DB] text-left"
              aria-label={`Shop look: ${item.label}`}
            >
              <SafeImage
                src={item.src}
                alt={item.label}
                fallbackTitle="AVEZQARIO"
                className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.05]"
              />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/45 transition-colors flex items-end p-3">
                <span className="text-[11px] font-medium text-[#F4F1EA] opacity-0 group-hover:opacity-100 transition-opacity">
                  {item.label}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 13. Newsletter Subscription (Dark Luxury Editorial Band) */}
      <section className="bg-[#181818] text-[#F4F1EA] border-t border-[#262626]">
        <div className="max-w-2xl mx-auto px-6 py-24 text-center">
          <p className="text-[11px] tracking-[0.22em] text-[#B5A58D] mb-3">
            {siteSettings.newsletterEyebrow}
          </p>
          <h2 className="font-display text-3xl md:text-4xl font-semibold text-[#F4F1EA] tracking-tight mb-3">
            {siteSettings.newsletterHeadline}
          </h2>
          <p className="font-serif italic text-xl text-[#D7CEBE] mb-3">
            {siteSettings.newsletterSubtitle}
          </p>
          <p className="text-sm text-[#A9A39A] mb-9 leading-relaxed max-w-md mx-auto">
            {siteSettings.newsletterBody}
          </p>

          {subscribedState !== 'none' ? (
            <div className="space-y-4">
              <p className="text-sm font-medium text-[#F4F1EA] py-3.5 px-7 border border-[#B5A58D] inline-block">
                {subscribedState === 'exists'
                  ? 'You are already part of the Inner Circle.'
                  : siteSettings.newsletterSuccessText}
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => setSubscribedState('none')}
                  className="text-xs text-[#B5A58D] underline underline-offset-4 hover:text-[#F4F1EA]"
                >
                  Add another email address
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleNewsletterSubmit}
              className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto"
              noValidate
            >
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                required
                className="flex-1 h-12 px-4 bg-[#111111] border border-[#3A3A3A] text-sm text-[#F4F1EA] placeholder:text-[#88837B] focus:border-[#B5A58D] outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="h-12 px-8 bg-[#F4F1EA] text-[#111111] text-[11px] font-semibold tracking-[0.16em] hover:bg-[#B5A58D] transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {submitting ? 'JOINING...' : siteSettings.newsletterCtaLabel}
              </button>
            </form>
          )}
          {subscribeError && (
            <p role="alert" className="text-xs text-[#E5989B] mt-3">
              {subscribeError}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
