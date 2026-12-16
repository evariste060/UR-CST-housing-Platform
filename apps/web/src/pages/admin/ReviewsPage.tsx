import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { REVIEW_BASIS_LABELS, type AdminReviewItem } from '@urcst/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ADMIN_PAGE_SIZE, useAdminAction } from '../../admin/queries';
import { CountTabs } from '../../admin/Tabs';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState } from '../../components/StateBlocks';
import {
  ListSkeleton,
  PageHeader,
  ReviewStatusBadge,
  Stars,
  Timeline,
} from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { t, tNode } from '../../i18n';

type Status = 'reported' | 'PUBLISHED' | 'HIDDEN' | 'REMOVED';
type Action = 'HIDE' | 'RESTORE' | 'REMOVE';

const ACTION_COPY: Record<
  Action,
  { title: string; body: string; confirm: string; success: string }
> = {
  HIDE: {
    title: 'Hide this review?',
    body: 'It stops counting towards the rating. The author is told and can still edit it.',
    confirm: 'Hide review',
    success: 'Review hidden.',
  },
  RESTORE: {
    title: 'Show this review again?',
    body: 'It counts towards the rating again.',
    confirm: 'Restore review',
    success: 'Review restored.',
  },
  REMOVE: {
    title: 'Remove this review?',
    body: 'Use this for reviews that clearly break the rules. The author cannot edit it any more.',
    confirm: 'Remove review',
    success: 'Review removed.',
  },
};

function ReviewRow({ review }: { review: AdminReviewItem }) {
  const [action, setAction] = useState<Action | null>(null);
  const act = useAdminAction((input: { action: Action; note: string }) =>
    api.moderateReview(review.id, input),
  );
  const copy = action ? ACTION_COPY[action] : null;
  return (
    <li className="list-item flex flex-col gap-2 rounded-lg border border-line bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="flex flex-col">
          <Link className="font-semibold" to={`/properties/${review.property.id}`}>
            {review.property.title}
          </Link>
          <span className="t-support">
            {review.author} · {tNode(formatDate(review.createdAt))}
          </span>
        </span>
        <span className="flex flex-wrap gap-2">
          <ReviewStatusBadge status={review.status} />
          <Badge tone="neutral">{tNode(REVIEW_BASIS_LABELS[review.basis])}</Badge>
          {review.openReports > 0 && (
            <Badge tone="pending" icon="flag">
              {t('{count} claims', { count: review.openReports })}
            </Badge>
          )}
        </span>
      </div>
      <Stars value={review.rating} />
      <p className="m-0 whitespace-pre-line">{review.body}</p>
      <div className="flex flex-wrap gap-2">
        {review.status === 'PUBLISHED' && (
          <Button size="sm" variant="secondary" icon="eyeoff" onClick={() => setAction('HIDE')}>
            {t('Hide')}
          </Button>
        )}
        {review.status !== 'PUBLISHED' && review.status !== 'DELETED' && (
          <Button size="sm" variant="secondary" icon="eye" onClick={() => setAction('RESTORE')}>
            {t('Restore')}
          </Button>
        )}
        {review.status !== 'REMOVED' && review.status !== 'DELETED' && (
          <Button
            size="sm"
            variant="danger-outline"
            icon="trash"
            onClick={() => setAction('REMOVE')}
          >
            {t('Remove')}
          </Button>
        )}
      </div>
      {review.history.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-blue-700">
            {t('History')}
          </summary>
          <Timeline
            items={review.history.map((item) => ({
              label: item.action,
              note: item.note,
              at: item.createdAt,
            }))}
          />
        </details>
      )}
      {action && copy && (
        <ConfirmDialog
          title={copy.title}
          body={copy.body}
          confirm={copy.confirm}
          tone={action === 'RESTORE' ? 'success' : 'danger'}
          icon="star"
          field={{ label: 'Note', required: 'Please add a short note.' }}
          onCancel={() => setAction(null)}
          onConfirm={(note) => {
            const chosen = action;
            setAction(null);
            act({ action: chosen, note }, copy.success);
          }}
        />
      )}
    </li>
  );
}

export function AdminReviewsPage() {
  const [status, setStatus] = useState<Status>('reported');
  const [page, setPage] = useState(1);
  const { data, isError, refetch } = useQuery({
    queryKey: ['admin', 'reviews', status, page],
    queryFn: () => api.adminReviews(status, page, ADMIN_PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('Reviews')}
        intro={t(
          'Moderate reviews that students made claims about, and any review on the platform.',
        )}
      />
      <div className="mb-4">
        <CountTabs
          label={t('Review status')}
          value={status}
          options={[
            { value: 'reported', label: 'With claims' },
            { value: 'PUBLISHED', label: 'Published' },
            { value: 'HIDDEN', label: 'Hidden' },
            { value: 'REMOVED', label: 'Removed' },
          ]}
          counts={data?.counts}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </div>
      {isError ? (
        <ErrorState
          title={t('Reviews could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      ) : !data ? (
        <ListSkeleton label={t('Loading reviews')} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon="star"
          title={t('Nothing here')}
          text={
            status === 'reported'
              ? t('No reviews are waiting for moderation.')
              : t('No reviews match this filter.')
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {data.items.map((review) => (
              <ReviewRow key={review.id} review={review} />
            ))}
          </ul>
          {data.total > ADMIN_PAGE_SIZE && (
            <Pagination
              page={page}
              pageSize={ADMIN_PAGE_SIZE}
              total={data.total}
              noun={t('reviews')}
              label={t('Review pages')}
              onChange={setPage}
            />
          )}
        </div>
      )}
    </main>
  );
}
