import { STORY_IMAGE } from '../data/seedCatalog';
import { SafeImage } from './SafeImage';

interface EditorialPageBannerProps {
  title: string;
  breadcrumbLabel: string;
  subtitle?: string;
  onNavigateHome: () => void;
  imageSrc?: string;
}

export function EditorialPageBanner({
  title,
  breadcrumbLabel,
  subtitle,
  onNavigateHome,
  imageSrc = STORY_IMAGE,
}: EditorialPageBannerProps) {
  return (
    <section className="relative w-full h-56 sm:h-64 md:h-72 overflow-hidden bg-[#111111] flex items-center justify-center text-center">
      <div className="absolute inset-0">
        <SafeImage
          src={imageSrc}
          alt={title}
          loading="eager"
          fallbackTitle="AVEZQARIO"
          className="w-full h-full object-cover object-center opacity-55"
        />
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-black/75"
      />
      <div className="relative z-10 px-6 max-w-3xl mx-auto">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center justify-center gap-2 text-[11px] tracking-[0.2em] uppercase text-[#DDD7CB] mb-3"
        >
          <button
            type="button"
            onClick={onNavigateHome}
            className="hover:text-[#F4F1EA] transition-colors"
          >
            HOME
          </button>
          <span aria-hidden="true" className="text-[#B5A58D]">
            ·
          </span>
          <span className="text-[#F4F1EA] font-medium">{breadcrumbLabel}</span>
        </nav>
        <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-semibold text-[#F4F1EA] tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-3 text-sm text-[#DDD7CB] max-w-xl mx-auto leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
    </section>
  );
}
