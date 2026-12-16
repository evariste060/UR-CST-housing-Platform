import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  CONTENT_REPORT_REASON_LABELS,
  REPORT_DECISIONS,
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  REPORT_STATUS_LABELS,
  reportStatusFilterSchema,
  type AdminContentReport,
  type AdminReport,
  type ReportReason,
  type ReportStatus,
  type ReportStatusFilter,
} from '@urcst/shared';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdminReviewBadge, useModeration } from '../../admin/Moderation';
import { ADMIN_PAGE_SIZE, useAdminAction } from '../../admin/queries';
import { CountTabs } from '../../admin/Tabs';
import { Badge } from '../../components/Badge';
import { Button, buttonClass } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { PickGroup } from '../../components/PickGroup';
import { EmptyState, ErrorState, Skeleton } from '../../components/StateBlocks';
import { Fact, ListSkeleton, ReportStatusBadge, Switch, Timeline } from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatDate, formatRwf } from '../../lib/format';
import { t, tNode } from '../../i18n';

const STATUS_TABS: { value: ReportStatusFilter; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'DISMISSED', label: 'Dismissed' },
];

const REASON_OPTIONS: { value: ReportReason | 'all'; label: string }[] = [
  { value: 'all', label: 'All reasons' },
  ...REPORT_REASONS.map((value) => ({ value, label: REPORT_REASON_LABELS[value] })),
];

const DECISION_COPY: Record<
  Exclude<ReportStatus, 'SUBMITTED'>,
  { button: string; title: string; body: string; confirm: string; note?: string; success: string }
> = {
  UNDER_INVESTIGATION: {
    button: 'Start investigating',
    title: 'Start investigating this claim?',
    body: 'The person who made the claim will see that it is under investigation.',
    confirm: 'Start investigating',
    success: 'Marked as under investigation. The person who made the claim was told.',
  },
  INFO_REQUIRED: {
    button: 'Ask the person who made the claim',
    title: 'Ask the person who made the claim for more information',
    body: 'The person who made the claim will see your question and can answer from My claims.',
    confirm: 'Send question',
    note: 'Your question',
    success: 'Question sent to the person who made the claim.',
  },
  RESOLVED: {
    button: 'Resolve',
    title: 'Resolve this claim?',
    body: 'Use this when you have dealt with the problem. Your note stays internal. The person who made the claim only sees that it was resolved.',
    confirm: 'Resolve claim',
    note: 'Internal note',
    success: 'Claim resolved. The person who made the claim was told.',
  },
  DISMISSED: {
    button: 'Dismiss',
    title: 'Dismiss this claim?',
    body: 'Use this when the listing is correct. Your note stays internal.',
    confirm: 'Dismiss claim',
    note: 'Internal note',
    success: 'Claim dismissed. The person who made the claim was told.',
  },
};

type Ask =
  | { kind: 'decision'; to: Exclude<ReportStatus, 'SUBMITTED'> }
  | { kind: 'note' }
  | { kind: 'hide' }
  | { kind: 'unhide' }
  | { kind: 'suspend' };

function ReportDetails({ reportId, onClose }: { reportId: string; onClose: () => void }) {
  const {
    data: report,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin', 'report', reportId],
    queryFn: () => api.adminReport(reportId),
  });
  const [ask, setAsk] = useState<Ask | null>(null);
  const moderation = useModeration();
  const act = useAdminAction((action: () => Promise<unknown>) => action());

  if (isError) {
    return (
      <Modal
        title={t('Claim')}
        icon="flag"
        onClose={onClose}
        footer={<Button onClick={onClose}>{t('Close')}</Button>}
      >
        <ErrorState
          title={t('This claim could not be loaded.')}
          text={t('Check your connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      </Modal>
    );
  }
  if (!report) {
    return (
      <Modal
        title={t('Claim')}
        icon="flag"
        onClose={onClose}
        footer={<Button onClick={onClose}>{t('Close')}</Button>}
      >
        <Skeleton height={240} />
      </Modal>
    );
  }

  const { property, landlord } = report;
  const decisions = REPORT_DECISIONS[report.status] as Exclude<ReportStatus, 'SUBMITTED'>[];
  const open = decisions.length > 0;

  function dialog() {
    if (!ask || !report) return null;
    const close = () => setAsk(null);
    if (ask.kind === 'decision') {
      const copy = DECISION_COPY[ask.to];
      return (
        <ConfirmDialog
          title={copy.title}
          body={copy.body}
          confirm={copy.confirm}
          tone={ask.to === 'DISMISSED' ? 'primary' : ask.to === 'RESOLVED' ? 'success' : 'primary'}
          icon="flag"
          field={copy.note ? { label: copy.note, required: 'Please add a short note.' } : undefined}
          onCancel={close}
          onConfirm={(note) => {
            close();
            act(
              () =>
                api.decideReport(
                  report.id,
                  (copy.note ? { decision: ask.to, note } : { decision: ask.to }) as never,
                ),
              copy.success,
            );
          }}
        />
      );
    }
    if (ask.kind === 'note') {
      return (
        <ConfirmDialog
          title={t('Add an internal note')}
          body={t('Only administrators see internal notes.')}
          confirm={t('Save note')}
          icon="edit"
          field={{ label: 'Note', required: 'Please write the note.' }}
          onCancel={close}
          onConfirm={(note) => {
            close();
            act(() => api.addReportNote(report.id, note), 'Note saved.');
          }}
        />
      );
    }
    if (ask.kind === 'hide') {
      return (
        <ConfirmDialog
          title={t('Hide this listing while you investigate?')}
          body={t('Students will not see it until you restore it. The landlord will be told why.')}
          confirm={t('Hide listing')}
          tone="danger"
          icon="eyeoff"
          field={{
            label: 'Reason for the landlord',
            required: 'Please give a reason. The landlord will see it.',
          }}
          onCancel={close}
          onConfirm={(note) => {
            close();
            act(
              () => api.hideListing(property.id, note, report.id),
              'Listing hidden from students.',
              undefined,
              () => act(() => api.unhideListing(property.id), 'Listing restored.'),
            );
          }}
        />
      );
    }
    if (ask.kind === 'unhide') {
      return (
        <ConfirmDialog
          title={t('Show this listing to students again?')}
          body={t('The landlord will be told the listing is back.')}
          confirm={t('Restore listing')}
          tone="success"
          icon="eye"
          onCancel={close}
          onConfirm={() => {
            close();
            act(
              () => api.unhideListing(property.id),
              'Listing restored. Students can see it again.',
            );
          }}
        />
      );
    }
    const suspending = landlord.status === 'ACTIVE';
    return (
      <ConfirmDialog
        title={
          suspending
            ? t('Suspend {name}?', { name: landlord.name })
            : t('Reactivate {name}?', { name: landlord.name })
        }
        body={
          suspending
            ? t(
                'They will be logged out and cannot sign in. Their listings stay as they are until you act on them.',
              )
            : t('They will be able to sign in again.')
        }
        confirm={suspending ? t('Suspend account') : t('Reactivate account')}
        tone={suspending ? 'danger' : 'success'}
        icon={suspending ? 'pause' : 'play'}
        onCancel={close}
        onConfirm={() => {
          close();
          act(
            () => api.setUserStatus(landlord.id, suspending ? 'SUSPENDED' : 'ACTIVE'),
            suspending ? 'Account suspended.' : 'Account reactivated.',
          );
        }}
      />
    );
  }

  return (
    <Modal
      wide
      title={t('Claim: {title}', { title: property.title })}
      icon="flag"
      onClose={onClose}
      footer={
        <>
          <Link
            className={buttonClass({ variant: 'secondary' })}
            to={`/admin/review/${property.id}`}
          >
            {t('Inspect listing')}
          </Link>
          <Button variant="secondary" onClick={onClose}>
            {t('Close')}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        <ReportStatusBadge status={report.status} />
        <AdminReviewBadge status={property.reviewStatus} />
        {property.hidden && (
          <Badge tone="removed" icon="eyeoff">
            {t('Hidden by admin')}
          </Badge>
        )}
        {landlord.status === 'SUSPENDED' && (
          <Badge tone="suspended" icon="pause">
            {t('Landlord suspended')}
          </Badge>
        )}
      </div>
      <dl className="m-0 mt-3 grid gap-3 phone:grid-cols-2">
        <Fact label="Reason">{tNode(REPORT_REASON_LABELS[report.reason])}</Fact>
        <Fact label="Claim made by">{tNode(report.reporter)}</Fact>
        <Fact label="Date">{tNode(formatDate(report.createdAt))}</Fact>
        <Fact label="Landlord">{landlord.name}</Fact>
        <Fact label="Listed details">
          {formatRwf(property.rentRwf)} · {t('{count} photos', { count: property.photoCount })} ·{' '}
          {property.water ? t('Water included') : t('No water')} ·{' '}
          {property.electricity ? t('Electricity included') : t('No electricity')}
        </Fact>
      </dl>
      <div className="mt-4 rounded-md bg-surface p-4 text-ink">
        <b>{t('Details')}</b>
        <p className="mt-1 mb-0 whitespace-pre-line">
          {report.details || t('No details were given.')}
        </p>
      </div>
      {report.attachments.length > 0 && (
        <section className="mt-4">
          <h3 className="mb-2 text-base font-semibold">{t('Evidence')}</h3>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {report.attachments.map((file) => (
              <li key={file.id}>
                <a
                  className="inline-flex min-h-11 items-center gap-2 font-semibold text-blue-700"
                  href={api.reportAttachmentUrl(report.id, file.id)}
                  download
                >
                  <Icon name="doc" /> {file.fileName}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Timeline
        items={report.history.map((item) => ({
          label: item.status
            ? REPORT_STATUS_LABELS[item.status]
            : item.by === 'REPORTER'
              ? 'The person who made the claim replied'
              : 'Note',
          note: item.note,
          by: item.by,
          at: item.createdAt,
          internal: item.internal,
        }))}
      />
      <section className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
        <h3 className="m-0 text-base font-semibold">{t('Actions')}</h3>
        {open && (
          <div className="flex flex-wrap gap-2">
            {decisions.map((to) => (
              <Button
                key={to}
                size="sm"
                variant={to === 'RESOLVED' ? 'success' : 'secondary'}
                onClick={() => setAsk({ kind: 'decision', to })}
              >
                {tNode(DECISION_COPY[to].button)}
              </Button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            icon="edit"
            onClick={() => setAsk({ kind: 'note' })}
          >
            {t('Add internal note')}
          </Button>
          {property.hidden ? (
            <Button
              size="sm"
              variant="secondary"
              icon="eye"
              onClick={() => setAsk({ kind: 'unhide' })}
            >
              {t('Restore listing')}
            </Button>
          ) : (
            property.reviewStatus === 'APPROVED' && (
              <Button
                size="sm"
                variant="danger-outline"
                icon="eyeoff"
                onClick={() => setAsk({ kind: 'hide' })}
              >
                {t('Hide listing')}
              </Button>
            )
          )}
          {property.reviewStatus === 'APPROVED' && open && (
            <Button
              size="sm"
              variant="danger-outline"
              icon="trash"
              onClick={() =>
                moderation.ask('remove', {
                  id: property.id,
                  title: property.title,
                  reportId: report.id,
                })
              }
            >
              {t('Remove listing')}
            </Button>
          )}
          <Button
            size="sm"
            variant={landlord.status === 'ACTIVE' ? 'danger-outline' : 'secondary'}
            icon={landlord.status === 'ACTIVE' ? 'pause' : 'play'}
            onClick={() => setAsk({ kind: 'suspend' })}
          >
            {landlord.status === 'ACTIVE' ? t('Suspend landlord') : t('Reactivate landlord')}
          </Button>
        </div>
      </section>
      {dialog()}
      {tNode(moderation.dialog)}
    </Modal>
  );
}

function ListingReports() {
  const [params, setParams] = useSearchParams();
  const parsed = reportStatusFilterSchema.safeParse(params.get('status'));
  const status = parsed.success ? parsed.data : 'open';
  const reason = (params.get('reason') as ReportReason | null) ?? 'all';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const openId = params.get('open');
  const { data, isError, refetch } = useQuery({
    queryKey: ['admin', 'claims', status, reason, page],
    queryFn: () => api.adminReports(status, reason, page, ADMIN_PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  function update(next: Record<string, string | null>) {
    const merged = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next)) {
      if (value === null) merged.delete(key);
      else merged.set(key, value);
    }
    setParams(merged);
  }

  function content() {
    if (isError) {
      return (
        <ErrorState
          icon="wifi"
          title={t('Unable to load claims.')}
          text={t('Check your internet connection, then try again.')}
          actions={
            <Button icon="refresh" onClick={() => void refetch()}>
              {t('Try again')}
            </Button>
          }
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading claims')} />;
    if (data.items.length === 0) {
      return status === 'open' ? (
        <EmptyState
          icon="flag"
          title={t('No open claims')}
          text={t('Every claim has been handled.')}
        />
      ) : (
        <EmptyState
          icon="flag"
          title={t('Nothing here yet')}
          text={t('Closed claims appear here.')}
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {data.items.map((report: AdminReport) => (
            <li
              key={report.id}
              className="list-item flex flex-wrap items-start justify-between gap-3 rounded-lg border border-line bg-card p-4"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <b>{report.property.title}</b>
                <span>{tNode(REPORT_REASON_LABELS[report.reason])}</span>
                <span className="t-support">
                  {tNode(formatDate(report.createdAt))} {t('· by')} {tNode(report.reporter)}
                  {report.attachments.length > 0 &&
                    ` · ${t('{count} files', { count: report.attachments.length })}`}
                </span>
                <span className="flex flex-wrap gap-2">
                  <ReportStatusBadge status={report.status} />
                  <AdminReviewBadge status={report.property.reviewStatus} />
                  {report.property.hidden && (
                    <Badge tone="removed" icon="eyeoff">
                      {t('Hidden by admin')}
                    </Badge>
                  )}
                </span>
              </span>
              <Button
                size="sm"
                variant="secondary"
                aria-label={t('Open claim about {title}', { title: report.property.title })}
                onClick={() => update({ open: report.id })}
              >
                {t('Open claim')}
              </Button>
            </li>
          ))}
        </ul>
        {data.total > ADMIN_PAGE_SIZE && (
          <Pagination
            page={page}
            pageSize={ADMIN_PAGE_SIZE}
            total={data.total}
            noun={t('claims')}
            label={t('Claim pages')}
            onChange={(next) => update({ page: String(next) })}
          />
        )}
      </div>
    );
  }

  return (
    <>
      <div className="mb-4 flex flex-col gap-3">
        <CountTabs
          label={t('Claim status')}
          value={status}
          options={STATUS_TABS}
          counts={data?.counts}
          onChange={(value) => update({ status: value === 'open' ? null : value, page: null })}
        />
        <PickGroup
          label={t('Reason')}
          value={reason}
          options={REASON_OPTIONS}
          compact
          onChange={(value) => update({ reason: value === 'all' ? null : value, page: null })}
        />
      </div>
      {content()}
      {openId && <ReportDetails reportId={openId} onClose={() => update({ open: null })} />}
    </>
  );
}

function ContentDecisionDialog({
  report,
  decision,
  onClose,
  onSave,
}: {
  report: AdminContentReport;
  decision: 'RESOLVED' | 'DISMISSED';
  onClose: () => void;
  onSave: (note: string, hide: boolean) => void;
}) {
  const [note, setNote] = useState('');
  const [hide, setHide] = useState(decision === 'RESOLVED');
  const [error, setError] = useState('');
  const canHide = decision === 'RESOLVED' && report.target !== null && !report.target.hidden;

  return (
    <Modal
      alert
      title={decision === 'RESOLVED' ? t('Act on this claim?') : t('Dismiss this claim?')}
      icon="flag"
      tone={decision === 'RESOLVED' ? 'success' : 'primary'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button
            variant={decision === 'RESOLVED' ? 'success' : 'primary'}
            onClick={() => {
              if (!note.trim()) {
                setError('Please add a short note.');
                return;
              }
              onSave(note.trim(), canHide && hide);
            }}
          >
            {decision === 'RESOLVED' ? t('Save decision') : t('Dismiss claim')}
          </Button>
        </>
      }
    >
      <p>
        {decision === 'RESOLVED'
          ? t('Add a note about what you did. You can hide the content at the same time.')
          : t('Use this when the content is fine. It stays visible.')}
      </p>
      {canHide && (
        <Switch
          label={report.kind === 'review' ? t('Hide the review') : t('Hide the profile')}
          hint={t('The author is told it was hidden.')}
          checked={hide}
          onChange={setHide}
        />
      )}
      <Field
        id="content-decision-note"
        label={t('Note')}
        required
        rows={3}
        value={note}
        error={error}
        onChange={(value) => {
          setNote(value);
          setError('');
        }}
      />
    </Modal>
  );
}

function ContentReportRow({ report }: { report: AdminContentReport }) {
  const [deciding, setDeciding] = useState<'RESOLVED' | 'DISMISSED' | null>(null);
  const act = useAdminAction((action: () => Promise<unknown>) => action());
  const target = report.target;

  return (
    <li className="list-item flex flex-col gap-2 rounded-lg border border-line bg-card p-4">
      <span className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral" icon={report.kind === 'review' ? 'star' : 'users'}>
          {report.kind === 'review' ? t('Review') : t('Roommate profile')}
        </Badge>
        <b>{tNode(CONTENT_REPORT_REASON_LABELS[report.reason])}</b>
        {target?.hidden && (
          <Badge tone="removed" icon="eyeoff">
            {t('Hidden')}
          </Badge>
        )}
      </span>
      <span className="t-support">
        {tNode(formatDate(report.createdAt))} {t('· by')} {report.reporter}
        {target && ` · ${t('Written by {name}', { name: target.ownerName })}`}
        {target?.propertyTitle && ` · ${target.propertyTitle}`}
      </span>
      {target ? (
        <blockquote className="m-0 rounded-md bg-surface p-3 whitespace-pre-line">
          {target.text}
        </blockquote>
      ) : (
        <p className="t-support m-0">{t('The content this claim is about no longer exists.')}</p>
      )}
      {report.details && (
        <p className="m-0">
          <b>{t('The person who made the claim says:')}</b> {report.details}
        </p>
      )}
      {report.adminNote && (
        <p className="m-0">
          <b>{t('Admin note:')}</b> {report.adminNote}
        </p>
      )}
      {report.status === 'OPEN' && (
        <span className="flex flex-wrap gap-2">
          <Button size="sm" variant="success" icon="check" onClick={() => setDeciding('RESOLVED')}>
            {t('Take action')}
          </Button>
          <Button size="sm" variant="secondary" icon="x" onClick={() => setDeciding('DISMISSED')}>
            {t('Dismiss')}
          </Button>
          {target?.propertyId && (
            <Link
              className={buttonClass({ variant: 'secondary', size: 'sm' })}
              to={`/properties/${target.propertyId}`}
            >
              {t('View listing')}
            </Link>
          )}
        </span>
      )}
      {deciding && (
        <ContentDecisionDialog
          report={report}
          decision={deciding}
          onClose={() => setDeciding(null)}
          onSave={(note, hide) => {
            const decision = deciding;
            setDeciding(null);
            act(
              () => api.decideContentReport(report.id, { decision, note, hide }),
              decision === 'RESOLVED' ? 'Decision saved.' : 'Claim dismissed.',
            );
          }}
        />
      )}
    </li>
  );
}

function ContentReports() {
  const [status, setStatus] = useState<'OPEN' | 'RESOLVED' | 'DISMISSED'>('OPEN');
  const [kind, setKind] = useState<'all' | 'profile' | 'review'>('all');
  const [page, setPage] = useState(1);
  const { data, isError, refetch } = useQuery({
    queryKey: ['admin', 'content-reports', status, kind, page],
    queryFn: () => api.adminContentReports(status, kind, page, ADMIN_PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <div className="mb-4 flex flex-col gap-3">
        <CountTabs
          label={t('Claim status')}
          value={status}
          options={[
            { value: 'OPEN', label: 'Open' },
            { value: 'RESOLVED', label: 'Acted on' },
            { value: 'DISMISSED', label: 'Dismissed' },
          ]}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
        <PickGroup
          label={t('Type')}
          value={kind}
          compact
          options={[
            { value: 'all', label: 'All' },
            { value: 'review', label: 'Reviews' },
            { value: 'profile', label: 'Roommate profiles' },
          ]}
          onChange={(value) => {
            setKind(value);
            setPage(1);
          }}
        />
      </div>
      {isError ? (
        <ErrorState
          title={t('Unable to load claims.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      ) : !data ? (
        <ListSkeleton label={t('Loading claims')} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon="flag"
          title={t('Nothing to show')}
          text={t('Claims about reviews and roommate profiles appear here.')}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {data.items.map((report) => (
              <ContentReportRow key={report.id} report={report} />
            ))}
          </ul>
          {data.total > ADMIN_PAGE_SIZE && (
            <Pagination
              page={page}
              pageSize={ADMIN_PAGE_SIZE}
              total={data.total}
              noun={t('claims')}
              label={t('Claim pages')}
              onChange={setPage}
            />
          )}
        </div>
      )}
    </>
  );
}

export function AdminReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'content' ? 'content' : 'listings';

  return (
    <main className="page" id="main">
      <div className="page-head">
        <div>
          <h1 className="t-page">{t('Claims')}</h1>
          <p className="muted m-0">
            {t('Investigate claims about listings, reviews and roommate profiles.')}
          </p>
        </div>
      </div>
      <div className="mb-4">
        <CountTabs
          label={t('What the claim is about')}
          value={tab}
          options={[
            { value: 'listings', label: 'Listings' },
            { value: 'content', label: 'Reviews and profiles' },
          ]}
          onChange={(value) => setParams(value === 'content' ? { tab: 'content' } : {})}
        />
      </div>
      {tab === 'content' ? <ContentReports /> : <ListingReports />}
    </main>
  );
}
