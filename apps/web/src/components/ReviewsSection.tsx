import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  REVIEW_BASIS_LABELS,
  REVIEW_CATEGORIES,
  REVIEW_CATEGORY_LABELS,
  reviewSchema,
  toFieldErrors,
  type ReviewCategory,
  type ReviewEligibility,
  type ReviewInput,
  type ReviewItem,
} from '@urcst/shared';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import { t, tNode } from '../i18n';
import { Badge } from './Badge';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { ContentReportDialog } from './ContentReportDialog';
import { Field } from './Field';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { PickGroup } from './PickGroup';
import { ErrorState, Skeleton } from './StateBlocks';
import { StarInput, Stars, useAction } from './Workflow';

const PAGE_SIZE = 5;
type Sort = 'newest' | 'highest' | 'lowest';

const SORTS: { value: Sort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'highest', label: 'Highest rated' },
  { value: 'lowest', label: 'Lowest rated' },
];

type Draft = Omit<ReviewInput, 'rating'> & { rating: number | null };

const EMPTY: Draft = { rating: null, body: '' };

export function ReviewForm({
  propertyId,
  title,
  initial,
  reviewId,
  onClose,
}: {
  propertyId: string;
  title: string;
  initial?: ReviewInput;
  reviewId?: string;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, run } = useAction();

  async function save() {
    const parsed = reviewSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    const done = await run(
      (): Promise<unknown> =>
        reviewId ? api.editReview(reviewId, parsed.data) : api.writeReview(propertyId, parsed.data),
      reviewId ? 'Your review was updated.' : 'Thank you. Your review is now on the listing.',
      { keys: [['reviews'], ['my-reviews']] },
    );
    if (done) onClose();
  }

  return (
    <Modal
      wide
      title={reviewId ? t('Edit your review') : t('Review {title}', { title })}
      icon="star"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {reviewId ? t('Save changes') : t('Publish review')}
          </Button>
        </>
      }
    >
      <StarInput
        label={t('Overall rating')}
        value={draft.rating}
        error={errors.rating}
        onChange={(rating) => setDraft({ ...draft, rating })}
      />
      <details className="rounded-md border border-line p-3">
        <summary className="min-h-11 cursor-pointer content-center font-semibold">
          {t('Rate the details (optional)')}
        </summary>
        <div className="mt-2 flex flex-col gap-3">
          {REVIEW_CATEGORIES.map((category) => (
            <StarInput
              key={category}
              optional
              label={REVIEW_CATEGORY_LABELS[category]}
              value={draft[category] ?? null}
              error={errors[category]}
              onChange={(value) => setDraft({ ...draft, [category]: value })}
            />
          ))}
        </div>
      </details>
      <Field
        id="review-body"
        label={t('Your review')}
        required
        rows={5}
        maxLength={2000}
        value={draft.body}
        placeholder={t('What was it like? Mention water, power, safety and the landlord.')}
        help={t('Be fair and specific. Do not share phone numbers or other private details.')}
        error={errors.body}
        onChange={(body) => setDraft({ ...draft, body })}
      />
    </Modal>
  );
}

function Distribution({
  distribution,
  count,
}: {
  distribution: Record<string, number>;
  count: number;
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {['5', '4', '3', '2', '1'].map((star) => {
        const amount = distribution[star] ?? 0;
        const share = count ? Math.round((amount / count) * 100) : 0;
        return (
          <li key={star} className="flex items-center gap-2 text-sm">
            <span className="w-14 flex-none">{t('{stars} stars', { stars: star })}</span>
            <span
              className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"
              aria-hidden="true"
            >
              <span
                className="block h-full rounded-full bg-amber-text"
                style={{ width: `${share}%` }}
              />
            </span>
            <span className="num w-8 flex-none text-right">{amount}</span>
          </li>
        );
      })}
    </ul>
  );
}

function ReviewCard({
  review,
  canReport,
  onReport,
}: {
  review: ReviewItem;
  canReport: boolean;
  onReport: () => void;
}) {
  const categories = Object.entries(review.categories) as [ReviewCategory, number][];
  return (
    <li className="list-item flex flex-col gap-2 border-b border-line py-4 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <b>{review.author}</b>
          <Badge
            tone={review.basis === 'TENANT' ? 'approved' : 'neutral'}
            icon={review.basis === 'TENANT' ? 'home' : 'eye'}
          >
            {tNode(REVIEW_BASIS_LABELS[review.basis])}
          </Badge>
          {review.mine && <Badge tone="new">{t('Your review')}</Badge>}
        </span>
        <span className="t-support">
          {tNode(formatDate(review.createdAt))}
          {review.editedAt && ` · ${t('edited')}`}
        </span>
      </div>
      <Stars value={review.rating} />
      <p className="m-0 whitespace-pre-line">{review.body}</p>
      {categories.length > 0 && (
        <dl className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {categories.map(([key, value]) => (
            <div key={key} className="flex gap-1">
              <dt className="text-muted">{tNode(REVIEW_CATEGORY_LABELS[key])}:</dt>
              <dd className="m-0 font-semibold">{t('{stars} of 5', { stars: value })}</dd>
            </div>
          ))}
        </dl>
      )}
      {canReport && !review.mine && (
        <button type="button" className="link-btn self-start" onClick={onReport}>
          <Icon name="flag" /> {t('Report this review')}
        </button>
      )}
    </li>
  );
}

function MyReviewControls({
  propertyId,
  title,
  eligibility,
}: {
  propertyId: string;
  title: string;
  eligibility: ReviewEligibility;
}) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { run } = useAction();
  const mine = eligibility.mine;

  if (mine) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {mine.status !== 'PUBLISHED' && (
          <p className="t-support m-0">
            {t('An administrator hid your review. You can still edit or delete it.')}
          </p>
        )}
        <Button variant="secondary" icon="edit" onClick={() => setEditing(true)}>
          {t('Edit your review')}
        </Button>
        <Button variant="danger-outline" icon="trash" onClick={() => setDeleting(true)}>
          {t('Delete')}
        </Button>
        {editing && (
          <ReviewForm
            propertyId={propertyId}
            title={title}
            initial={mine}
            reviewId={mine.id}
            onClose={() => setEditing(false)}
          />
        )}
        {deleting && (
          <ConfirmDialog
            title={t('Delete your review?')}
            body={t('Your review and rating will be removed from this listing.')}
            confirm={t('Delete review')}
            tone="danger"
            icon="trash"
            onCancel={() => setDeleting(false)}
            onConfirm={() => {
              setDeleting(false);
              void run(() => api.deleteReview(mine.id), 'Your review was deleted.', {
                keys: [['reviews'], ['my-reviews']],
              });
            }}
          />
        )}
      </div>
    );
  }
  if (!eligibility.canReview) {
    return eligibility.reason ? <p className="t-support m-0">{tNode(eligibility.reason)}</p> : null;
  }
  return (
    <>
      <Button icon="star" onClick={() => setEditing(true)}>
        {t('Write a review')}
      </Button>
      <p className="t-support m-0">
        {eligibility.basis === 'TENANT'
          ? t('Your review will show "Verified tenant".')
          : t('Your review will show "Visited the property".')}
      </p>
      {editing && (
        <ReviewForm propertyId={propertyId} title={title} onClose={() => setEditing(false)} />
      )}
    </>
  );
}

/** Ratings and reviews on a listing, from students who rented or visited it. */
export function ReviewsSection({ propertyId, title }: { propertyId: string; title: string }) {
  const { user } = useAuth();
  const [sort, setSort] = useState<Sort>('newest');
  const [pages, setPages] = useState(1);
  const [reporting, setReporting] = useState<ReviewItem | null>(null);
  const reviews = useQuery({
    queryKey: ['reviews', propertyId, sort, pages],
    queryFn: () => api.propertyReviews(propertyId, sort, 1, PAGE_SIZE * pages),
    placeholderData: keepPreviousData,
  });
  const eligibility = useQuery({
    queryKey: ['reviews', propertyId, 'eligibility', user?.id],
    queryFn: () => api.reviewEligibility(propertyId),
    enabled: user?.role === 'STUDENT',
  });

  function body() {
    if (reviews.isPending) {
      return (
        <div role="status" aria-busy="true" aria-label={t('Loading reviews')}>
          <Skeleton height={120} />
        </div>
      );
    }
    if (reviews.isError) {
      return (
        <ErrorState
          title={t('Reviews could not be loaded.')}
          text={t('Check your connection, then try again.')}
          actions={
            <Button icon="refresh" onClick={() => void reviews.refetch()}>
              {t('Try again')}
            </Button>
          }
        />
      );
    }
    const { summary, items, total } = reviews.data;
    const categories = Object.entries(summary.categories) as [ReviewCategory, number][];
    return (
      <>
        {summary.count === 0 ? (
          <p className="m-0">
            {t('No reviews yet. Students who rented or visited this place can review it.')}
          </p>
        ) : (
          <div className="grid gap-5 md:grid-cols-[minmax(0,14rem)_1fr]">
            <div className="flex flex-col gap-1">
              <span className="num text-[2.25rem] leading-none font-semibold">
                {summary.average?.toFixed(1)}
              </span>
              <Stars value={summary.average ?? 0} />
              <span className="t-support">{t('{count} reviews', { count: summary.count })}</span>
            </div>
            <Distribution distribution={summary.distribution} count={summary.count} />
            {categories.length > 0 && (
              <dl className="m-0 grid gap-x-6 gap-y-1 sm:grid-cols-2 md:col-span-2">
                {categories.map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-2 border-b border-line py-1.5">
                    <dt>{tNode(REVIEW_CATEGORY_LABELS[key])}</dt>
                    <dd className="num m-0 font-semibold">
                      {t('{stars} of 5', { stars: value.toFixed(1) })}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}
        {summary.count > 1 && (
          <PickGroup
            label={t('Sort reviews')}
            value={sort}
            options={SORTS}
            compact
            onChange={(value) => {
              setSort(value);
              setPages(1);
            }}
          />
        )}
        {items.length > 0 && (
          <ul className="m-0 list-none p-0">
            {items.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                canReport={Boolean(user)}
                onReport={() => setReporting(review)}
              />
            ))}
          </ul>
        )}
        {items.length < total && (
          <Button variant="secondary" onClick={() => setPages(pages + 1)}>
            {t('Show more reviews')}
          </Button>
        )}
      </>
    );
  }

  return (
    <section className="panel" id="sec-reviews" aria-labelledby="reviews-h">
      <h2 className="t-card" id="reviews-h">
        {t('Reviews')}
      </h2>
      <p className="t-support">
        {t(
          'Reviews come from students with an accepted application ("Verified tenant") or a completed viewing ("Visited the property").',
        )}
      </p>
      <div className="flex flex-col gap-4">
        {eligibility.data && (
          <MyReviewControls propertyId={propertyId} title={title} eligibility={eligibility.data} />
        )}
        {body()}
      </div>
      {reporting && (
        <ContentReportDialog
          title={t('Report a review')}
          intro={t(
            'Tell administrators what is wrong with this review. The author will not see your name.',
          )}
          send={(input) => api.reportReview(reporting.id, input)}
          onClose={() => setReporting(null)}
        />
      )}
    </section>
  );
}
