import { useQuery } from '@tanstack/react-query';
import type { CountRow } from '@urcst/shared';
import { Button } from '../../components/Button';
import { ErrorState } from '../../components/StateBlocks';
import { ListSkeleton, PageHeader } from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatNumber, formatRwf } from '../../lib/format';
import { locale, t, tNode } from '../../i18n';

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line bg-card p-4">
      <span className="t-support">{tNode(label)}</span>
      <span className="num text-[1.75rem] leading-none font-semibold">{value}</span>
    </div>
  );
}

/** A count for each group, as bars with the number written beside each. */
function Bars({ title, rows }: { title: string; rows: CountRow[] }) {
  const most = Math.max(1, ...rows.map(({ count }) => count));
  return (
    <section className="panel">
      <h2 className="t-card">{tNode(title)}</h2>
      {rows.length === 0 ? (
        <p className="t-support m-0">{t('No data yet.')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {rows.map((row) => (
            <li
              key={row.key}
              className="grid grid-cols-[minmax(0,10rem)_1fr_3rem] items-center gap-2"
            >
              <span className="truncate">{tNode(row.label)}</span>
              <span className="h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-blue"
                  style={{ width: `${(row.count / most) * 100}%` }}
                />
              </span>
              <span className="num text-right font-semibold">{formatNumber(row.count)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AdminAnalyticsPage() {
  const { data, isError, refetch } = useQuery({
    queryKey: ['admin', 'analytics'],
    queryFn: api.adminAnalytics,
  });

  function content() {
    if (isError) {
      return (
        <ErrorState
          title={t('Analytics could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading')} />;
    const { totals } = data;
    const monthName = (month: string) =>
      new Date(`${month}-01T12:00:00Z`).toLocaleDateString(locale(), {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
    return (
      <div className="flex flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Approved listings" value={formatNumber(totals.approvedListings)} />
          <Tile label="Available now" value={formatNumber(totals.availableListings)} />
          <Tile label="Students" value={formatNumber(totals.students)} />
          <Tile
            label="Landlords"
            value={`${formatNumber(totals.landlords)} (${formatNumber(totals.landlordsChecked)} ${t('checked')})`}
          />
          <Tile
            label="Average rent"
            value={totals.averageRentRwf === null ? '–' : formatRwf(totals.averageRentRwf)}
          />
          <Tile
            label="Average rating"
            value={totals.averageRating === null ? '–' : `${totals.averageRating.toFixed(1)} / 5`}
          />
          <Tile label="Reviews" value={formatNumber(totals.reviews)} />
        </div>
        <section className="panel overflow-x-auto">
          <h2 className="t-card">{t('Last six months')}</h2>
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">
              {t('New students, applications and viewings each month')}
            </caption>
            <thead>
              <tr className="border-b border-line">
                {['Month', 'New students', 'Applications', 'Viewings'].map((heading) => (
                  <th key={heading} scope="col" className="p-2 text-sm font-semibold text-muted">
                    {tNode(heading)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.monthly.map((row) => (
                <tr key={row.month} className="border-b border-line last:border-b-0">
                  <th scope="row" className="p-2 font-semibold">
                    {monthName(row.month)}
                  </th>
                  <td className="num p-2">{formatNumber(row.students)}</td>
                  <td className="num p-2">{formatNumber(row.applications)}</td>
                  <td className="num p-2">{formatNumber(row.viewings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <div className="grid gap-4 lg:grid-cols-2">
          <Bars title="Listings by review status" rows={data.listingsByStatus} />
          <Bars title="Approved listings by area" rows={data.listingsByArea} />
          <Bars title="Applications by status" rows={data.applicationsByStatus} />
          <Bars title="Viewings by status" rows={data.viewingsByStatus} />
          <Bars title="Reports by reason" rows={data.reportsByReason} />
          <Bars title="Landlord identity checks" rows={data.verificationsByStatus} />
        </div>
      </div>
    );
  }

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('Housing analytics')}
        intro={t('An overview of listings, students and activity on the platform.')}
      />
      {content()}
    </main>
  );
}
