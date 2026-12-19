import test from 'node:test';
import assert from 'node:assert/strict';
import { computeReviewSummary, filterAndSortReviews, validateReviewInput } from './reviews';
import type { ProductReview } from '../types';

const SAMPLE_REVIEWS: ProductReview[] = [
  {
    id: 'rev-1',
    productId: 'prod-1',
    productName: 'Obsidian Tee',
    rating: 5,
    title: 'Heavy 280 GSM drape is unreal',
    content: 'Collar sits super clean and boxy fit looks tailored.',
    displayName: 'Rohan M.',
    mediaUrls: ['/uploads/reviews/sample.jpg'],
    mediaTypes: ['image'],
    verifiedBuyer: true,
    status: 'published',
    helpfulCount: 4,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'rev-2',
    productId: 'prod-1',
    productName: 'Obsidian Tee',
    rating: 4,
    title: 'Great fabric, sizing runs slightly boxy',
    content: 'Ordered M and love the sleeve length.',
    displayName: 'Dev K.',
    mediaUrls: [],
    mediaTypes: [],
    verifiedBuyer: false,
    status: 'published',
    helpfulCount: 9,
    createdAt: '2026-12-12T10:00:00.000Z',
    updatedAt: '2026-12-12T10:00:00.000Z',
  },
  {
    id: 'rev-3',
    productId: 'prod-1',
    productName: 'Obsidian Tee',
    rating: 1,
    title: 'Hidden spam',
    content: 'Spam review',
    displayName: 'Bot',
    mediaUrls: [],
    mediaTypes: [],
    verifiedBuyer: false,
    status: 'hidden',
    helpfulCount: 0,
    createdAt: '2026-12-14T10:00:00.000Z',
    updatedAt: '2026-12-14T10:00:00.000Z',
  },
];

test('computeReviewSummary ignores hidden reviews and computes average & breakdown', () => {
  const summary = computeReviewSummary(SAMPLE_REVIEWS);
  assert.equal(summary.total, 2);
  assert.equal(summary.average, 4.5);
  assert.equal(summary.withMediaCount, 1);
  assert.equal(summary.breakdown.find((b) => b.rating === 5)?.percent, 50);
  assert.equal(summary.breakdown.find((b) => b.rating === 4)?.percent, 50);
  assert.equal(summary.breakdown.find((b) => b.rating === 1)?.count, 0);
});

test('filterAndSortReviews filters by rating, mediaOnly, and sorts accurately', () => {
  const byHelpful = filterAndSortReviews(SAMPLE_REVIEWS, { sortBy: 'helpful' });
  assert.equal(byHelpful.length, 2);
  assert.equal(byHelpful[0].id, 'rev-2');

  const withPhotos = filterAndSortReviews(SAMPLE_REVIEWS, { mediaOnly: true });
  assert.equal(withPhotos.length, 1);
  assert.equal(withPhotos[0].id, 'rev-1');

  const fourStar = filterAndSortReviews(SAMPLE_REVIEWS, { ratingFilter: 4 });
  assert.equal(fourStar.length, 1);
  assert.equal(fourStar[0].id, 'rev-2');
});

test('validateReviewInput checks rating, title, content, name, and email', () => {
  assert.match(
    validateReviewInput({
      rating: 0,
      title: 'Nice',
      content: 'Great tee',
      displayName: 'Aarav',
      email: 'a@example.com',
    }) || '',
    /rating/i,
  );
  assert.match(
    validateReviewInput({
      rating: 5,
      title: 'Nice',
      content: 'Great tee',
      displayName: 'Aarav',
      email: 'not-an-email',
    }) || '',
    /email/i,
  );
  assert.equal(
    validateReviewInput({
      rating: 5,
      title: 'Clean boxy fit',
      content: 'Amazing fabric weight and stitch quality.',
      displayName: 'Aarav S.',
      email: 'aarav@example.com',
    }),
    null,
  );
});
