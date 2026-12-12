import {
  addDays,
  KIGALI_TIME_ZONE,
  kigaliMoment,
  kigaliToday,
  proposeViewingSchema,
  toFieldErrors,
  VIEWING_STATUS_LABELS,
  VIEWING_TIMES,
  viewingActions,
  viewingTimeProblem,
  type ProposeViewingInput,
  type ViewingItem,
} from '@urcst/shared';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { locale, t, tNode } from '../i18n';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { Field } from './Field';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { PickGroup } from './PickGroup';
import { formatCalendarDay, formatSlot, Timeline, useAction, ViewingStatusBadge } from './Workflow';

const DAYS = 21;

/** Pick another day and time for a viewing. */
export function TimePickerDialog({
  title,
  intro,
  confirm,
  onSave,
  onClose,
}: {
  title: string;
  intro: string;
  confirm: string;
  onSave: (input: ProposeViewingInput) => void;
  onClose: () => void;
}) {
  const today = kigaliToday();
  const days = Array.from({ length: DAYS }, (_, index) => addDays(today, index)).filter((day) =>
    VIEWING_TIMES.some((time) => viewingTimeProblem(kigaliMoment(day, time)) === null),
  );
  const [date, setDate] = useState<string>();
  const [time, setTime] = useState<string>();
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const times = date
    ? VIEWING_TIMES.filter((value) => viewingTimeProblem(kigaliMoment(date, value)) === null)
    : [];

  function save() {
    const parsed = proposeViewingSchema.safeParse({ date, time, note: note.trim() || undefined });
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }
    onSave(parsed.data);
  }

  return (
    <Modal
      wide
      title={title}
      icon="clock"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button onClick={save}>{tNode(confirm)}</Button>
        </>
      }
    >
      <p className="t-support">{tNode(intro)}</p>
      <PickGroup
        label={t('Day')}
        value={date}
        none={t('Nothing yet')}
        compact
        error={errors.date}
        options={days.map((value) => ({ value, label: formatCalendarDay(value, 'short') }))}
        onChange={(value) => {
          setDate(value);
          setTime(undefined);
        }}
      />
      {date && (
        <PickGroup
          label={t('Time')}
          value={time}
          none={t('Nothing yet')}
          compact
          error={errors.time}
          options={times.map((value) => ({ value, label: value }))}
          onChange={setTime}
        />
      )}
      <Field
        id="time-note"
        label={t('Note (optional)')}
        rows={2}
        maxLength={500}
        value={note}
        error={errors.note}
        onChange={setNote}
      />
    </Modal>
  );
}

type Dialog = 'cancel' | 'reschedule' | 'reject' | 'propose' | 'landlord-cancel' | 'outcome' | null;

/** Statuses that are over, shown with a grey date block. */
const PAST_STATUSES = new Set<ViewingItem['status']>([
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
  'NO_SHOW',
]);

/** Weekday, day, month and time of a viewing, in Kigali time, for the date block. */
function dateParts(iso: string) {
  const date = new Date(iso);
  const part = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleString(locale(), { ...options, timeZone: KIGALI_TIME_ZONE });
  return {
    weekday: part({ weekday: 'short' }),
    day: part({ day: 'numeric' }),
    month: part({ month: 'short' }),
    time: part({ hour: '2-digit', minute: '2-digit', hour12: false }),
  };
}

function initials(name: string) {
  const words = name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (
    words
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join('') || '?'
  );
}

export function ViewingCard({
  viewing,
  side,
  open = false,
  listKey,
}: {
  viewing: ViewingItem;
  side: 'STUDENT' | 'LANDLORD';
  /** Opened from a notification: scrolled to and shown with its history. */
  open?: boolean;
  listKey: unknown[];
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [showHistory, setShowHistory] = useState(open);
  const { busy, run } = useAction();
  const card = useRef<HTMLLIElement>(null);
  const actions = viewingActions(viewing, side);
  const keys = [listKey, ['viewings'], ['viewing-slots']];
  const { property } = viewing;

  useEffect(() => {
    if (open) card.current?.scrollIntoView({ block: 'center' });
  }, [open]);

  function close() {
    setDialog(null);
  }

  const when = dateParts(viewing.startsAt);
  const past = PAST_STATUSES.has(viewing.status);
  const other =
    side === 'STUDENT'
      ? { role: t('Landlord'), name: viewing.landlord.name, phone: viewing.landlord.phone }
      : { role: t('Student'), name: viewing.student.name, phone: null };

  return (
    <li
      ref={card}
      className={`list-item flex flex-col items-stretch gap-0 overflow-hidden rounded-lg border bg-card p-0 shadow-soft ${open ? 'border-blue ring-2 ring-blue-100' : 'border-line'}`}
    >
      <div className="flex gap-4 p-4 max-phone:flex-col">
        <div
          className={`flex w-24 flex-none flex-col items-center rounded-md border py-2 text-center max-phone:w-full max-phone:flex-row max-phone:justify-center max-phone:gap-3 ${past ? 'border-line bg-surface text-muted' : 'border-blue-100 bg-blue-50 text-blue-700'}`}
        >
          <span className="text-sm font-semibold uppercase">{when.weekday}</span>
          <span className="num text-[1.75rem] leading-tight font-semibold text-ink">
            {when.day}
          </span>
          <span className="text-sm font-semibold">{when.month}</span>
          <span className="num mt-1.5 w-full border-t border-current/20 pt-1.5 font-semibold text-ink max-phone:mt-0 max-phone:w-auto max-phone:border-t-0 max-phone:pt-0">
            {when.time}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <Link className="text-lg font-semibold" to={`/properties/${property.id}`}>
                {property.title}
              </Link>
              <span className="t-support inline-flex items-center gap-1">
                <Icon name="pin" />
                {property.area}
                {property.landmark && property.landmark !== '-' ? ` · ${property.landmark}` : ''}
              </span>
            </div>
            <ViewingStatusBadge status={viewing.status} />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className="grid size-11 flex-none place-items-center rounded-full bg-slate-100 font-semibold text-ink"
              aria-hidden="true"
            >
              {initials(other.name)}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="t-support">{other.role}</span>
              <span className="font-semibold">{other.name}</span>
            </span>
            {other.phone && (
              <a
                className="ml-auto inline-flex min-h-11 items-center gap-1.5 font-semibold"
                href={`tel:${other.phone.replace(/\s/g, '')}`}
              >
                <Icon name="phone" />
                {other.phone}
              </a>
            )}
          </div>

          {viewing.status === 'RESCHEDULE_REQUESTED' && viewing.proposedStartsAt && (
            <div className="notice warn m-0">
              <Icon name="refresh" />
              <span>
                {viewing.proposedBy === (side === 'STUDENT' ? 'LANDLORD' : 'STUDENT')
                  ? side === 'STUDENT'
                    ? t('The landlord suggested a new time: {when}.', {
                        when: formatSlot(viewing.proposedStartsAt),
                      })
                    : t('The student asked for a new time: {when}.', {
                        when: formatSlot(viewing.proposedStartsAt),
                      })
                  : t('You suggested a new time: {when}. Waiting for an answer.', {
                      when: formatSlot(viewing.proposedStartsAt),
                    })}
              </span>
            </div>
          )}

          {(viewing.message || viewing.landlordNote) && (
            <dl className="m-0 grid gap-2 tablet:grid-cols-2">
              {viewing.message && (
                <div className="rounded-md border-l-4 border-blue bg-surface px-3 py-2">
                  <dt className="t-support inline-flex items-center gap-1.5">
                    <Icon name="message" />
                    {t('Student message')}
                  </dt>
                  <dd className="m-0 mt-1">{viewing.message}</dd>
                </div>
              )}
              {viewing.landlordNote && (
                <div className="rounded-md border-l-4 border-line-strong bg-surface px-3 py-2">
                  <dt className="t-support inline-flex items-center gap-1.5">
                    <Icon name="edit" />
                    {t('Landlord note')}
                  </dt>
                  <dd className="m-0 mt-1">{viewing.landlordNote}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-4 py-3">
        {actions.includes('confirm') && (
          <Button
            size="sm"
            variant="success"
            icon="check"
            disabled={busy}
            onClick={() =>
              void run(
                () => api.confirmViewing(viewing.id),
                'Viewing confirmed. The student was told.',
                { keys },
              )
            }
          >
            {viewing.status === 'RESCHEDULE_REQUESTED' ? t('Accept new time') : t('Confirm')}
          </Button>
        )}
        {actions.includes('accept-proposal') && (
          <Button
            size="sm"
            variant="success"
            icon="check"
            disabled={busy}
            onClick={() =>
              void run(
                () => api.acceptViewingProposal(viewing.id),
                'New time accepted. Your viewing is confirmed.',
                {
                  keys,
                },
              )
            }
          >
            {t('Accept new time')}
          </Button>
        )}
        {actions.includes('propose') && (
          <Button size="sm" variant="secondary" icon="refresh" onClick={() => setDialog('propose')}>
            {t('Suggest another time')}
          </Button>
        )}
        {actions.includes('reschedule') && (
          <Button
            size="sm"
            variant="secondary"
            icon="refresh"
            onClick={() => setDialog('reschedule')}
          >
            {t('Ask for another time')}
          </Button>
        )}
        {actions.includes('outcome') && (
          <Button size="sm" variant="secondary" icon="check" onClick={() => setDialog('outcome')}>
            {t('Record what happened')}
          </Button>
        )}
        {actions.includes('reject') && (
          <Button size="sm" variant="danger-outline" icon="x" onClick={() => setDialog('reject')}>
            {t('Decline')}
          </Button>
        )}
        {(actions.includes('cancel') || actions.includes('landlord-cancel')) && (
          <Button
            size="sm"
            variant="danger-outline"
            icon="x"
            onClick={() => setDialog(side === 'STUDENT' ? 'cancel' : 'landlord-cancel')}
          >
            {t('Cancel viewing')}
          </Button>
        )}
        <button
          type="button"
          className="ml-auto inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border-0 bg-transparent px-2 font-semibold text-blue-700 hover:bg-blue-50"
          aria-expanded={showHistory}
          aria-controls={`history-${viewing.id}`}
          onClick={() => setShowHistory(!showHistory)}
        >
          {showHistory ? t('Hide history') : t('Show history')}
          <span className={`transition-transform ${showHistory ? 'rotate-180' : ''}`}>
            <Icon name="chevD" />
          </span>
        </button>
      </div>

      {showHistory && (
        <div className="border-t border-line px-4 py-3" id={`history-${viewing.id}`}>
          <Timeline
            title="What happened"
            items={viewing.history.map((item) => ({
              label: VIEWING_STATUS_LABELS[item.status],
              note: item.startsAt
                ? `${t('Time:')} ${formatSlot(item.startsAt)}${item.note ? `\n${item.note}` : ''}`
                : item.note,
              by: item.by,
              at: item.createdAt,
            }))}
          />
        </div>
      )}

      {(dialog === 'propose' || dialog === 'reschedule') && (
        <TimePickerDialog
          title={dialog === 'propose' ? t('Suggest another time') : t('Ask for another time')}
          intro={
            dialog === 'propose'
              ? t('The student will be asked to accept the new time. All times are Kigali time.')
              : t('The landlord will be asked to accept the new time. All times are Kigali time.')
          }
          confirm={t('Send new time')}
          onClose={close}
          onSave={(input) => {
            close();
            void run(
              () =>
                dialog === 'propose'
                  ? api.proposeViewing(viewing.id, input)
                  : api.rescheduleViewing(viewing.id, input),
              'New time sent.',
              { keys },
            );
          }}
        />
      )}
      {(dialog === 'cancel' || dialog === 'landlord-cancel' || dialog === 'reject') && (
        <ConfirmDialog
          title={dialog === 'reject' ? t('Decline this viewing?') : t('Cancel this viewing?')}
          body={
            side === 'STUDENT'
              ? t('The landlord will be told. You can book another time later.')
              : t('The student will be told. Add a short note so they know why.')
          }
          confirm={dialog === 'reject' ? t('Decline viewing') : t('Cancel viewing')}
          tone="danger"
          icon="x"
          field={{ label: 'Note (optional)', placeholder: t('e.g. The room has just been taken.') }}
          onCancel={close}
          onConfirm={(note) => {
            close();
            const text = note || undefined;
            void run(
              () =>
                dialog === 'reject'
                  ? api.rejectViewing(viewing.id, text)
                  : dialog === 'cancel'
                    ? api.cancelViewing(viewing.id, text)
                    : api.landlordCancelViewing(viewing.id, text),
              dialog === 'reject' ? 'Viewing declined.' : 'Viewing cancelled.',
              { keys },
            );
          }}
        />
      )}
      {dialog === 'outcome' && (
        <Modal
          title={t('How did the viewing go?')}
          icon="check"
          onClose={close}
          footer={
            <Button variant="secondary" onClick={close}>
              {t('Cancel')}
            </Button>
          }
        >
          <p>
            {t('This helps keep the history accurate. Students who came can review the property.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="success"
              icon="check"
              onClick={() => {
                close();
                void run(
                  () => api.viewingOutcome(viewing.id, 'COMPLETED'),
                  'Viewing marked as completed.',
                  { keys },
                );
              }}
            >
              {t('The student came')}
            </Button>
            <Button
              variant="secondary"
              icon="x"
              onClick={() => {
                close();
                void run(
                  () => api.viewingOutcome(viewing.id, 'NO_SHOW'),
                  'Viewing marked as missed.',
                  { keys },
                );
              }}
            >
              {t('The student did not come')}
            </Button>
          </div>
        </Modal>
      )}
    </li>
  );
}
