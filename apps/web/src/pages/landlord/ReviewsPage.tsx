import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { REVIEW_BASIS_LABELS } from '@urcst/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState } from '../../components/StateBlocks';
import { ListSkeleton, PageHeader, ReviewStatusBadge, Stars } from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { t, tNode } from '../../i18n';

const PAGE_SIZE = 10;

export function LandlordReviewsPage() {
  const [page, setPage] = useState(1);
  const { data, isError, refetch } = useQuery({
    queryKey: ['landlord', 'reviews', page],
    queryFn: () => api.landlordReviews(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  function content() {
    if (isError) {
      return (
        <ErrorState
          title={t('Reviews could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading reviews')} />;
    if (data.items.length === 0) {
      return (
        <EmptyState
          icon="star"
          title={t('No reviews yet')}
          text={t('Students who rent or visit your rooms can review them.')}
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        {data.average !== null && (
          <p className="m-0 flex flex-wrap items-center gap-2">
            <span className="num text-[1.75rem] font-semibold">{data.average.toFixed(1)}</span>
            <Stars value={data.average} />
            <span className="t-support">{t('{count} reviews', { count: data.total })}</span>
          </p>
        )}
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {data.items.map((review) => (
            <li
              key={review.id}
              className="list-item flex flex-col gap-2 rounded-lg border border-line bg-card p-4"
            >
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
                  <Badge tone="neutral">{tNode(REVIEW_BASIS_LABELS[review.basis])}</Badge>
                  {review.status !== 'PUBLISHED' && <ReviewStatusBadge status={review.status} />}
                </span>
              </div>
              <Stars value={review.rating} />
              <p className="m-0 whitespace-pre-line">{review.body}</p>
            </li>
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
        title={t('Reviews of your listings')}
        intro={t(
          'What students say. You cannot change reviews. If one breaks the rules, make a claim about it from the listing.',
        )}
      />
      {content()}
    </main>
  );
}
