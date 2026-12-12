import { APPLICATION_STATUS_LABELS, applicationActions, type ApplicationItem } from '@urcst/shared';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDate, formatRwf } from '../lib/format';
import { t } from '../i18n';
import { AvailabilityBadge, Badge } from './Badge';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { Icon } from './Icon';
import { ApplicationStatusBadge, formatCalendarDay, Timeline, useAction } from './Workflow';

type Dialog = 'withdraw' | 'reply' | 'move-in' | 'request-info' | 'accept' | 'reject' | null;

export function ApplicationCard({
  application,
  side,
  open = false,
  listKey,
}: {
  application: ApplicationItem;
  side: 'STUDENT' | 'LANDLORD';
  open?: boolean;
  listKey: unknown[];
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const { busy, run } = useAction();
  const card = useRef<HTMLLIElement>(null);
  const actions = applicationActions(application, side);
  const keys = [listKey, ['applications']];
  const { property, applicant } = application;

  useEffect(() => {
    if (open) card.current?.scrollIntoView({ block: 'center' });
  }, [open]);

  const close = () => setDialog(null);
  const lastQuestion =
    application.status === 'INFO_REQUESTED'
      ? [...application.history].reverse().find((item) => item.status === 'INFO_REQUESTED')?.note
      : null;

  return (
    <li
      ref={card}
      className={`list-item flex flex-col gap-3 rounded-lg border bg-card p-4 ${open ? 'border-blue' : 'border-line'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <span className="grid h-14 w-16 flex-none place-items-center overflow-hidden rounded-md border border-line bg-surface text-muted">
            {property.coverUrl ? (
              <img className="size-full object-cover" src={property.coverUrl} alt="" />
            ) : (
              <Icon name="image" />
            )}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <Link className="font-semibold" to={`/properties/${property.id}`}>
              {property.title}
            </Link>
            <span className="t-support">
              {property.area} · <span className="num">{formatRwf(property.rentRwf)}</span>
              {t('/ month')}
            </span>
            <span className="t-support">
              {t('Sent {date}', { date: formatDate(application.createdAt) })}
            </span>
          </span>
        </div>
        <span className="flex flex-wrap gap-2">
          <ApplicationStatusBadge status={application.status} />
          {side === 'LANDLORD' && <AvailabilityBadge availability={property.availability} />}
          {application.needsAction && (
            <Badge tone="new" icon="bell">
              {t('Needs your answer')}
            </Badge>
          )}
        </span>
      </div>

      {lastQuestion && (
        <div className="notice warn">
          <Icon name="help" />
          <span>
            <b>{side === 'STUDENT' ? t('The landlord asks:') : t('You asked:')}</b> {lastQuestion}
          </span>
        </div>
      )}

      {application.status === 'ACCEPTED' && (
        <div className="notice ok">
          <Icon name="check" />
          <span>
            {side === 'STUDENT'
              ? t(
                  'The landlord accepted your application. Agree the details with them, then confirm here once you have moved in.',
                )
              : t(
                  'You accepted this application. The room is not marked occupied automatically: change its availability when the student moves in.',
                )}{' '}
            {application.studentConfirmed && t('The student confirmed moving in.')}{' '}
            {application.landlordConfirmed && t('The landlord confirmed the move-in.')}
          </span>
        </div>
      )}

      <dl className="m-0 grid gap-2 sm:grid-cols-2">
        {side === 'LANDLORD' ? (
          <div>
            <dt className="t-support">{t('Applicant')}</dt>
            <dd className="m-0 font-semibold">
              {applicant.name}
              {applicant.phone && (
                <>
                  {' · '}
                  <a href={`tel:${applicant.phone.replace(/\s/g, '')}`}>{applicant.phone}</a>
                </>
              )}
              {applicant.email && (
                <>
                  {' · '}
                  <a href={`mailto:${applicant.email}`}>{applicant.email}</a>
                </>
              )}
            </dd>
          </div>
        ) : (
          <div>
            <dt className="t-support">{t('Landlord')}</dt>
            <dd className="m-0 font-semibold">{application.landlord.name}</dd>
          </div>
        )}
        <div>
          <dt className="t-support">{t('Move-in and stay')}</dt>
          <dd className="m-0">
            {application.moveInDate
              ? formatCalendarDay(application.moveInDate, 'short')
              : t('Date not given')}
            {' · '}
            {application.stayMonths
              ? t('{months} months', { months: application.stayMonths })
              : t('Length not given')}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="t-support">{side === 'STUDENT' ? t('Your message') : t('Message')}</dt>
          <dd className="m-0 whitespace-pre-line">{application.message}</dd>
        </div>
        {application.landlordNote && (
          <div className="sm:col-span-2">
            <dt className="t-support">{t('Landlord note')}</dt>
            <dd className="m-0 whitespace-pre-line">{application.landlordNote}</dd>
          </div>
        )}
      </dl>

      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.includes('reply') && (
            <Button size="sm" icon="send" onClick={() => setDialog('reply')}>
              {t('Answer the landlord')}
            </Button>
          )}
          {actions.includes('start-review') && (
            <Button
              size="sm"
              variant="secondary"
              icon="eye"
              disabled={busy}
              onClick={() =>
                void run(
                  () => api.decideApplication(application.id, { decision: 'UNDER_REVIEW' }),
                  'Marked as under review. The student was told.',
                  { keys },
                )
              }
            >
              {t('Start review')}
            </Button>
          )}
          {actions.includes('request-info') && (
            <Button
              size="sm"
              variant="secondary"
              icon="help"
              onClick={() => setDialog('request-info')}
            >
              {t('Ask for information')}
            </Button>
          )}
          {actions.includes('accept') && (
            <Button size="sm" variant="success" icon="check" onClick={() => setDialog('accept')}>
              {t('Accept')}
            </Button>
          )}
          {actions.includes('reject') && (
            <Button size="sm" variant="danger-outline" icon="x" onClick={() => setDialog('reject')}>
              {t('Decline')}
            </Button>
          )}
          {actions.includes('confirm-move-in') && (
            <Button size="sm" variant="secondary" icon="home" onClick={() => setDialog('move-in')}>
              {t('Confirm move-in')}
            </Button>
          )}
          {actions.includes('withdraw') && (
            <Button
              size="sm"
              variant="danger-outline"
              icon="undo"
              onClick={() => setDialog('withdraw')}
            >
              {t('Withdraw')}
            </Button>
          )}
        </div>
      )}

      <details open={open}>
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-blue-700">
          {t('History')}
        </summary>
        <Timeline
          title="What happened"
          items={application.history.map((item) => ({
            label: APPLICATION_STATUS_LABELS[item.status],
            note: item.note,
            by: item.by,
            at: item.createdAt,
          }))}
        />
      </details>

      {dialog === 'withdraw' && (
        <ConfirmDialog
          title={t('Withdraw this application?')}
          body={t(
            'The landlord will be told. You can apply again later if the room is still free.',
          )}
          confirm={t('Withdraw application')}
          tone="danger"
          icon="undo"
          onCancel={close}
          onConfirm={() => {
            close();
            void run(() => api.withdrawApplication(application.id), 'Application withdrawn.', {
              keys,
            });
          }}
        />
      )}
      {dialog === 'reply' && (
        <ConfirmDialog
          title={t('Answer the landlord')}
          body={
            lastQuestion ? `${t('The landlord asks:')} ${lastQuestion}` : t('Write your answer.')
          }
          confirm={t('Send answer')}
          icon="send"
          field={{ label: 'Your answer', required: 'Please write your answer for the landlord.' }}
          onCancel={close}
          onConfirm={(message) => {
            close();
            void run(
              () => api.replyToApplication(application.id, message),
              'Answer sent to the landlord.',
              { keys },
            );
          }}
        />
      )}
      {dialog === 'request-info' && (
        <ConfirmDialog
          title={t('Ask the student for information')}
          body={t('The student will see your question and can answer here.')}
          confirm={t('Send question')}
          icon="help"
          field={{ label: 'Your question', required: 'Please say what information you need.' }}
          onCancel={close}
          onConfirm={(note) => {
            close();
            void run(
              () => api.decideApplication(application.id, { decision: 'INFO_REQUESTED', note }),
              'Question sent to the student.',
              { keys },
            );
          }}
        />
      )}
      {(dialog === 'accept' || dialog === 'reject') && (
        <ConfirmDialog
          title={
            dialog === 'accept' ? t('Accept this application?') : t('Decline this application?')
          }
          body={
            dialog === 'accept'
              ? t(
                  'The student will be told. This does not mark the room occupied or make a contract. Agree the details directly with the student.',
                )
              : t('The student will be told. A short, kind note helps.')
          }
          confirm={dialog === 'accept' ? t('Accept application') : t('Decline application')}
          tone={dialog === 'accept' ? 'success' : 'danger'}
          icon={dialog === 'accept' ? 'check' : 'x'}
          field={{ label: 'Note for the student (optional)' }}
          onCancel={close}
          onConfirm={(note) => {
            const decision = dialog === 'accept' ? 'ACCEPTED' : 'REJECTED';
            close();
            void run(
              () => api.decideApplication(application.id, { decision, note: note || undefined }),
              decision === 'ACCEPTED'
                ? 'Application accepted. The student was told.'
                : 'Application declined. The student was told.',
              { keys },
            );
          }}
        />
      )}
      {dialog === 'move-in' && (
        <ConfirmDialog
          title={t('Confirm the move-in?')}
          body={
            side === 'STUDENT'
              ? t(
                  'Confirm only once you have moved in. When the landlord confirms too, the application is marked "Moved in".',
                )
              : t(
                  'Confirm only once the student has moved in. Remember to mark the room occupied on My properties.',
                )
          }
          confirm={t('Confirm move-in')}
          tone="success"
          icon="home"
          onCancel={close}
          onConfirm={() => {
            close();
            void run(
              () =>
                side === 'STUDENT'
                  ? api.confirmMoveIn(application.id)
                  : api.landlordConfirmMoveIn(application.id),
              'Move-in confirmed.',
              { keys },
            );
          }}
        />
      )}
    </li>
  );
}
