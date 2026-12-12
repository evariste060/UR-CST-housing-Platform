import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  DOCUMENT_KIND_LABELS,
  ID_TYPE_LABELS,
  PROPERTY_ROLE_LABELS,
  VERIFICATION_DECISIONS,
  VERIFICATION_STATUS_LABELS,
  type AdminVerificationFilter,
  type AdminVerificationItem,
  type VerificationStatus,
} from '@urcst/shared';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ADMIN_PAGE_SIZE, useAdminAction } from '../../admin/queries';
import { CountTabs } from '../../admin/Tabs';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Icon } from '../../components/Icon';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState } from '../../components/StateBlocks';
import {
  Fact,
  formatSlot,
  ListSkeleton,
  PageHeader,
  Timeline,
  VerificationStatusBadge,
} from '../../components/Workflow';
import { api } from '../../lib/api';
import { t, tNode } from '../../i18n';

const TABS: { value: AdminVerificationFilter; label: string }[] = [
  { value: 'open', label: 'To check' },
  { value: 'VERIFIED', label: 'Identity checked' },
  { value: 'REJECTED', label: 'Not approved' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'all', label: 'All' },
];

const COPY: Partial<
  Record<
    VerificationStatus,
    {
      button: string;
      title: string;
      body: string;
      confirm: string;
      note?: string;
      required?: string;
      success: string;
    }
  >
> = {
  UNDER_REVIEW: {
    button: 'Start checking',
    title: 'Start checking this request?',
    body: 'The landlord will see that their documents are being checked.',
    confirm: 'Start checking',
    success: 'Marked as being checked.',
  },
  VERIFIED: {
    button: 'Approve',
    title: 'Approve this identity check?',
    body: 'Only approve when the documents are clear and match the account. Their listings will show "Identity checked by admin". It does not vouch for the rooms.',
    confirm: 'Approve',
    note: 'Note (optional)',
    success: 'Identity check approved. The landlord was told.',
  },
  INFO_REQUIRED: {
    button: 'Ask for more',
    title: 'Ask the landlord for more information',
    body: 'The landlord will see your note and can add documents.',
    confirm: 'Send request',
    note: 'What should the landlord add?',
    required: 'Please say what the landlord should add.',
    success: 'Request sent to the landlord.',
  },
  REJECTED: {
    button: 'Reject',
    title: 'Reject this request?',
    body: 'The landlord will see your reason and can send a new request.',
    confirm: 'Reject',
    note: 'Reason',
    required: 'Please give a reason.',
    success: 'Request rejected. The landlord was told.',
  },
  SUSPENDED: {
    button: 'Suspend check',
    title: 'Suspend this identity check?',
    body: 'The "Identity checked" badge disappears from their listings. The landlord will see your reason.',
    confirm: 'Suspend',
    note: 'Reason',
    required: 'Please give a reason.',
    success: 'Identity check suspended.',
  },
};

function VerificationRow({ item, open }: { item: AdminVerificationItem; open: boolean }) {
  const [asking, setAsking] = useState<VerificationStatus | null>(null);
  const act = useAdminAction((input: { decision: VerificationStatus; note?: string }) =>
    api.decideVerification(item.id, input),
  );
  const decisions = VERIFICATION_DECISIONS[item.status];
  const copy = asking ? COPY[asking] : undefined;

  return (
    <li
      className={`list-item flex flex-col gap-3 rounded-lg border bg-card p-4 ${open ? 'border-blue' : 'border-line'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="flex flex-col">
          <b>{item.landlord.name}</b>
          <span className="t-support">
            {item.landlord.email}
            {item.landlord.phone && ` · ${item.landlord.phone}`} ·{' '}
            {t('{count} listings', { count: item.landlord.listings })}
          </span>
        </span>
        <VerificationStatusBadge status={item.status} />
      </div>
      <dl className="m-0 grid gap-3 phone:grid-cols-2 desktop:grid-cols-4">
        <Fact label="Legal name">{item.legalName}</Fact>
        <Fact label={ID_TYPE_LABELS[item.idType]}>{item.idNumber}</Fact>
        <Fact label="Connection to property">{tNode(PROPERTY_ROLE_LABELS[item.propertyRole])}</Fact>
        <Fact label="Sent">{tNode(formatSlot(item.submittedAt))}</Fact>
      </dl>
      {item.notes && (
        <p className="m-0">
          <b>{t('Landlord note:')}</b> {item.notes}
        </p>
      )}
      <section>
        <h3 className="mb-1 text-base font-semibold">{t('Documents')}</h3>
        <p className="t-support m-0">{t('Opening a document is recorded in the audit log.')}</p>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {item.documents.map((document) => (
            <li key={document.id}>
              <a
                className="inline-flex min-h-11 items-center gap-2 font-semibold text-blue-700"
                href={api.adminDocumentUrl(item.id, document.id)}
                download
              >
                <Icon name="doc" /> {tNode(DOCUMENT_KIND_LABELS[document.kind])}:{' '}
                {document.fileName}
              </a>
            </li>
          ))}
        </ul>
      </section>
      {decisions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {decisions.map((decision) => (
            <Button
              key={decision}
              size="sm"
              variant={
                decision === 'VERIFIED'
                  ? 'success'
                  : decision === 'REJECTED' || decision === 'SUSPENDED'
                    ? 'danger-outline'
                    : 'secondary'
              }
              onClick={() => setAsking(decision)}
            >
              {tNode(COPY[decision]?.button ?? VERIFICATION_STATUS_LABELS[decision])}
            </Button>
          ))}
        </div>
      )}
      <details open={open}>
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-blue-700">
          {t('History')}
        </summary>
        <Timeline
          items={item.history.map((event) => ({
            label: VERIFICATION_STATUS_LABELS[event.status],
            note: event.note,
            by: event.by,
            at: event.createdAt,
          }))}
        />
      </details>
      {asking && copy && (
        <ConfirmDialog
          title={copy.title}
          body={copy.body}
          confirm={copy.confirm}
          tone={
            asking === 'VERIFIED'
              ? 'success'
              : asking === 'REJECTED' || asking === 'SUSPENDED'
                ? 'danger'
                : 'primary'
          }
          icon="shieldcheck"
          field={copy.note ? { label: copy.note, required: copy.required } : undefined}
          onCancel={() => setAsking(null)}
          onConfirm={(note) => {
            const decision = asking;
            setAsking(null);
            act({ decision, note: note || undefined }, copy.success);
          }}
        />
      )}
    </li>
  );
}

export function AdminVerificationsPage() {
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');
  const status =
    (params.get('status') as AdminVerificationFilter | null) ?? (openId ? 'all' : 'open');
  const page = Math.max(1, Number(params.get('page')) || 1);
  const { data, isError, refetch } = useQuery({
    queryKey: ['admin', 'verifications', status, page],
    queryFn: () => api.adminVerifications(status, page, ADMIN_PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  function content() {
    if (isError) {
      return (
        <ErrorState
          title={t('Identity checks could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading')} />;
    if (data.items.length === 0) {
      return (
        <EmptyState
          icon="shieldcheck"
          title={t('Nothing here')}
          text={
            status === 'open'
              ? t('No identity checks are waiting.')
              : t('No requests match this filter.')
          }
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {data.items.map((item) => (
            <VerificationRow key={item.id} item={item} open={item.id === openId} />
          ))}
        </ul>
        {data.total > ADMIN_PAGE_SIZE && (
          <Pagination
            page={page}
            pageSize={ADMIN_PAGE_SIZE}
            total={data.total}
            noun={t('requests')}
            label={t('Request pages')}
            onChange={(next) => setParams({ status, page: String(next) })}
          />
        )}
      </div>
    );
  }

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('Landlord identity checks')}
        intro={t(
          'Check documents by hand. Approval is never automatic and never confirms a room’s condition.',
        )}
      />
      <div className="mb-4">
        <CountTabs
          label={t('Request status')}
          value={status}
          options={TABS}
          counts={data?.counts}
          onChange={(value) => setParams({ status: value })}
        />
      </div>
      {content()}
    </main>
  );
}
