import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUSES,
  VIEWING_STATUS_LABELS,
  VIEWING_STATUSES,
  type ApplicationStatus,
  type ViewingStatus,
} from '@urcst/shared';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ADMIN_PAGE_SIZE } from '../../admin/queries';
import { CountTabs } from '../../admin/Tabs';
import { Button } from '../../components/Button';
import { Pagination } from '../../components/Pagination';
import { PickGroup } from '../../components/PickGroup';
import { EmptyState, ErrorState } from '../../components/StateBlocks';
import {
  ApplicationStatusBadge,
  formatSlot,
  ListSkeleton,
  PageHeader,
  ViewingStatusBadge,
} from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { t, tNode } from '../../i18n';

function total(counts: Record<string, number> | undefined) {
  return counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : undefined;
}

function Applications() {
  const [status, setStatus] = useState<ApplicationStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const { data, isError, refetch } = useQuery({
    queryKey: ['admin', 'applications', status, page],
    queryFn: () => api.adminApplications(status, page, ADMIN_PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PickGroup
        label={t('Status')}
        value={status}
        compact
        options={[
          {
            value: 'all',
            label: `${t('All')}${total(data?.counts) !== undefined ? ` (${total(data?.counts)})` : ''}`,
          },
          ...APPLICATION_STATUSES.map((value) => ({
            value,
            label: `${t(APPLICATION_STATUS_LABELS[value])} (${data?.counts[value] ?? 0})`,
          })),
        ]}
        onChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
      />
      <div className="mt-4">
        {isError ? (
          <ErrorState
            title={t('Applications could not be loaded.')}
            text={t('Check your internet connection, then try again.')}
            actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
          />
        ) : !data ? (
          <ListSkeleton label={t('Loading')} />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon="doc"
            title={t('No applications')}
            text={t('Applications students send appear here.')}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="overflow-x-auto rounded-lg border border-line bg-card">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">{t('Housing applications')}</caption>
                <thead>
                  <tr className="border-b border-line">
                    {['Listing', 'Student', 'Landlord', 'Status', 'Updated'].map((heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className="p-3 text-sm font-semibold text-muted"
                      >
                        {tNode(heading)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id} className="list-item border-b border-line last:border-b-0">
                      <th scope="row" className="p-3 font-semibold">
                        <Link to={`/admin/review/${item.property.id}`}>{item.property.title}</Link>
                      </th>
                      <td className="p-3">{item.applicant.name}</td>
                      <td className="p-3">{item.landlord.name}</td>
                      <td className="p-3">
                        <ApplicationStatusBadge status={item.status} />
                      </td>
                      <td className="p-3">{tNode(formatDate(item.updatedAt))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.total > ADMIN_PAGE_SIZE && (
              <Pagination
                page={page}
                pageSize={ADMIN_PAGE_SIZE}
                total={data.total}
                noun={t('applications')}
                label={t('Application pages')}
                onChange={setPage}
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}

function Viewings() {
  const [status, setStatus] = useState<ViewingStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const { data, isError, refetch } = useQuery({
    queryKey: ['admin', 'viewings', status, page],
    queryFn: () => api.adminViewings(status, page, ADMIN_PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PickGroup
        label={t('Status')}
        value={status}
        compact
        options={[
          {
            value: 'all',
            label: `${t('All')}${total(data?.counts) !== undefined ? ` (${total(data?.counts)})` : ''}`,
          },
          ...VIEWING_STATUSES.map((value) => ({
            value,
            label: `${t(VIEWING_STATUS_LABELS[value])} (${data?.counts[value] ?? 0})`,
          })),
        ]}
        onChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
      />
      <div className="mt-4">
        {isError ? (
          <ErrorState
            title={t('Viewings could not be loaded.')}
            text={t('Check your internet connection, then try again.')}
            actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
          />
        ) : !data ? (
          <ListSkeleton label={t('Loading')} />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon="clock"
            title={t('No viewings')}
            text={t('Viewings students book appear here.')}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="overflow-x-auto rounded-lg border border-line bg-card">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">{t('House viewings')}</caption>
                <thead>
                  <tr className="border-b border-line">
                    {['Listing', 'Student', 'Landlord', 'Time', 'Status'].map((heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className="p-3 text-sm font-semibold text-muted"
                      >
                        {tNode(heading)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id} className="list-item border-b border-line last:border-b-0">
                      <th scope="row" className="p-3 font-semibold">
                        <Link to={`/admin/review/${item.property.id}`}>{item.property.title}</Link>
                      </th>
                      <td className="p-3">{item.student.name}</td>
                      <td className="p-3">{item.landlord.name}</td>
                      <td className="num p-3">{tNode(formatSlot(item.startsAt))}</td>
                      <td className="p-3">
                        <ViewingStatusBadge status={item.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.total > ADMIN_PAGE_SIZE && (
              <Pagination
                page={page}
                pageSize={ADMIN_PAGE_SIZE}
                total={data.total}
                noun={t('viewings')}
                label={t('Viewing pages')}
                onChange={setPage}
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}

/** Read-only oversight of applications and viewings. Decisions stay with landlords and students. */
export function AdminActivityPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'viewings' ? 'viewings' : 'applications';
  return (
    <main className="page" id="main">
      <PageHeader
        title={t('Applications and viewings')}
        intro={t(
          'Watch how bookings and applications move. Landlords and students make the decisions.',
        )}
      />
      <div className="mb-4">
        <CountTabs
          label={t('What to show')}
          value={tab}
          options={[
            { value: 'applications', label: 'Applications' },
            { value: 'viewings', label: 'Viewings' },
          ]}
          onChange={(value) => setParams(value === 'viewings' ? { tab: 'viewings' } : {})}
        />
      </div>
      {tab === 'viewings' ? <Viewings /> : <Applications />}
    </main>
  );
}
