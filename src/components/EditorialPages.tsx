import { useMemo, useState, type FormEvent } from 'react';
import { apiUrl } from '../lib/apiBase';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import type { AppView, BlogArticle, SiteSettings } from '../types';
import { BLOG_ARTICLES, getFaqEntries, type FaqEntry } from '../data/editorialContent';
import { HERO_IMAGE, STORY_IMAGE } from '../data/seedCatalog';
import { formatINR } from '../utils/commerce';
import { EditorialPageBanner } from './EditorialPageBanner';
import { SafeImage } from './SafeImage';

/* -------------------------------------------------------------------------- */
/*                                1. BLOGS VIEW                               */
/* -------------------------------------------------------------------------- */

interface BlogsViewProps {
  activeSlug: string | null;
  onSelectArticle: (slug: string) => void;
  onBackToBlogs: () => void;
  onNavigate: (view: AppView, categoryId?: string) => void;
}

export function BlogsView({
  activeSlug,
  onSelectArticle,
  onBackToBlogs,
  onNavigate,
}: BlogsViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const activeArticle: BlogArticle | undefined = useMemo(
    () => (activeSlug ? BLOG_ARTICLES.find((a) => a.slug === activeSlug) : undefined),
    [activeSlug],
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(BLOG_ARTICLES.map((a) => a.category)))],
    [],
  );

  const filteredArticles = useMemo(
    () =>
      selectedCategory === 'All'
        ? BLOG_ARTICLES
        : BLOG_ARTICLES.filter((a) => a.category === selectedCategory),
    [selectedCategory],
  );

  if (activeArticle) {
    const related = BLOG_ARTICLES.filter((a) => a.id !== activeArticle.id).slice(0, 2);
    return (
      <div>
        <EditorialPageBanner
          title={activeArticle.title}
          breadcrumbLabel={`BLOGS · ${activeArticle.category}`}
          imageSrc={activeArticle.image}
          onNavigateHome={() => onNavigate('home')}
        />

        <article className="max-w-3xl mx-auto px-6 py-14 md:py-20">
          <button
            type="button"
            onClick={onBackToBlogs}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#555555] hover:text-[#111111] mb-8"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Journal
          </button>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#777777] pb-6 border-b border-[#DDD7CB] mb-8">
            <span className="font-semibold text-[#111111]">{activeArticle.category}</span>
            <span aria-hidden="true">·</span>
            <span>{activeArticle.publishedAt}</span>
            <span aria-hidden="true">·</span>
            <span>{activeArticle.readTime}</span>
          </div>

          <div className="aspect-[16/10] w-full overflow-hidden bg-[#EAE5DB] mb-10">
            <SafeImage
              src={activeArticle.image}
              alt={activeArticle.imageAlt}
              fallbackTitle="AVEZQARIO Journal"
              className="w-full h-full object-cover object-top"
            />
          </div>

          <p className="font-serif italic text-2xl text-[#111111] leading-snug mb-8">
            {activeArticle.excerpt}
          </p>

          <div className="space-y-6 text-base text-[#2D2D2D] leading-relaxed">
            {activeArticle.body.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          <div className="mt-14 pt-10 border-t border-[#DDD7CB] flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#777777] mb-1">Explore the garments covered in this study</p>
              <p className="font-display text-lg font-semibold text-[#111111]">
                Shop Collection 01 Essentials
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shop', 'all')}
              className="px-6 py-3 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] hover:bg-[#2a2a2a] transition-colors inline-flex items-center gap-2"
            >
              EXPLORE CATALOG
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {related.length > 0 && (
            <div className="mt-16 pt-12 border-t border-[#DDD7CB]">
              <h2 className="font-display text-xl font-semibold text-[#111111] mb-6">
                Further Reading
              </h2>
              <div className="grid sm:grid-cols-2 gap-6">
                {related.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectArticle(item.slug)}
                    className="group text-left border border-[#DDD7CB] bg-[#F4F1EA] hover:border-[#111111] transition-colors"
                  >
                    <div className="aspect-[16/10] overflow-hidden bg-[#EAE5DB]">
                      <SafeImage
                        src={item.image}
                        alt={item.imageAlt}
                        className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="p-5">
                      <p className="text-[11px] text-[#777777] mb-1.5">
                        {item.category} · {item.readTime}
                      </p>
                      <h3 className="text-base font-semibold text-[#111111] leading-snug group-hover:underline underline-offset-4">
                        {item.title}
                      </h3>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </article>
      </div>
    );
  }

  const featured = BLOG_ARTICLES.find((a) => a.featured) || BLOG_ARTICLES[0];
  const gridArticles =
    selectedCategory === 'All'
      ? filteredArticles.filter((a) => a.id !== featured.id)
      : filteredArticles;

  return (
    <div>
      <EditorialPageBanner
        title="Journal & Craft Notes"
        breadcrumbLabel="BLOGS"
        subtitle="Studies on heavyweight Indian cotton milling, drop-shoulder pattern drafting, and water-based ink craft."
        onNavigateHome={() => onNavigate('home')}
      />

      <section className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-14 md:py-20 space-y-14">
        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#DDD7CB]">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter journal articles">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-[#111111] text-[#F4F1EA]'
                    : 'bg-[#EAE5DB] text-[#222222] hover:bg-[#DDD7CB]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#777777] tabular-nums">
            {filteredArticles.length} editorial {filteredArticles.length === 1 ? 'note' : 'notes'}
          </p>
        </div>

        {/* Featured Lead Story */}
        {selectedCategory === 'All' && featured && (
          <div className="grid lg:grid-cols-12 border border-[#DDD7CB] bg-[#EBE6DC]/55">
            <div className="lg:col-span-7 aspect-[16/10] lg:aspect-auto overflow-hidden bg-[#EAE5DB]">
              <SafeImage
                src={featured.image}
                alt={featured.imageAlt}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="lg:col-span-5 p-8 md:p-12 flex flex-col justify-center">
              <p className="text-[11px] tracking-[0.18em] uppercase text-[#777777] mb-3">
                Featured Essay · {featured.category}
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-semibold text-[#111111] leading-tight mb-4">
                {featured.title}
              </h2>
              <p className="text-sm text-[#555555] leading-relaxed mb-6">{featured.excerpt}</p>
              <div className="flex items-center justify-between pt-5 border-t border-[#DDD7CB]">
                <span className="text-xs text-[#777777]">
                  {featured.publishedAt} · {featured.readTime}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectArticle(featured.slug)}
                  className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#111111] hover:text-[#555555]"
                >
                  Read Essay
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Editorial Article Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {gridArticles.map((article) => (
            <article
              key={article.id}
              className="group border border-[#DDD7CB] bg-[#F4F1EA] flex flex-col justify-between"
            >
              <div>
                <button
                  type="button"
                  onClick={() => onSelectArticle(article.slug)}
                  className="block w-full aspect-[4/3] overflow-hidden bg-[#EAE5DB]"
                >
                  <SafeImage
                    src={article.image}
                    alt={article.imageAlt}
                    className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                </button>
                <div className="p-6">
                  <p className="text-[11px] text-[#777777] mb-2">
                    {article.category} · {article.readTime}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#111111] leading-snug mb-3">
                    <button
                      type="button"
                      onClick={() => onSelectArticle(article.slug)}
                      className="text-left hover:underline underline-offset-4"
                    >
                      {article.title}
                    </button>
                  </h3>
                  <p className="text-sm text-[#555555] leading-relaxed line-clamp-3">
                    {article.excerpt}
                  </p>
                </div>
              </div>
              <div className="px-6 py-4 border-t border-[#EAE5DB] flex items-center justify-between text-xs">
                <span className="text-[#777777]">{article.publishedAt}</span>
                <button
                  type="button"
                  onClick={() => onSelectArticle(article.slug)}
                  className="font-semibold text-[#111111] inline-flex items-center gap-1 hover:translate-x-0.5 transition-transform"
                >
                  Read
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                2. ABOUT VIEW                               */
/* -------------------------------------------------------------------------- */

interface AboutViewProps {
  siteSettings: SiteSettings;
  onNavigate: (view: AppView, categoryId?: string) => void;
}

export function AboutView({ siteSettings, onNavigate }: AboutViewProps) {
  return (
    <div>
      <EditorialPageBanner
        title="The House of AVEZQARIO"
        breadcrumbLabel="ABOUT"
        subtitle={siteSettings.brandTagline}
        imageSrc={HERO_IMAGE}
        onNavigateHome={() => onNavigate('home')}
      />

      {/* Manifesto Split */}
      <section className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-16 md:py-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          <div className="lg:col-span-6 aspect-[4/5] bg-[#EAE5DB] overflow-hidden">
            <SafeImage
              src={STORY_IMAGE}
              alt="AVEZQARIO design studio and textile selection"
              fallbackTitle="AVEZQARIO ATELIER"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 space-y-6">
            <p className="text-[11px] tracking-[0.2em] uppercase text-[#777777]">
              {siteSettings.storyLabel}
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-semibold text-[#111111] leading-tight">
              {siteSettings.storyHeadline}
            </h2>
            <p className="font-serif italic text-2xl text-[#333333] leading-snug">
              “{siteSettings.storyQuote}”
            </p>
            <p className="text-base text-[#555555] leading-relaxed">{siteSettings.storyBody}</p>
            <p className="text-sm text-[#555555] leading-relaxed">
              Operating from {siteSettings.business?.businessAddress || 'Mumbai, India'}, every
              silhouette is tested across shoulder slope, collar rib recovery, and stitch density
              before entering small-batch production.
            </p>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-[#DDD7CB] tabular-nums">
              {siteSettings.storyStats.slice(0, 3).map((stat) => (
                <div key={stat.label}>
                  <p className="font-display text-2xl font-semibold text-[#111111]">{stat.value}</p>
                  <p className="text-xs text-[#777777] mt-1">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Studio Pillars */}
      <section className="bg-[#111111] text-[#F4F1EA] py-16 md:py-24">
        <div className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
            <div>
              <p className="text-[11px] tracking-[0.2em] uppercase text-[#B5A58D] mb-2">
                Craftsmanship Principles
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-semibold">
                Why We Build in Limited Batches
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('collections')}
              className="px-6 py-3 bg-[#F4F1EA] text-[#111111] text-xs font-semibold tracking-[0.14em] hover:bg-[#B5A58D] transition-colors self-start sm:self-auto"
            >
              EXPLORE COLLECTIONS
            </button>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                num: '01',
                title: 'Substantial Cotton Weight',
                desc: 'We mill 260 GSM to 280 GSM combed jersey and 460 GSM brushed French terry built to keep sharp architectural drape.',
              },
              {
                num: '02',
                title: 'Custom Boxy Blocks',
                desc: 'Patterned from scratch with dropped shoulder seams and disciplined torso lengths rather than sizing up basic blanks.',
              },
              {
                num: '03',
                title: 'Zero Loud Branding',
                desc: 'Tonal construction, hidden pocket seams, and water-based matte inks let fabric quality lead.',
              },
              {
                num: '04',
                title: 'Accountable Dispatch',
                desc: `Tracked Pan-India fulfillment in ${siteSettings.shipping?.estimatedDelivery || '3–6 business days'} with transparent sizing support.`,
              },
            ].map((item) => (
              <div key={item.num} className="border-t border-[#2E2E2E] pt-6 space-y-3">
                <p className="font-mono text-xs text-[#B5A58D] tabular-nums">{item.num}</p>
                <h3 className="text-lg font-semibold text-[#F4F1EA]">{item.title}</h3>
                <p className="text-sm text-[#BFB9AE] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               3. CONTACT VIEW                              */
/* -------------------------------------------------------------------------- */

interface ContactViewProps {
  siteSettings: SiteSettings;
  onNavigate: (view: AppView) => void;
}

export function ContactView({ siteSettings, onNavigate }: ContactViewProps) {
  const business = siteSettings.business;
  const address = business?.businessAddress || 'Mumbai, Maharashtra, India';
  const phone = business?.businessPhone || '+91 9876543210';
  const email = business?.businessEmail || 'support@avezqario.com';
  const cleanPhoneHref = `tel:${phone.replace(/[^0-9+]/g, '')}`;
  const cleanWa = siteSettings.whatsappNumber.replace(/[^0-9]/g, '') || '919876543210';

  const [name, setName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (name.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Please enter your name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail.trim())) {
      setFeedback({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    if (message.trim().length < 10) {
      setFeedback({ type: 'error', text: 'Please enter a message of at least 10 characters.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/contact'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: senderEmail.trim(),
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = (await res.json()) as {
        status?: 'sent' | 'not_configured';
        error?: string;
        message?: string;
      };
      if (res.ok && data.status === 'sent') {
        setFeedback({
          type: 'success',
          text: 'Your message has been delivered to our studio support inbox. We respond within 1 business day.',
        });
        setName('');
        setSenderEmail('');
        setSubject('');
        setMessage('');
      } else if (data.status === 'not_configured') {
        setFeedback({
          type: 'info',
          text: `Automated mail relay is not configured on this server. Use "Open Email App" or WhatsApp below to reach ${email} directly.`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: data.error || 'Could not submit inquiry right now.',
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'Network error while sending message. Please use Email or WhatsApp below.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const mailtoFallbackHref = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
    subject.trim() || `AVEZQARIO Inquiry from ${name.trim() || 'Customer'}`,
  )}&body=${encodeURIComponent(message.trim())}`;

  return (
    <div>
      <EditorialPageBanner
        title="Contact"
        breadcrumbLabel="CONTACT"
        onNavigateHome={() => onNavigate('home')}
      />

      {/* Quick Support 3-column Section (matching reference visual layout) */}
      <section className="max-w-[1200px] mx-auto px-6 md:px-10 py-16 md:py-20">
        <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-wider text-center text-[#111111] uppercase mb-14">
          QUICK SUPPORT
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-8 text-center">
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => onNavigate('store-location')}
              aria-label="View studio location"
              className="w-20 h-20 rounded-full bg-[#EBE6DC] border border-[#DDD7CB] flex items-center justify-center mb-5 hover:border-[#111111] transition-colors"
            >
              <MapPin className="w-6 h-6 text-[#111111] stroke-[1.6]" />
            </button>
            <h3 className="text-xs font-semibold tracking-[0.16em] uppercase text-[#111111] mb-2">
              STORE LOCATION
            </h3>
            <p className="text-sm text-[#666666] max-w-xs leading-relaxed">{address}</p>
          </div>

          <div className="flex flex-col items-center">
            <a
              href={cleanPhoneHref}
              aria-label={`Call ${phone}`}
              className="w-20 h-20 rounded-full bg-[#EBE6DC] border border-[#DDD7CB] flex items-center justify-center mb-5 hover:border-[#111111] transition-colors"
            >
              <Phone className="w-6 h-6 text-[#111111] stroke-[1.6]" />
            </a>
            <h3 className="text-xs font-semibold tracking-[0.16em] uppercase text-[#111111] mb-2">
              CONTACT CALL
            </h3>
            <a
              href={cleanPhoneHref}
              className="text-sm text-[#666666] hover:text-[#111111] transition-colors tabular-nums"
            >
              {phone}
            </a>
          </div>

          <div className="flex flex-col items-center">
            <a
              href={`mailto:${email}`}
              aria-label={`Email ${email}`}
              className="w-20 h-20 rounded-full bg-[#EBE6DC] border border-[#DDD7CB] flex items-center justify-center mb-5 hover:border-[#111111] transition-colors"
            >
              <Mail className="w-6 h-6 text-[#111111] stroke-[1.6]" />
            </a>
            <h3 className="text-xs font-semibold tracking-[0.16em] uppercase text-[#111111] mb-2">
              CONTACT MAIL
            </h3>
            <a
              href={`mailto:${email}`}
              className="text-sm text-[#666666] hover:text-[#111111] transition-colors"
            >
              {email}
            </a>
          </div>
        </div>
      </section>

      {/* Inquiry Form */}
      <section className="border-t border-[#DDD7CB] bg-[#EBE6DC]/45 py-16 md:py-20">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-10">
            <p className="text-xs tracking-[0.16em] uppercase text-[#777777] mb-2">
              Direct Concierge
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-semibold text-[#111111]">
              Send an Inquiry
            </h2>
            <p className="text-sm text-[#555555] mt-2">
              Need help choosing a size, checking order dispatch, or arranging a 7-day size exchange?
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-[#F4F1EA] border border-[#DDD7CB] p-6 sm:p-8 space-y-5"
            noValidate
          >
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Full Name *
                </label>
                <input
                  id="contact-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full h-11 px-3.5 bg-white border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Email Address *
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full h-11 px-3.5 bg-white border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-subject" className="block text-xs font-medium text-[#222222] mb-1.5">
                Subject / Order Number (Optional)
              </label>
              <input
                id="contact-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Sizing question or Order AVZ-104210"
                className="w-full h-11 px-3.5 bg-white border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-xs font-medium text-[#222222] mb-1.5">
                Message *
              </label>
              <textarea
                id="contact-message"
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us how our studio team can help..."
                className="w-full p-3.5 bg-white border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
            </div>

            {feedback && (
              <div
                role="alert"
                className={`p-3.5 border text-xs leading-relaxed ${
                  feedback.type === 'success'
                    ? 'border-[#166534] bg-[#DCFCE7] text-[#166534]'
                    : feedback.type === 'info'
                      ? 'border-[#B5A58D] bg-[#FAF7EF] text-[#3D3528]'
                      : 'border-[#9E2A2B] bg-[#FEF2F2] text-[#9E2A2B]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-7 py-3.5 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] hover:bg-[#2a2a2a] transition-colors inline-flex items-center gap-2 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'SENDING...' : 'SEND MESSAGE'}
              </button>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <a
                  href={mailtoFallbackHref}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#CCC4B6] text-[#111111] hover:border-[#111111] transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Open Email App
                </a>
                <a
                  href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(
                    message.trim() || 'Hi AVEZQARIO Studio, I need assistance with my order.',
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#CCC4B6] text-[#111111] hover:border-[#111111] transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp Concierge
                </a>
              </div>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                 4. FAQ VIEW                                */
/* -------------------------------------------------------------------------- */

interface FaqViewProps {
  siteSettings: SiteSettings;
  onNavigate: (view: AppView) => void;
}

export function FaqView({ siteSettings, onNavigate }: FaqViewProps) {
  const entries = useMemo(() => getFaqEntries(siteSettings), [siteSettings]);
  const [activeCategory, setActiveCategory] = useState<'All' | FaqEntry['category']>('All');
  const [openId, setOpenId] = useState<string>(entries[0]?.id || 'faq-ship-1');

  const categories: ('All' | FaqEntry['category'])[] = [
    'All',
    'Shipping',
    'Sizing & Care',
    'Orders & Payment',
    'Returns',
  ];

  const visibleEntries = useMemo(
    () =>
      activeCategory === 'All'
        ? entries
        : entries.filter((e) => e.category === activeCategory),
    [entries, activeCategory],
  );

  return (
    <div>
      <EditorialPageBanner
        title="Frequently Asked Questions"
        breadcrumbLabel="FAQ"
        subtitle="Sizing, heavyweight fabric care, express Pan-India shipping, and 7-day size exchanges."
        onNavigateHome={() => onNavigate('home')}
      />

      <section className="max-w-4xl mx-auto px-6 py-14 md:py-20 space-y-10">
        <div className="flex flex-wrap gap-2 pb-6 border-b border-[#DDD7CB]" role="group" aria-label="FAQ categories">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                activeCategory === cat
                  ? 'bg-[#111111] text-[#F4F1EA]'
                  : 'bg-[#EAE5DB] text-[#222222] hover:bg-[#DDD7CB]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="divide-y divide-[#DDD7CB] border-y border-[#DDD7CB]">
          {visibleEntries.map((entry) => {
            const isOpen = openId === entry.id;
            return (
              <div key={entry.id} className="py-5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? '' : entry.id)}
                  className="w-full flex items-center justify-between gap-4 text-left"
                >
                  <div>
                    <span className="text-[11px] uppercase tracking-[0.14em] text-[#777777] block mb-1">
                      {entry.category}
                    </span>
                    <span className="font-display text-lg font-medium text-[#111111]">
                      {entry.question}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-5 h-5 text-[#111111] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-4 text-sm text-[#555555] leading-relaxed max-w-2xl">
                    {entry.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="bg-[#EBE6DC] border border-[#DDD7CB] p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#111111]">
              Still have a sizing or order question?
            </h2>
            <p className="text-sm text-[#555555] mt-1">
              Message our concierge team directly or inspect garment measurements in the Size Guide.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('size-guide')}
              className="px-5 py-2.5 border border-[#111111] text-xs font-semibold text-[#111111] hover:bg-[#111111] hover:text-[#F4F1EA] transition-colors"
            >
              SIZE GUIDE
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="px-5 py-2.5 bg-[#111111] text-[#F4F1EA] text-xs font-semibold hover:bg-[#2a2a2a] transition-colors"
            >
              CONTACT US
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                            5. STORE LOCATION VIEW                          */
/* -------------------------------------------------------------------------- */

interface StoreLocationViewProps {
  siteSettings: SiteSettings;
  onNavigate: (view: AppView) => void;
}

export function StoreLocationView({ siteSettings, onNavigate }: StoreLocationViewProps) {
  const business = siteSettings.business;
  const legalName = business?.legalName || 'AVEZQARIO Studio';
  const address = business?.businessAddress || 'Mumbai, Maharashtra, India';
  const phone = business?.businessPhone || '+91 9876543210';
  const email = business?.businessEmail || 'support@avezqario.com';
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${legalName}, ${address}`,
  )}`;

  return (
    <div>
      <EditorialPageBanner
        title="Store & Studio Location"
        breadcrumbLabel="STORE LOCATION"
        subtitle="Where small-batch Indian streetwear patterns, dye trials, and dispatch inspections come together."
        onNavigateHome={() => onNavigate('home')}
      />

      <section className="max-w-[1360px] mx-auto px-6 md:px-10 lg:px-12 py-16 md:py-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 aspect-[4/3] bg-[#EAE5DB] overflow-hidden">
            <SafeImage
              src={STORY_IMAGE}
              alt={`${legalName} Atelier`}
              fallbackTitle="AVEZQARIO Studio"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="lg:col-span-6 space-y-6">
            <p className="text-[11px] tracking-[0.2em] uppercase text-[#777777]">
              Headquarters &amp; Dispatch Studio
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#111111]">{legalName}</h2>
            <p className="text-sm text-[#555555] leading-relaxed max-w-lg">
              Every AVEZQARIO order is inspected, folded in heavy-duty archival bags, and dispatched
              directly from our Indian fulfillment studio with Pan-India express courier coverage.
            </p>

            <div className="border-t border-[#DDD7CB] pt-6 space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#111111] mt-1 shrink-0" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#777777] mb-0.5">Address</p>
                  <p className="font-medium text-[#111111]">{address}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-[#111111] mt-1 shrink-0" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#777777] mb-0.5">Phone</p>
                  <a
                    href={`tel:${phone.replace(/[^0-9+]/g, '')}`}
                    className="font-medium text-[#111111] hover:underline tabular-nums"
                  >
                    {phone}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[#111111] mt-1 shrink-0" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#777777] mb-0.5">Studio Email</p>
                  <a
                    href={`mailto:${email}`}
                    className="font-medium text-[#111111] hover:underline"
                  >
                    {email}
                  </a>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-6 py-3.5 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] hover:bg-[#2a2a2a] transition-colors inline-flex items-center gap-2"
              >
                VIEW ON GOOGLE MAPS
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="px-6 py-3.5 border border-[#111111] text-xs font-semibold tracking-[0.14em] text-[#111111] hover:bg-[#111111] hover:text-[#F4F1EA] transition-colors"
              >
                CONTACT STUDIO
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               6. POLICY VIEWS                              */
/* -------------------------------------------------------------------------- */

export type PolicyPageKey =
  | 'privacy-policy'
  | 'refund-policy'
  | 'shipping-return'
  | 'terms-and-conditions';

interface PolicyViewProps {
  policy: PolicyPageKey;
  siteSettings: SiteSettings;
  onNavigate: (view: AppView) => void;
}

export function PolicyView({ policy, siteSettings, onNavigate }: PolicyViewProps) {
  const business = siteSettings.business;
  const shipping = siteSettings.shipping;
  const legalName = business?.legalName || 'AVEZQARIO Studio';
  const email = business?.businessEmail || 'support@avezqario.com';
  const freeThreshold = formatINR(
    shipping?.freeShippingThreshold ?? siteSettings.freeShippingThreshold ?? 2999,
  );
  const standardFee = formatINR(shipping?.standardFee ?? 199);

  const policyMeta: Record<
    PolicyPageKey,
    {
      title: string;
      breadcrumb: string;
      intro: string;
      sections: { heading: string; body: string }[];
    }
  > = {
    'privacy-policy': {
      title: 'Privacy Policy',
      breadcrumb: 'PRIVACY POLICY',
      intro: `How ${legalName} collects, protects, and uses customer account, order, and communication records.`,
      sections: [
        {
          heading: '1. Information We Collect',
          body:
            business?.privacyPolicyText ||
            'We collect your name, email address, phone number, and Indian delivery addresses strictly to process verified purchases, generate GST invoices, and manage order support.',
        },
        {
          heading: '2. Payment & Credential Security',
          body:
            'Authentication relies on verified Google Sign-In tokens. Online INR payments are handled over encrypted Razorpay sessions—AVEZQARIO never stores card numbers or bank credentials.',
        },
        {
          heading: '3. Communications & Opt-Out',
          body: `Transactional order updates are sent to the checkout email provided. Drop access messages from the Inner Circle can be discontinued anytime by emailing ${email}.`,
        },
        {
          heading: '4. Data Requests & Contact',
          body: `To inspect, update, or remove stored account records, reach our studio compliance team at ${email}.`,
        },
      ],
    },
    'refund-policy': {
      title: 'Refund Policy',
      breadcrumb: 'REFUND POLICY',
      intro: 'Clear terms covering prepaid cancellations, damaged arrivals, and refund timelines.',
      sections: [
        {
          heading: '1. Eligibility Window',
          body:
            business?.returnPolicyText ||
            'Unworn, unwashed garments with all original woven labels and swing tags intact may be requested for exchange or store credit within 7 days of delivery.',
        },
        {
          heading: '2. Defective or Incorrect Items',
          body: `If you receive an incorrect size or manufacturing defect, notify ${email} within 48 hours of delivery with order number AVZ-XXXXXX and clear garment photographs.`,
        },
        {
          heading: '3. Refund Processing',
          body:
            'Approved refunds for cancelled unshipped orders or verified defective items are credited back to the original payment method within 5–7 business days after studio inspection.',
        },
      ],
    },
    'shipping-return': {
      title: 'Shipping & Return',
      breadcrumb: 'SHIPPING & RETURN',
      intro: 'Pan-India dispatch schedules, complimentary express thresholds, and size exchanges.',
      sections: [
        {
          heading: '1. Dispatch & Transit Windows',
          body: `Orders are verified and dispatched within ${shipping?.processingTime || '1–2 business days'}. Estimated Pan-India courier delivery takes ${shipping?.estimatedDelivery || '3–6 business days across India'}.`,
        },
        {
          heading: '2. Shipping Rates',
          body: `Complimentary express shipping applies automatically on orders of ${freeThreshold} or above. Orders below ${freeThreshold} include a flat ${standardFee} delivery charge.`,
        },
        {
          heading: '3. 7-Day Size Exchange',
          body:
            business?.returnPolicyText ||
            'Need a different oversized drape? Request a size exchange within 7 days of delivery while garments remain unworn with original packaging and tags attached.',
        },
        {
          heading: '4. Order Tracking',
          body:
            'Tracking IDs and carrier updates publish directly inside your Account & Orders dashboard once your parcel leaves the studio.',
        },
      ],
    },
    'terms-and-conditions': {
      title: 'Terms & Conditions',
      breadcrumb: 'TERMS & CONDITIONS',
      intro: `Terms governing purchases, pricing, and use of the ${legalName} digital storefront.`,
      sections: [
        {
          heading: '1. Pricing & GST',
          body:
            business?.termsText ||
            'All storefront prices are displayed in Indian Rupees (INR ₹) and are inclusive of applicable taxes.',
        },
        {
          heading: '2. Limited-Batch Availability',
          body:
            'AVEZQARIO silhouettes are released in measured small batches. Stock reservations finalize only upon successful payment confirmation.',
        },
        {
          heading: '3. Intellectual Property',
          body:
            'All garment photography, architectural graphics, pattern blocks, and editorial essays belong to AVEZQARIO Studio and may not be reproduced commercially without permission.',
        },
        {
          heading: '4. Governing Law & Support',
          body: `All transactions operate under Indian jurisdiction. For legal or billing queries, write to ${email}.`,
        },
      ],
    },
  };

  const docData = policyMeta[policy];
  const policyLinks: { id: PolicyPageKey; label: string }[] = [
    { id: 'privacy-policy', label: 'Privacy Policy' },
    { id: 'refund-policy', label: 'Refund Policy' },
    { id: 'shipping-return', label: 'Shipping & Return' },
    { id: 'terms-and-conditions', label: 'Terms & Conditions' },
  ];

  return (
    <div>
      <EditorialPageBanner
        title={docData.title}
        breadcrumbLabel={docData.breadcrumb}
        subtitle={docData.intro}
        onNavigateHome={() => onNavigate('home')}
      />

      <section className="max-w-[1200px] mx-auto px-6 md:px-10 py-14 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <aside className="lg:col-span-4 space-y-6">
          <div className="border border-[#DDD7CB] bg-[#EBE6DC]/55 p-6 space-y-3">
            <p className="text-[11px] tracking-[0.18em] uppercase text-[#777777]">
              Store Policies
            </p>
            <nav aria-label="Legal and policy navigation" className="space-y-1">
              {policyLinks.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onNavigate(link.id)}
                  className={`w-full text-left px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    policy === link.id
                      ? 'bg-[#111111] text-[#F4F1EA]'
                      : 'text-[#222222] hover:bg-[#DDD7CB]/60'
                  }`}
                >
                  {link.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="border border-[#DDD7CB] p-6 text-xs text-[#555555] space-y-2">
            <p className="font-semibold text-[#111111]">{legalName}</p>
            <p>{business?.businessAddress || 'Mumbai, Maharashtra, India'}</p>
            {business?.gstin && <p className="font-mono">GSTIN: {business.gstin}</p>}
            <p className="pt-2">
              Support:{' '}
              <a href={`mailto:${email}`} className="underline text-[#111111]">
                {email}
              </a>
            </p>
          </div>
        </aside>

        <div className="lg:col-span-8 space-y-8">
          {docData.sections.map((sec) => (
            <article key={sec.heading} className="pb-7 border-b border-[#DDD7CB] last:border-b-0">
              <h2 className="font-display text-xl font-semibold text-[#111111] mb-3">
                {sec.heading}
              </h2>
              <p className="text-sm md:text-base text-[#444444] leading-relaxed">{sec.body}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
