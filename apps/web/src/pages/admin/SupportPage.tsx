import {
  SUPPORT_STATUS_LABELS,
  SUPPORT_TOPIC_LABELS,
  supportStatusSchema,
  type SupportStatus,
} from '@urcst/shared';
import { useDeferredValue, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ADMIN_PAGE_SIZE, useAdminSupport } from '../../admin/queries';
import { SupportStatusBadge } from '../../admin/SupportStatusBadge';
import { CountTabs, SearchBox } from '../../admin/Tabs';
import { Button, buttonClass } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../../components/StateBlocks';
import { formatDate } from '../../lib/format';
import { t, tNode } from '../../i18n';

const TABS: { value: SupportStatus; label: string }[] = [
  { value: 'NEW', label: 'New' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'RESOLVED', label: 'Resolved' },
];

const EMPTY: Record<SupportStatus, [string, string]> = {
  NEW: ['No new messages', 'Every message has been read. New ones appear here.'],
  IN_PROGRESS: ['Nothing in progress', 'Messages you reply to move here until you resolve them.'],
  RESOLVED: ['No resolved messages yet', 'Resolved messages appear here.'],
};

/** The first line or so of a message, for the list. */
const preview = (text: string) => (text.length > 140 ? `${text.slice(0, 140).trimEnd()}…` : text);

export function AdminSupportPage() {
  const [params, setParams] = useSearchParams();
  const parsed = supportStatusSchema.safeParse(params.get('status'));
  const tab = parsed.success ? parsed.data : 'NEW';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const { data, isError, refetch } = useAdminSupport(tab, q, page);

  function pick(status: SupportStatus) {
    setParams(status === 'NEW' ? {} : { status });
  }

  function content() {
    if (isError) {
      return (
        <ErrorState
          icon="wifi"
          title={t('Unable to load support messages.')}
          text={t('Check your internet connection, then try again.')}
          actions={
            <Button icon="refresh" onClick={() => void refetch()}>
              {t('Try again')}
            </Button>
          }
        />
      );
    }
    if (!data) {
      return (
        <div role="status" aria-busy="true" aria-label={t('Loading support messages')}>
          <Skeleton height={240} />
        </div>
      );
    }
    if (data.items.length === 0) {
      if (q) {
        return (
          <EmptyState
            icon="search"
            title={t('No messages match your search')}
            text={t('Try a different name or clear the search.')}
            actions={
              <Button variant="secondary" onClick={() => setSearch('')}>
                {t('Clear search')}
              </Button>
            }
          />
        );
      }
      const [title, text] = EMPTY[tab];
      return <EmptyState icon="help" title={t(title)} text={t(text)} />;
    }
    return (
      <div className="flex flex-col gap-4">
        <ul
          className="m-0 list-none overflow-hidden rounded-lg border border-line bg-card p-0"
          aria-label={t('{p0} support messages', { p0: SUPPORT_STATUS_LABELS[tab] })}
        >
          {data.items.map((item) => (
            <li
              key={item.id}
              className="list-item flex! flex-wrap items-center gap-4! border-0! border-b! border-solid border-line p-4! last:border-b-0!"
            >
              <span className="grid size-12 flex-none place-items-center rounded-md bg-blue-50 text-blue-700">
                <Icon name={item.replyCount ? 'mail' : 'help'} />
              </span>
              <span className="flex min-w-[220px] flex-1 flex-col gap-1">
                <b>
                  {tNode(item.name)}{' '}
                  <span className="font-normal text-muted">· {tNode(item.email)}</span>
                </b>
                <span className="text-sm text-muted">
                  {tNode(SUPPORT_TOPIC_LABELS[item.topic])} · {tNode(formatDate(item.createdAt))}
                  {item.account
                    ? t(' · signed in as a {p0}', { p0: item.account.role.toLowerCase() })
                    : t(' · guest')}
                </span>
                <span className="text-ink">{tNode(preview(item.message))}</span>
                <span className="flex flex-wrap gap-2">
                  <SupportStatusBadge status={item.status} />
                  {item.replyCount > 0 && (
                    <span className="t-support num">
                      {item.replyCount}{' '}
                      {item.replyCount === 1 ? t('reply sent') : t('replies sent')}
                    </span>
                  )}
                </span>
              </span>
              <Link
                className={buttonClass({
                  size: 'sm',
                  variant: item.status === 'NEW' ? 'primary' : 'secondary',
                })}
                to={`/admin/support/${item.id}`}
                aria-label={t('Open the message from {name}', { name: item.name })}
              >
                {item.status === 'RESOLVED' ? t('View') : t('Open and reply')}
              </Link>
            </li>
          ))}
        </ul>
        {data.total > ADMIN_PAGE_SIZE && (
          <Pagination
            page={page}
            pageSize={ADMIN_PAGE_SIZE}
            total={data.total}
            noun={t('messages')}
            label={t('Support message pages')}
            onChange={(next) =>
              setParams(
                tab === 'NEW' ? { page: String(next) } : { status: tab, page: String(next) },
              )
            }
          />
        )}
      </div>
    );
  }

  return (
    <main className="page" id="main">
      <div className="page-head">
        <div>
          <h1 className="t-page">{t('Support messages')}</h1>
          <p className="muted m-0">
            {t('Messages sent through Contact support. Reply by email and mark them resolved.')}
          </p>
        </div>
        <Link className={buttonClass({ variant: 'secondary' })} to="/admin/settings">
          <Icon name="palette" />
          {t('Support contact settings')}
        </Link>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox
          id="s-q"
          label={t('Search support messages')}
          value={search}
          placeholder={t('Search by name, email or message')}
          onChange={(value) => {
            setSearch(value);
            if (page !== 1) pick(tab);
          }}
        />
        <CountTabs
          label={t('Message status')}
          value={tab}
          options={TABS}
          counts={data?.counts}
          onChange={pick}
        />
      </div>
      {content()}
    </main>
  );
}
