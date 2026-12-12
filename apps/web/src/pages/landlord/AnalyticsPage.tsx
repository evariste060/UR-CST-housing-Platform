import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button';
import { EmptyState, ErrorState } from '../../components/StateBlocks';
import { ListSkeleton, PageHeader } from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatNumber } from '../../lib/format';
import { t, tNode } from '../../i18n';

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line bg-card p-4">
      <span className="t-support">{tNode(label)}</span>
      <span className="num text-[1.75rem] leading-none font-semibold">{value}</span>
      {hint && <span className="t-support">{tNode(hint)}</span>}
    </div>
  );
}

export function LandlordAnalyticsPage() {
  const { data, isError, refetch } = useQuery({
    queryKey: ['landlord', 'analytics'],
    queryFn: api.landlordAnalytics,
  });

  function content() {
    if (isError) {
      return (
        <ErrorState
          title={t('Your numbers could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading')} />;
    const { totals, properties } = data;
    return (
      <div className="flex flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Listing views" value={formatNumber(totals.views)} />
          <Tile label="Saved by students" value={formatNumber(totals.saves)} />
          <Tile label="Inquiries" value={formatNumber(totals.inquiries)} />
          <Tile
            label="Viewings"
            value={formatNumber(totals.viewings)}
            hint={t('{count} upcoming', { count: totals.upcomingViewings })}
          />
          <Tile
            label="Applications"
            value={formatNumber(totals.applications)}
            hint={t('{count} open', { count: totals.openApplications })}
          />
          <Tile
            label="Average rating"
            value={totals.averageRating === null ? '–' : `${totals.averageRating.toFixed(1)} / 5`}
          />
        </div>
        {properties.length === 0 ? (
          <EmptyState
            icon="building"
            title={t('No listings yet')}
            text={t('Numbers appear once you submit a listing.')}
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line bg-card">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{t('Numbers for each listing')}</caption>
              <thead>
                <tr className="border-b border-line">
                  {[
                    'Listing',
                    'Views',
                    'Saved',
                    'Inquiries',
                    'Viewings',
                    'Applications',
                    'Rating',
                  ].map((heading) => (
                    <th key={heading} scope="col" className="p-3 text-sm font-semibold text-muted">
                      {tNode(heading)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {properties.map((row) => (
                  <tr key={row.id} className="border-b border-line last:border-b-0">
                    <th scope="row" className="p-3 font-semibold">
                      <Link to={`/landlord/properties/${row.id}/preview`}>{row.title}</Link>
                    </th>
                    <td className="num p-3">{formatNumber(row.views)}</td>
                    <td className="num p-3">{formatNumber(row.saves)}</td>
                    <td className="num p-3">{formatNumber(row.inquiries)}</td>
                    <td className="num p-3">{formatNumber(row.viewings)}</td>
                    <td className="num p-3">{formatNumber(row.applications)}</td>
                    <td className="num p-3">
                      {row.averageRating === null
                        ? t('No reviews')
                        : `${row.averageRating.toFixed(1)} (${row.reviews})`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('Listing performance')}
        intro={t('How students interact with your listings.')}
      />
      {content()}
    </main>
  );
}
