import {
  SUPPORT_STATUS_LABELS,
  SUPPORT_TOPIC_LABELS,
  supportReplySchema,
  type SupportStatus,
} from '@urcst/shared';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAdminAction, useAdminSupportMessage } from '../../admin/queries';
import { SupportStatusBadge } from '../../admin/SupportStatusBadge';
import { Button, buttonClass } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Skeleton } from '../../components/StateBlocks';
import { api, ApiError } from '../../lib/api';
import { formatDay, formatTime } from '../../lib/format';
import { t, tNode } from '../../i18n';

const when = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;

const BACK =
  'mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-card py-2 pr-4 pl-3 font-semibold text-blue no-underline hover:border-blue hover:bg-blue-50';

export function AdminSupportDetailPage() {
  const { id = '' } = useParams();
  const { data, error, refetch } = useAdminSupportMessage(id);
  const [reply, setReply] = useState('');
  const [replyError, setReplyError] = useState('');
  const [confirming, setConfirming] = useState<SupportStatus | null>(null);
  const send = useAdminAction((message: string) => api.replySupport(id, message));
  const setStatus = useAdminAction((status: SupportStatus) => api.setSupportStatus(id, status));

  if (error) {
    return (
      <main className="page" id="main">
        {error instanceof ApiError && error.status === 404 ? (
          <EmptyState
            icon="help"
            title={t('Message not found')}
            text={t('Check the link, or go back to the support inbox.')}
            actions={
              <Link className={buttonClass()} to="/admin/support">
                {t('Back to support messages')}
              </Link>
            }
          />
        ) : (
          <ErrorState
            icon="wifi"
            title={t('Unable to load this message.')}
            text={error.message}
            actions={
              <Button icon="refresh" onClick={() => void refetch()}>
                {t('Try again')}
              </Button>
            }
          />
        )}
      </main>
    );
  }
  if (!data) {
    return (
      <main className="page" id="main">
        <div
          className="flex flex-col gap-4"
          role="status"
          aria-busy="true"
          aria-label={t('Loading the message')}
        >
          <Skeleton height={64} />
          <Skeleton height={200} />
        </div>
      </main>
    );
  }

  const message = data;

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = supportReplySchema.safeParse({ message: reply });
    if (!result.success) {
      setReplyError(result.error.issues[0]?.message ?? 'Please write your reply.');
      document.getElementById('sd-reply')?.focus();
      return;
    }
    setReplyError('');
    send(result.data.message, t('Reply sent to {email}.', { email: message.email }), () =>
      setReply(''),
    );
  }

  function changeStatus(status: SupportStatus) {
    const previous = message.status;
    setConfirming(null);
    setStatus(
      status,
      t('Marked as {p0}.', { p0: SUPPORT_STATUS_LABELS[status].toLowerCase() }),
      undefined,
      () =>
        setStatus(
          previous,
          t('Moved back to {p0}.', { p0: SUPPORT_STATUS_LABELS[previous].toLowerCase() }),
        ),
    );
  }

  return (
    <main className="page" id="main">
      <Link className={BACK} to="/admin/support">
        <Icon name="chevL" />
        {t('Back to support messages')}
      </Link>
      <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="rounded-lg border border-line bg-card" aria-labelledby="sd-h">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <h1 className="m-0 text-[1.375rem] font-semibold" id="sd-h">
                  {t('Message from {name}', { name: message.name })}
                </h1>
                <p className="t-support mt-1 mb-0">
                  {tNode(SUPPORT_TOPIC_LABELS[message.topic])} · {tNode(when(message.createdAt))}
                </p>
              </div>
              <SupportStatusBadge status={message.status} />
            </div>
            <p className="m-0 px-5 py-4 leading-relaxed whitespace-pre-wrap text-ink">
              {tNode(message.message)}
            </p>
          </section>

          <section className="rounded-lg border border-line bg-card" aria-labelledby="sd-replies-h">
            <h2
              className="m-0 border-b border-line px-5 py-4 text-[1.125rem] font-semibold"
              id="sd-replies-h"
            >
              {t('Replies')}
            </h2>
            <div className="flex flex-col gap-4 p-5">
              {message.replies.length === 0 ? (
                <p className="muted m-0">{t('No reply yet. Write one below.')}</p>
              ) : (
                <ol className="m-0 flex list-none flex-col gap-3 p-0">
                  {message.replies.map((item) => (
                    <li key={item.id} className="rounded-md bg-surface p-4">
                      <p className="t-support mt-0 mb-1">
                        <b className="text-ink">{tNode(item.admin)}</b> ·{' '}
                        {tNode(when(item.createdAt))}
                      </p>
                      <p className="m-0 leading-relaxed whitespace-pre-wrap">{tNode(item.body)}</p>
                    </li>
                  ))}
                </ol>
              )}
              <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
                <Field
                  id="sd-reply"
                  label={t('Your reply')}
                  value={reply}
                  onChange={(value) => {
                    setReply(value);
                    if (replyError) setReplyError('');
                  }}
                  rows={6}
                  maxLength={2000}
                  required
                  error={replyError}
                  help={t('Sent by email to {email}.', { email: message.email })}
                />
                <div>
                  <Button type="submit" icon="send">
                    {t('Send reply')}
                  </Button>
                </div>
              </form>
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-6" aria-label={t('About this message')}>
          <section className="rounded-lg border border-line bg-card p-5" aria-labelledby="sd-who-h">
            <h2 className="mt-0 mb-3 text-[1.125rem] font-semibold" id="sd-who-h">
              {t('Sender')}
            </h2>
            <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-ink [&_dt]:font-semibold [&_dt]:text-muted [&_dd]:m-0 [&_dd]:min-w-0 [&_dd]:break-words">
              <dt>{t('Name')}</dt>
              <dd>{tNode(message.name)}</dd>
              <dt>{t('Email')}</dt>
              <dd>
                <a className="font-semibold text-blue" href={`mailto:${message.email}`}>
                  {tNode(message.email)}
                </a>
              </dd>
              <dt>{t('Account')}</dt>
              <dd>
                {message.account
                  ? t('Signed in as a {p0}', { p0: message.account.role.toLowerCase() })
                  : t('Guest (not signed in)')}
              </dd>
            </dl>
          </section>

          <section className="rounded-lg border border-line bg-card p-5" aria-labelledby="sd-st-h">
            <h2 className="mt-0 mb-1 text-[1.125rem] font-semibold" id="sd-st-h">
              {t('Status')}
            </h2>
            <p className="t-support mt-0 mb-3">
              {t('Sending a reply moves a new message to In progress.')}
            </p>
            <div className="flex flex-col gap-2">
              {message.status === 'NEW' && (
                <Button
                  variant="secondary"
                  icon="clock"
                  onClick={() => changeStatus('IN_PROGRESS')}
                >
                  {t('Mark as in progress')}
                </Button>
              )}
              {message.status !== 'RESOLVED' ? (
                <Button variant="success" icon="check" onClick={() => setConfirming('RESOLVED')}>
                  {t('Mark as resolved')}
                </Button>
              ) : (
                <Button variant="secondary" icon="undo" onClick={() => changeStatus('IN_PROGRESS')}>
                  {t('Reopen')}
                </Button>
              )}
            </div>
          </section>
        </aside>
      </div>
      {confirming && (
        <ConfirmDialog
          title={t('Mark this message as resolved?')}
          body={
            message.replies.length
              ? t('It moves to Resolved. You can reopen it later.')
              : t('You have not replied yet. It moves to Resolved. You can reopen it later.')
          }
          confirm={t('Mark as resolved')}
          tone="success"
          icon="check"
          onConfirm={() => changeStatus(confirming)}
          onCancel={() => setConfirming(null)}
        />
      )}
    </main>
  );
}
