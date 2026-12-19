import type { ProductReview } from '../types';

export type ReviewSortOption = 'newest' | 'highest' | 'helpful';

export interface ReviewBreakdownRow {
  rating: 5 | 4 | 3 | 2 | 1;
  count: number;
  percent: number;
}

export interface ReviewSummary {
  total: number;
  average: number;
  withMediaCount: number;
  breakdown: ReviewBreakdownRow[];
}

export interface ReviewFormDraft {
  rating: number;
  title: string;
  content: string;
  displayName: string;
  email: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function computeReviewSummary(reviews: ProductReview[]): ReviewSummary {
  const published = reviews.filter((r) => r.status === 'published');
  const total = published.length;
  const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  let withMediaCount = 0;

  for (const rev of published) {
    const clamped = Math.min(5, Math.max(1, Math.round(rev.rating))) as 1 | 2 | 3 | 4 | 5;
    counts[clamped] += 1;
    sum += clamped;
    if (Array.isArray(rev.mediaUrls) && rev.mediaUrls.length > 0) {
      withMediaCount += 1;
    }
  }

  const breakdown: ReviewBreakdownRow[] = ([5, 4, 3, 2, 1] as const).map((star) => ({
    rating: star,
    count: counts[star],
    percent: total > 0 ? Math.round((counts[star] / total) * 100) : 0,
  }));

  return {
    total,
    average: total > 0 ? Number((sum / total).toFixed(1)) : 0,
    withMediaCount,
    breakdown,
  };
}

export function filterAndSortReviews(
  reviews: ProductReview[],
  options: {
    ratingFilter?: number | null;
    mediaOnly?: boolean;
    sortBy?: ReviewSortOption;
  },
): ProductReview[] {
  const { ratingFilter = null, mediaOnly = false, sortBy = 'newest' } = options;

  const filtered = reviews.filter((r) => {
    if (r.status !== 'published') return false;
    if (ratingFilter !== null && Math.round(r.rating) !== ratingFilter) return false;
    if (mediaOnly && (!Array.isArray(r.mediaUrls) || r.mediaUrls.length === 0)) return false;
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'highest') {
      if (b.rating !== a.rating) return b.rating - a.rating;
    } else if (sortBy === 'helpful') {
      if ((b.helpfulCount || 0) !== (a.helpfulCount || 0)) {
        return (b.helpfulCount || 0) - (a.helpfulCount || 0);
      }
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function validateReviewInput(draft: ReviewFormDraft): string | null {
  if (!Number.isInteger(draft.rating) || draft.rating < 1 || draft.rating > 5) {
    return 'Please select a star rating between 1 and 5.';
  }
  const title = draft.title.trim();
  if (title.length < 1) {
    return 'Please give your review a title.';
  }
  if (title.length > 100) {
    return 'Review title must be 100 characters or fewer.';
  }
  const content = draft.content.trim();
  if (content.length < 2) {
    return 'Please write a short review comment.';
  }
  if (content.length > 2000) {
    return 'Review content must be 2,000 characters or fewer.';
  }
  const displayName = draft.displayName.trim();
  if (displayName.length < 1 || displayName.length > 80) {
    return 'Please enter your display name.';
  }
  const email = draft.email.trim();
  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    return 'Please enter a valid email address.';
  }
  return null;
}
