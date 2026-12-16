import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ADMIN_PAGE_SIZE } from '../../admin/queries';
import { SearchBox } from '../../admin/Tabs';
import { Button } from '../../components/Button';
import { Pagination } from '../../components/Pagination';
import { PickGroup } from '../../components/PickGroup';
import { EmptyState, ErrorState } from '../../components/StateBlocks';
import { formatSlot, ListSkeleton, PageHeader } from '../../components/Workflow';
import { api } from '../../lib/api';
import { t, tNode } from '../../i18n';

/** Plain names for the database's record types. */
const TARGET_LABELS: Record<string, string> = {
  Property: 'Listing',
  Report: 'Claim about a listing',
  ContentReport: 'Claim about a review or profile',
  SupportMessage: 'Support message',
  User: 'Account',
  LandlordVerification: 'Identity check',
  HousingApplication: 'Application',
  PropertyReview: 'Review',
  RoommateProfile: 'Roommate profile',
  ViewingAppointment: 'Viewing',
};
const targetLabel = (value: string) => TARGET_LABELS[value] ?? value;

export function AdminAuditLogPage() {
  const [target, setTarget] = useState('all');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(typed.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const { data, isError, refetch } = useQuery({
    queryKey: ['admin', 'audit', target, q, page],
    queryFn: () => api.auditLog(target, q, page, ADMIN_PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('Audit log')}
        intro={t(
          'Every moderation decision and document opened, newest first. Entries cannot be changed.',
        )}
      />
      <div className="mb-4 flex flex-col gap-3">
        <SearchBox
          id="audit-search"
          label={t('Search the log')}
          value={typed}
          placeholder={t('Search by action or text')}
          onChange={setTyped}
        />
        {data && data.targets.length > 0 && (
          <PickGroup
            label={t('Type')}
            value={target}
            compact
            options={[
              { value: 'all', label: 'All' },
              ...data.targets.map((value) => ({ value, label: targetLabel(value) })),
            ]}
            onChange={(value) => {
              setTarget(value);
              setPage(1);
            }}
          />
        )}
      </div>
      {isError ? (
        <ErrorState
          title={t('The audit log could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      ) : !data ? (
        <ListSkeleton label={t('Loading')} />
      ) : data.items.length === 0 ? (
        <EmptyState icon="doc" title={t('No entries')} text={t('Nothing matches your search.')} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="overflow-x-auto rounded-lg border border-line bg-card">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{t('Audit log entries')}</caption>
              <thead>
                <tr className="border-b border-line">
                  {['When', 'Who', 'Action', 'What happened'].map((heading) => (
                    <th key={heading} scope="col" className="p-3 text-sm font-semibold text-muted">
                      {tNode(heading)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id} className="border-b border-line align-top last:border-b-0">
                    <td className="num p-3 whitespace-nowrap">
                      {tNode(formatSlot(item.createdAt))}
                    </td>
                    <td className="p-3">{item.actor ?? t('System')}</td>
                    <td className="p-3">
                      <code className="text-sm">{item.action}</code>
                      <br />
                      <span className="t-support">{tNode(targetLabel(item.targetType))}</span>
                    </td>
                    <td className="p-3">{tNode(item.text)}</td>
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
              noun={t('entries')}
              label={t('Audit log pages')}
              onChange={setPage}
            />
          )}
        </div>
      )}
    </main>
  );
}
