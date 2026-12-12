import { useQuery } from '@tanstack/react-query';
import {
  addDays,
  bookViewingSchema,
  kigaliMoment,
  kigaliParts,
  kigaliToday,
  toFieldErrors,
  VIEWING_TIMES,
  viewingTimeProblem,
  type PropertyDetail,
} from '@urcst/shared';
import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { api } from '../lib/api';
import { t, tNode } from '../i18n';
import { Button, buttonClass } from './Button';
import { Field } from './Field';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { PickGroup } from './PickGroup';
import { Skeleton } from './StateBlocks';
import { formatCalendarDay, useAction } from './Workflow';

const DAYS_SHOWN = 14;

/** Days and times a student can pick: the landlord's own free times, or any half hour. */
function useChoices(propertyId: string) {
  const slots = useQuery({
    queryKey: ['viewing-slots', propertyId],
    queryFn: () => api.viewingSlots(propertyId),
  });
  return useMemo(() => {
    if (!slots.data) return { loading: slots.isPending, offered: false, days: new Map() };
    const days = new Map<string, string[]>();
    if (slots.data.items.length > 0) {
      for (const slot of slots.data.items) {
        const { date, time } = kigaliParts(slot.startsAt);
        days.set(date, [...(days.get(date) ?? []), time]);
      }
      return { loading: false, offered: true, days };
    }
    const today = kigaliToday();
    for (let index = 0; index < DAYS_SHOWN; index += 1) {
      const date = addDays(today, index);
      const times = VIEWING_TIMES.filter(
        (time) => viewingTimeProblem(kigaliMoment(date, time)) === null,
      );
      if (times.length) days.set(date, times);
    }
    return { loading: false, offered: false, days };
  }, [slots.data, slots.isPending]);
}

export function BookViewingDialog({
  property,
  onClose,
}: {
  property: Pick<PropertyDetail, 'id' | 'title'>;
  onClose: () => void;
}) {
  const { loading, offered, days } = useChoices(property.id);
  const [date, setDate] = useState<string>();
  const [time, setTime] = useState<string>();
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const { busy, run } = useAction();
  const times: string[] = (date && days.get(date)) ?? [];

  async function send() {
    const parsed = bookViewingSchema.safeParse({
      date,
      time,
      message: message.trim() || undefined,
    });
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    const result = await run(
      () => api.bookViewing(property.id, parsed.data),
      'Viewing requested. The landlord will confirm it or suggest another time.',
      { keys: [['viewings'], ['viewing-slots', property.id]] },
    );
    if (result) setDone(true);
  }

  if (done) {
    return (
      <Modal
        title={t('Viewing requested')}
        icon="check"
        tone="success"
        onClose={onClose}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              {t('Close')}
            </Button>
            <Link className={buttonClass()} to="/student/viewings">
              {t('Go to my viewings')}
            </Link>
          </>
        }
      >
        <p>
          {t(
            'The landlord will confirm the time or suggest another. You will get a notification, and a reminder the day before.',
          )}
        </p>
        <p className="t-support">{t('A viewing is a visit only. It does not reserve the room.')}</p>
      </Modal>
    );
  }

  return (
    <Modal
      wide
      title={t('Book a viewing: {title}', { title: property.title })}
      icon="clock"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button icon="send" disabled={busy || loading} onClick={() => void send()}>
            {t('Request viewing')}
          </Button>
        </>
      }
    >
      <p className="t-support">
        {offered
          ? t('These are the times the landlord has offered. All times are Kigali time.')
          : t('Pick a day and a time. Each viewing lasts 30 minutes. All times are Kigali time.')}
      </p>
      {loading ? (
        <div role="status" aria-busy="true" aria-label={t('Loading times')}>
          <Skeleton height={90} />
        </div>
      ) : days.size === 0 ? (
        <div className="notice warn">
          <Icon name="info" />
          <span>
            {t(
              'The landlord has no free times right now. Send them a message to agree a time, or try again later.',
            )}
          </span>
        </div>
      ) : (
        <>
          <PickGroup
            label={t('Day')}
            value={date}
            none={t('Nothing yet')}
            compact
            error={errors.date}
            options={[...days.keys()].map((value) => ({
              value,
              label: formatCalendarDay(value, 'short'),
            }))}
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
          {!date && errors.time && (
            <p className="err-msg">
              <Icon name="alert" />
              {tNode(errors.time)}
            </p>
          )}
        </>
      )}
      <Field
        id="viewing-message"
        label={t('Message to the landlord (optional)')}
        rows={3}
        maxLength={500}
        value={message}
        placeholder={t('e.g. I can come after my afternoon class.')}
        error={errors.message}
        onChange={setMessage}
      />
    </Modal>
  );
}

/**
 * Book a viewing, on an approved listing. To rent the room, students contact the landlord
 * directly (Contact landlord). Guests are asked to log in first.
 */
export function StudentPropertyActions({ property }: { property: PropertyDetail }) {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  if (property.reviewStatus !== 'APPROVED') return null;
  if (user && user.role !== 'STUDENT') return null;
  const occupied = property.availability !== 'AVAILABLE';

  if (!user) {
    return (
      <p className="t-support m-0">
        <Link to="/login" state={{ from: location.pathname }}>
          {t('Log in as a student')}
        </Link>{' '}
        {t('to book a viewing of this room.')}
      </p>
    );
  }
  if (occupied) {
    return (
      <p className="t-support m-0">
        {t('Viewings open again when the landlord marks the room available.')}
      </p>
    );
  }
  return (
    <>
      <Button variant="outline" icon="clock" block onClick={() => setOpen(true)}>
        {t('Book a viewing')}
      </Button>
      {open && <BookViewingDialog property={property} onClose={() => setOpen(false)} />}
    </>
  );
}
