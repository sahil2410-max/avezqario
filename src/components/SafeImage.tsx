import { useState } from 'react';
import { isValidSafeUrl } from '../utils/commerce';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle = 'AVEZQARIO',
  loading = 'lazy',
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = isValidSafeUrl(src) ? src : '';

  if (!safeSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-[#E7E1D6] text-[#555555] p-6 text-center ${className}`}
      >
        <span className="font-display text-sm tracking-[0.2em] font-semibold text-[#111111]">
          {fallbackTitle}
        </span>
        <span className="text-xs text-[#777777] mt-1">Image unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
