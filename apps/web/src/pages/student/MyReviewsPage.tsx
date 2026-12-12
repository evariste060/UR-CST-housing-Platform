import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { REVIEW_BASIS_LABELS, type MyReview } from '@urcst/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/Badge';
import { Button, buttonClass } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pagination } from '../../components/Pagination';
import { ReviewForm } from '../../components/ReviewsSection';
import { EmptyState, ErrorState } from '../../components/StateBlocks';
import {
  ListSkeleton,
  PageHeader,
  ReviewStatusBadge,
  Stars,
  useAction,
} from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { t, tNode } from '../../i18n';

const PAGE_SIZE = 10;

function MyReviewRow({ review }: { review: MyReview }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { run } = useAction();
  return (
    <li className="list-item flex flex-col gap-2 rounded-lg border border-line bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="flex flex-col">
          {review.property.visible ? (
            <Link className="font-semibold" to={`/properties/${review.property.id}`}>
              {review.property.title}
            </Link>
          ) : (
            <b>{review.property.title}</b>
          )}
          <span className="t-support">
            {tNode(formatDate(review.createdAt))}
            {review.editedAt && ` · ${t('edited')}`}
          </span>
        </span>
        <span className="flex flex-wrap gap-2">
          <ReviewStatusBadge status={review.status} />
          <Badge tone="neutral">{tNode(REVIEW_BASIS_LABELS[review.basis])}</Badge>
        </span>
      </div>
      <Stars value={review.rating} />
      <p className="m-0 whitespace-pre-line">{review.body}</p>
      {review.moderationNote && review.status !== 'PUBLISHED' && (
        <p className="notice warn m-0">
          {t('Administrator note:')} {review.moderationNote}
        </p>
      )}
      {review.status !== 'REMOVED' && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon="edit" onClick={() => setEditing(true)}>
            {t('Edit')}
          </Button>
          <Button size="sm" variant="danger-outline" icon="trash" onClick={() => setDeleting(true)}>
            {t('Delete')}
          </Button>
        </div>
      )}
      {editing && (
        <ReviewForm
          propertyId={review.property.id}
          title={review.property.title}
          reviewId={review.id}
          initial={review}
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
            void run(() => api.deleteReview(review.id), 'Your review was deleted.', {
              keys: [['my-reviews'], ['reviews']],
            });
          }}
        />
      )}
    </li>
  );
}

export function MyReviewsPage() {
  const [page, setPage] = useState(1);
  const { data, isError, refetch } = useQuery({
    queryKey: ['my-reviews', page],
    queryFn: () => api.myReviews(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  function content() {
    if (isError) {
      return (
        <ErrorState
          title={t('Your reviews could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading your reviews')} />;
    if (data.items.length === 0) {
      return (
        <EmptyState
          icon="star"
          title={t('No reviews yet')}
          text={t(
            'After a completed viewing or an accepted application, you can review the place from its listing.',
          )}
          actions={
            <Link className={buttonClass()} to="/student/viewings?scope=past">
              {t('See past viewings')}
            </Link>
          }
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {data.items.map((review) => (
            <MyReviewRow key={review.id} review={review} />
          ))}
        </ul>
        {data.total > PAGE_SIZE && (
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={data.total}
            noun={t('reviews')}
            label={t('Review pages')}
            onChange={setPage}
          />
        )}
      </div>
    );
  }

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('My reviews')}
        intro={t('Reviews you have written. You can edit or delete them at any time.')}
      />
      {content()}
    </main>
  );
}
