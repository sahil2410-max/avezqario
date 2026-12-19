import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Mail,
  MessageSquare,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type { Product, ProductReview, ReviewContact } from '../../types';

interface ReviewsManagerViewProps {
  reviews: ProductReview[];
  reviewContacts: Record<string, ReviewContact>;
  products: Product[];
  onModerateReview: (
    reviewId: string,
    patch: {
      status?: 'published' | 'hidden';
      verifiedBuyer?: boolean;
      adminReply?: string;
    },
  ) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
}

export function ReviewsManagerView({
  reviews,
  reviewContacts,
  products,
  onModerateReview,
  onDeleteReview,
}: ReviewsManagerViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [ratingFilter, setRatingFilter] = useState<'all' | number>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const productLookup = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const metrics = useMemo(() => {
    const total = reviews.length;
    const published = reviews.filter((r) => r.status === 'published').length;
    const verified = reviews.filter((r) => r.verifiedBuyer).length;
    const avg =
      total > 0
        ? (reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(1)
        : '0.0';
    return { total, published, verified, avg };
  }, [reviews]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reviews.filter((rev) => {
      if (statusFilter !== 'all' && rev.status !== statusFilter) return false;
      if (ratingFilter !== 'all' && Math.round(rev.rating) !== ratingFilter) return false;
      if (!q) return true;
      const contactEmail = reviewContacts[rev.id]?.email || '';
      return (
        rev.productName.toLowerCase().includes(q) ||
        rev.title.toLowerCase().includes(q) ||
        rev.content.toLowerCase().includes(q) ||
        rev.displayName.toLowerCase().includes(q) ||
        contactEmail.toLowerCase().includes(q)
      );
    });
  }, [reviews, reviewContacts, statusFilter, ratingFilter, query]);

  const handleSaveReply = async (rev: ProductReview) => {
    const replyText = (replyDrafts[rev.id] ?? rev.adminReply ?? '').trim();
    setBusyId(rev.id);
    try {
      await onModerateReview(rev.id, { adminReply: replyText });
      setEditingReplyId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#111111]">
          Customer Reviews Manager
        </h1>
        <p className="text-xs text-[#666666] mt-0.5">
          Moderate PDP customer reviews, mark Verified Buyers, reply as AVEZQARIO Studio, or hide/remove spam.
        </p>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
          <p className="text-[11px] text-[#666666]">Total Reviews</p>
          <p className="font-display text-xl font-semibold text-[#111111] mt-1 tabular-nums">
            {metrics.total}
          </p>
        </div>
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
          <p className="text-[11px] text-[#666666]">Average Store Rating</p>
          <p className="font-display text-xl font-semibold text-[#111111] mt-1 tabular-nums">
            {metrics.avg} / 5.0
          </p>
        </div>
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
          <p className="text-[11px] text-[#666666]">Published Live</p>
          <p className="font-display text-xl font-semibold text-[#111111] mt-1 tabular-nums">
            {metrics.published}
          </p>
        </div>
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
          <p className="text-[11px] text-[#666666]">Verified Buyers</p>
          <p className="font-display text-xl font-semibold text-[#111111] mt-1 tabular-nums">
            {metrics.verified}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search product, review title, customer name or email..."
            className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#D4CEC2] bg-[#FAF9F6] text-xs outline-none focus:border-[#111111]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'hidden')}
          aria-label="Filter by review status"
          className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="hidden">Hidden</option>
        </select>

        <select
          value={ratingFilter === 'all' ? 'all' : String(ratingFilter)}
          onChange={(e) =>
            setRatingFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
          }
          aria-label="Filter by star rating"
          className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs outline-none"
        >
          <option value="all">All Ratings</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="3">3 Stars</option>
          <option value="2">2 Stars</option>
          <option value="1">1 Star</option>
        </select>
      </div>

      {/* Review Moderation List */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#666666]">
            No product reviews found yet. Customers can submit reviews directly on any Product Detail Page.
          </div>
        ) : (
          <div className="divide-y divide-[#EFECE4]">
            {filtered.map((rev) => {
              const contact = reviewContacts[rev.id];
              const product = productLookup.get(rev.productId);
              const isBusy = busyId === rev.id;
              const isReplying = editingReplyId === rev.id;

              return (
                <div key={rev.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= rev.rating
                                  ? 'text-[#EAB308] fill-[#EAB308]'
                                  : 'text-[#D4CEC2]'
                              }`}
                            />
                          ))}
                        </span>
                        <span className="text-xs font-semibold text-[#111111]">
                          {product?.name || rev.productName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            rev.status === 'published'
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#F3F4F6] text-[#4B5563]'
                          }`}
                        >
                          {rev.status}
                        </span>
                        {rev.verifiedBuyer && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#111111] text-[#F4F1EA] text-[10px] font-semibold">
                            <CheckCircle2 className="w-2.5 h-2.5 text-[#B5A58D]" />
                            Verified Buyer
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-semibold text-[#111111]">{rev.title}</h3>
                      <p className="text-xs text-[#444444] leading-relaxed">{rev.content}</p>

                      {rev.mediaUrls.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {rev.mediaUrls.map((url, idx) => (
                            <a
                              key={`${url}-${idx}`}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-14 h-14 border border-[#D4CEC2] rounded overflow-hidden block"
                            >
                              {rev.mediaTypes[idx] === 'video' ? (
                                <video src={url} className="w-full h-full object-cover" muted />
                              ) : (
                                <img
                                  src={url}
                                  alt="Customer review media"
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </a>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#666666] pt-1">
                        <span>By {rev.displayName}</span>
                        {contact?.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3 h-3" />
                            {contact.email}
                          </span>
                        )}
                        <span>{new Date(rev.createdAt).toLocaleDateString('en-IN')}</span>
                        <span>Helpful: {rev.helpfulCount}</span>
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(rev.id);
                          try {
                            await onModerateReview(rev.id, {
                              verifiedBuyer: !rev.verifiedBuyer,
                            });
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-8 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-[11px] font-medium hover:border-[#111111]"
                      >
                        {rev.verifiedBuyer ? 'Unmark Verified' : 'Mark Verified Buyer'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(rev.id);
                          try {
                            await onModerateReview(rev.id, {
                              status: rev.status === 'published' ? 'hidden' : 'published',
                            });
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-8 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-[11px] font-medium inline-flex items-center gap-1 hover:border-[#111111]"
                      >
                        {rev.status === 'published' ? (
                          <>
                            <EyeOff className="w-3 h-3" /> Hide
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" /> Publish
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingReplyId(isReplying ? null : rev.id);
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [rev.id]: prev[rev.id] ?? rev.adminReply ?? '',
                          }));
                        }}
                        className="h-8 px-2.5 rounded-lg border border-[#D4CEC2] bg-[#FAF9F6] text-[11px] font-medium inline-flex items-center gap-1 hover:border-[#111111]"
                      >
                        <MessageSquare className="w-3 h-3" />
                        {rev.adminReply ? 'Edit Reply' : 'Reply'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Delete review by ${rev.displayName}`}
                        onClick={async () => {
                          setBusyId(rev.id);
                          try {
                            await onDeleteReview(rev.id);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-8 px-2.5 rounded-lg border border-[#E2B4B4] text-[#9E2A2B] bg-white text-[11px] inline-flex items-center gap-1 hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {rev.adminReply && !isReplying && (
                    <div className="rounded-lg border border-[#E3DDD2] bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#444444]">
                      <span className="font-semibold text-[#111111]">Studio Reply:</span>{' '}
                      {rev.adminReply}
                    </div>
                  )}

                  {isReplying && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        value={replyDrafts[rev.id] ?? ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                        }
                        maxLength={1000}
                        placeholder="Write an official AVEZQARIO Studio response..."
                        className="flex-1 h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs outline-none focus:border-[#111111]"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSaveReply(rev)}
                        className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold hover:bg-[#2a2a2a]"
                      >
                        Save Reply
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
