import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { apiUrl } from '../lib/apiBase';
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  Star,
  ThumbsUp,
  Upload,
  X,
} from 'lucide-react';
import type { Product, ProductReview } from '../types';
import {
  computeReviewSummary,
  filterAndSortReviews,
  validateReviewInput,
  type ReviewSortOption,
} from '../utils/reviews';

interface UploadedReviewMedia {
  url: string;
  type: 'image' | 'video';
}

interface ProductReviewsSectionProps {
  product: Product;
  reviews: ProductReview[];
  defaultName?: string;
  defaultEmail?: string;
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
  onMarkHelpful: (reviewId: string) => Promise<void>;
}

const HELPFUL_STORAGE_KEY = 'avezqario_helpful_reviews_v1';

function readHelpfulSet(): Set<string> {
  try {
    const raw = window.localStorage.getItem(HELPFUL_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveHelpfulSet(set: Set<string>) {
  try {
    window.localStorage.setItem(HELPFUL_STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // ignore storage quota errors
  }
}

function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function StarRow({
  rating,
  size = 'sm',
}: {
  rating: number;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim = size === 'lg' ? 'w-5 h-5' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const rounded = Math.round(rating);
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= rounded;
        return (
          <Star
            key={star}
            className={`${dim} ${
              filled
                ? 'text-[#EAB308] fill-[#EAB308]'
                : 'text-[#D6A61C] fill-transparent'
            }`}
            strokeWidth={1.75}
          />
        );
      })}
    </div>
  );
}

export function ProductReviewsSection({
  product,
  reviews,
  defaultName = '',
  defaultEmail = '',
  onSubmitReview,
  onMarkHelpful,
}: ProductReviewsSectionProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [displayName, setDisplayName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [media, setMedia] = useState<UploadedReviewMedia[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  const [mediaOnly, setMediaOnly] = useState(false);
  const [sortBy, setSortBy] = useState<ReviewSortOption>('newest');
  const [helpfulIds, setHelpfulIds] = useState<Set<string>>(() => readHelpfulSet());
  const [lightboxMedia, setLightboxMedia] = useState<UploadedReviewMedia | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFormOpen(false);
    setRating(0);
    setHoverRating(0);
    setTitle('');
    setContent('');
    setMedia([]);
    setFormError('');
    setSubmitSuccess(false);
    setRatingFilter(null);
    setMediaOnly(false);
  }, [product.id]);

  useEffect(() => {
    if (defaultName && !displayName) setDisplayName(defaultName);
    if (defaultEmail && !email) setEmail(defaultEmail);
  }, [defaultName, defaultEmail, displayName, email]);

  const summary = useMemo(() => computeReviewSummary(reviews), [reviews]);
  const visibleReviews = useMemo(
    () => filterAndSortReviews(reviews, { ratingFilter, mediaOnly, sortBy }),
    [reviews, ratingFilter, mediaOnly, sortBy],
  );

  const handleUploadFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = Math.max(0, 4 - media.length);
    if (remaining === 0) {
      setFormError('Maximum 4 photos or videos allowed per review.');
      return;
    }

    setFormError('');
    setUploadingMedia(true);
    try {
      const uploaded: UploadedReviewMedia[] = [];
      for (const file of files.slice(0, remaining)) {
        const formData = new FormData();
        formData.append('media', file);
        const res = await fetch(apiUrl('/api/reviews/upload'), {
          method: 'POST',
          body: formData,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(typeof data.error === 'string' ? data.error : 'Upload failed.');
        }
        if (typeof data.url === 'string') {
          uploaded.push({
            url: data.url,
            type: data.type === 'video' ? 'video' : 'image',
          });
        }
      }
      setMedia((prev) => [...prev, ...uploaded].slice(0, 4));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitSuccess(false);

    const validationError = validateReviewInput({
      rating,
      title,
      content,
      displayName,
      email,
    });
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitReview({
        productId: product.id,
        productName: product.name,
        rating,
        title: title.trim(),
        content: content.trim(),
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        mediaUrls: media.map((m) => m.url),
        mediaTypes: media.map((m) => m.type),
      });
      setRating(0);
      setHoverRating(0);
      setTitle('');
      setContent('');
      setMedia([]);
      setFormOpen(false);
      setSubmitSuccess(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not submit your review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleHelpfulClick = async (reviewId: string) => {
    if (helpfulIds.has(reviewId)) return;
    const next = new Set(helpfulIds);
    next.add(reviewId);
    setHelpfulIds(next);
    saveHelpfulSet(next);
    await onMarkHelpful(reviewId);
  };

  const activeStarPreview = hoverRating || rating;

  return (
    <section
      id="customer-reviews"
      className="mt-20 pt-14 pb-8 border-t border-[#DDD7CB]"
      aria-labelledby="customer-reviews-heading"
    >
      {/* Centered Heading matching reference */}
      <div className="max-w-3xl mx-auto text-center">
        <h2
          id="customer-reviews-heading"
          className="font-display text-2xl sm:text-3xl font-semibold text-[#111111] tracking-tight"
        >
          Customer Reviews
        </h2>
      </div>

      {/* Summary & Write/Cancel Review CTA Bar */}
      <div className="max-w-3xl mx-auto mt-8 pb-8 border-b border-[#E3DDD2]">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-10">
          {/* Left: Stars + Summary */}
          <div className="flex flex-col items-center sm:items-start text-center sm:text-left">
            {summary.total === 0 ? (
              <>
                <StarRow rating={0} size="md" />
                <p className="text-xs text-[#444444] mt-1.5">Be the first to write a review</p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  <StarRow rating={summary.average} size="md" />
                  <span className="text-sm font-semibold text-[#111111] tabular-nums">
                    {summary.average.toFixed(1)} out of 5
                  </span>
                </div>
                <p className="text-xs text-[#555555] mt-1">
                  Based on {summary.total} {summary.total === 1 ? 'review' : 'reviews'}
                </p>
              </>
            )}
          </div>

          {/* Optional Rating Distribution Bars when reviews exist */}
          {summary.total > 0 && (
            <div className="hidden sm:block sm:border-l sm:border-[#DDD7CB] sm:pl-8 space-y-1 min-w-[200px]">
              {summary.breakdown.map((row) => (
                <button
                  key={row.rating}
                  type="button"
                  onClick={() =>
                    setRatingFilter((prev) => (prev === row.rating ? null : row.rating))
                  }
                  className={`w-full flex items-center gap-2 text-[11px] group ${
                    ratingFilter === row.rating ? 'font-semibold text-[#111111]' : 'text-[#555555]'
                  }`}
                >
                  <span className="w-7 text-left tabular-nums">{row.rating}★</span>
                  <div className="flex-1 h-2 bg-[#E8E2D6] overflow-hidden">
                    <div
                      className="h-full bg-[#EAB308] transition-all"
                      style={{ width: `${row.percent}%` }}
                    />
                  </div>
                  <span className="w-6 text-right tabular-nums text-[#666666]">{row.count}</span>
                </button>
              ))}
            </div>
          )}

          {/* Vertical Divider + Primary Black CTA */}
          <div className="sm:border-l sm:border-[#DDD7CB] sm:pl-8">
            <button
              type="button"
              onClick={() => {
                setFormOpen((v) => !v);
                setFormError('');
                setSubmitSuccess(false);
              }}
              className="min-w-[190px] h-11 px-6 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] transition-colors"
            >
              {formOpen ? 'CANCEL REVIEW' : 'WRITE A REVIEW'}
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation banner after submit */}
      {submitSuccess && (
        <div className="max-w-xl mx-auto mt-6 border border-[#B7DFC3] bg-[#EFFAF2] px-4 py-3 text-xs text-[#166534] flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Thank you! Your review has been published on {product.name}.</span>
        </div>
      )}

      {/* Expandable Write a review form (centered, matching reference layout) */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="max-w-xl mx-auto mt-8 pb-10 border-b border-[#E3DDD2] space-y-5 text-center"
        >
          <h3 className="font-display text-xl font-semibold text-[#111111]">Write a review</h3>

          {/* Star Rating Picker */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#444444]">Rating</p>
            <div
              className="inline-flex items-center justify-center gap-1.5"
              role="radiogroup"
              aria-label="Star rating"
            >
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= activeStarPreview;
                return (
                  <button
                    key={star}
                    type="button"
                    role="radio"
                    aria-checked={rating === star}
                    aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="p-0.5 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        filled
                          ? 'text-[#EAB308] fill-[#EAB308]'
                          : 'text-[#D6A61C] fill-transparent'
                      }`}
                      strokeWidth={1.75}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Review Title (100) */}
          <div className="space-y-1.5 text-center">
            <label htmlFor="review-title-input" className="block text-xs text-[#444444]">
              Review Title <span className="text-[#777777]">({100 - title.length})</span>
            </label>
            <input
              id="review-title-input"
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your review a title"
              className="w-full h-10 px-3.5 bg-[#FAF9F6] border border-[#D4CEC2] text-xs text-[#111111] placeholder:text-[#7A756B] outline-none focus:border-[#111111]"
            />
          </div>

          {/* Review Content */}
          <div className="space-y-1.5 text-center">
            <label htmlFor="review-content-input" className="block text-xs text-[#444444]">
              Review content
            </label>
            <textarea
              id="review-content-input"
              rows={4}
              maxLength={2000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Start writing here..."
              className="w-full p-3.5 bg-[#FAF9F6] border border-[#D4CEC2] text-xs text-[#111111] placeholder:text-[#7A756B] outline-none focus:border-[#111111] resize-y"
            />
          </div>

          {/* Picture/Video (optional) */}
          <div className="space-y-2 text-center">
            <p className="text-xs text-[#444444]">Picture/Video (optional)</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm"
              multiple
              onChange={handleUploadFiles}
              className="hidden"
              aria-label="Upload review picture or video"
            />

            <div className="flex flex-wrap items-center justify-center gap-3">
              {media.map((item, idx) => (
                <div
                  key={`${item.url}-${idx}`}
                  className="relative w-24 h-24 border border-[#D4CEC2] bg-white overflow-hidden"
                >
                  {item.type === 'video' ? (
                    <video
                      src={item.url}
                      className="w-full h-full object-cover"
                      muted
                    />
                  ) : (
                    <img
                      src={item.url}
                      alt={`Review attachment ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    aria-label="Remove uploaded media"
                    onClick={() => setMedia((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 w-5 h-5 bg-[#111111]/80 text-white flex items-center justify-center text-[10px]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}

              {media.length < 4 && (
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Add review picture or video"
                  className="w-24 h-24 border border-[#D4CEC2] bg-white hover:border-[#111111] flex flex-col items-center justify-center gap-1 text-[#555555] transition-colors disabled:opacity-60"
                >
                  {uploadingMedia ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Upload className="w-7 h-7 stroke-[1.6]" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Display Name */}
          <div className="space-y-1.5 text-center">
            <label htmlFor="review-display-name" className="block text-xs text-[#444444]">
              Display name
            </label>
            <input
              id="review-display-name"
              type="text"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name"
              className="w-full h-10 px-3.5 bg-[#FAF9F6] border border-[#D4CEC2] text-xs text-[#111111] placeholder:text-[#7A756B] outline-none focus:border-[#111111]"
            />
          </div>

          {/* Email Address */}
          <div className="space-y-1.5 text-center">
            <label htmlFor="review-email" className="block text-xs text-[#444444]">
              Email address
            </label>
            <input
              id="review-email"
              type="email"
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email address"
              className="w-full h-10 px-3.5 bg-[#FAF9F6] border border-[#D4CEC2] text-xs text-[#111111] placeholder:text-[#7A756B] outline-none focus:border-[#111111]"
            />
          </div>

          {/* Data use notice matching screenshot */}
          <p className="text-[11px] text-[#555555] leading-relaxed max-w-md mx-auto">
            How we use your data: We&apos;ll only contact you about the review you left, and only if
            necessary. By submitting your review, you agree to AVEZQARIO&apos;s terms, privacy and
            content policies.
          </p>

          {formError && (
            <p role="alert" className="text-xs text-[#9E2A2B] font-medium">
              {formError}
            </p>
          )}

          {/* Bottom Cancel & Submit buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setFormError('');
              }}
              className="h-11 px-5 sm:px-6 bg-[#222222] text-[#F4F1EA] text-xs font-semibold tracking-[0.12em] uppercase hover:bg-[#3a3a3a] transition-colors"
            >
              CANCEL REVIEW
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingMedia}
              className="h-11 px-5 sm:px-7 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.12em] uppercase hover:bg-[#2a2a2a] transition-colors disabled:opacity-60 inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              SUBMIT REVIEW
            </button>
          </div>
        </form>
      )}

      {/* Published Reviews Feed */}
      {summary.total > 0 && (
        <div className="max-w-4xl mx-auto mt-8 space-y-6">
          {/* Filter & Sort Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EAE5DB]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRatingFilter(null);
                  setMediaOnly(false);
                }}
                className={`h-8 px-3 border text-xs transition-colors ${
                  ratingFilter === null && !mediaOnly
                    ? 'border-[#111111] bg-[#111111] text-[#F4F1EA]'
                    : 'border-[#D4CEC2] bg-white text-[#333333] hover:border-[#111111]'
                }`}
              >
                All ({summary.total})
              </button>
              {summary.withMediaCount > 0 && (
                <button
                  type="button"
                  onClick={() => setMediaOnly((v) => !v)}
                  className={`h-8 px-3 border text-xs transition-colors ${
                    mediaOnly
                      ? 'border-[#111111] bg-[#111111] text-[#F4F1EA]'
                      : 'border-[#D4CEC2] bg-white text-[#333333] hover:border-[#111111]'
                  }`}
                >
                  With Photos/Videos ({summary.withMediaCount})
                </button>
              )}
              {ratingFilter !== null && (
                <button
                  type="button"
                  onClick={() => setRatingFilter(null)}
                  className="h-8 px-3 border border-[#111111] bg-[#EFECE4] text-xs text-[#111111]"
                >
                  {ratingFilter} Stars ×
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="review-sort-select" className="text-xs text-[#666666]">
                Sort:
              </label>
              <select
                id="review-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ReviewSortOption)}
                className="h-8 px-2.5 border border-[#D4CEC2] bg-white text-xs text-[#111111] outline-none"
              >
                <option value="newest">Most Recent</option>
                <option value="highest">Highest Rating</option>
                <option value="helpful">Most Helpful</option>
              </select>
            </div>
          </div>

          {visibleReviews.length === 0 ? (
            <p className="text-center text-xs text-[#666666] py-8">
              No reviews match the selected filter.
            </p>
          ) : (
            <div className="divide-y divide-[#E3DDD2]">
              {visibleReviews.map((rev) => {
                const alreadyHelpful = helpfulIds.has(rev.id);
                return (
                  <article key={rev.id} className="py-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <StarRow rating={rev.rating} size="sm" />
                        {rev.verifiedBuyer && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#111111] text-[#F4F1EA] text-[10px] font-medium tracking-wider uppercase">
                            <CheckCircle2 className="w-3 h-3 text-[#B5A58D]" />
                            Verified Buyer
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#777777]">{formatReviewDate(rev.createdAt)}</span>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-[#111111]">{rev.title}</h3>
                      <p className="text-xs text-[#333333] leading-relaxed mt-1 whitespace-pre-wrap">
                        {rev.content}
                      </p>
                    </div>

                    {Array.isArray(rev.mediaUrls) && rev.mediaUrls.length > 0 && (
                      <div className="flex flex-wrap gap-2.5 pt-1">
                        {rev.mediaUrls.map((url, idx) => {
                          const mType = rev.mediaTypes?.[idx] === 'video' ? 'video' : 'image';
                          return (
                            <button
                              key={`${url}-${idx}`}
                              type="button"
                              onClick={() => setLightboxMedia({ url, type: mType })}
                              aria-label={`View review ${mType} ${idx + 1}`}
                              className="w-20 h-20 border border-[#D4CEC2] bg-white overflow-hidden hover:border-[#111111] transition-colors"
                            >
                              {mType === 'video' ? (
                                <video src={url} className="w-full h-full object-cover" muted />
                              ) : (
                                <img
                                  src={url}
                                  alt={`Customer photo ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {rev.adminReply && (
                      <div className="ml-3 pl-3.5 border-l-2 border-[#B5A58D] bg-[#FAF9F6] py-2.5 pr-3 space-y-1">
                        <p className="text-[11px] font-semibold text-[#111111] flex items-center gap-1.5">
                          <MessageSquare className="w-3 h-3 text-[#8A775C]" />
                          AVEZQARIO Studio Reply
                        </p>
                        <p className="text-xs text-[#444444] leading-relaxed">{rev.adminReply}</p>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <p className="text-xs font-medium text-[#555555]">{rev.displayName}</p>
                      <button
                        type="button"
                        disabled={alreadyHelpful}
                        onClick={() => handleHelpfulClick(rev.id)}
                        className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 border transition-colors ${
                          alreadyHelpful
                            ? 'border-[#111111] bg-[#EFECE4] text-[#111111]'
                            : 'border-[#D4CEC2] text-[#555555] hover:border-[#111111] hover:text-[#111111]'
                        }`}
                      >
                        <ThumbsUp className="w-3 h-3" />
                        <span>Helpful ({rev.helpfulCount || 0})</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal for Review Media */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-[#111111] p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxMedia(null)}
              aria-label="Close media preview"
              className="absolute top-3 right-3 z-10 w-8 h-8 bg-black/70 text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
            {lightboxMedia.type === 'video' ? (
              <video
                src={lightboxMedia.url}
                controls
                autoPlay
                className="w-full max-h-[80vh] object-contain"
              />
            ) : (
              <img
                src={lightboxMedia.url}
                alt="Expanded customer review"
                className="w-full max-h-[80vh] object-contain"
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
