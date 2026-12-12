import { useQuery } from '@tanstack/react-query';
import {
  addDays,
  applySchema,
  bookViewingSchema,
  kigaliMoment,
  kigaliParts,
  kigaliToday,
  STAY_MONTHS,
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
import { formatCalendarDay, serverFields, Switch, useAction } from './Workflow';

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

export function ApplyDialog({
  property,
  onClose,
}: {
  property: Pick<PropertyDetail, 'id' | 'title'>;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [message, setMessage] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [stay, setStay] = useState<string>('none');
  const [sharePhone, setSharePhone] = useState(false);
  const [shareEmail, setShareEmail] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const { busy, run } = useAction();

  async function send() {
    const parsed = applySchema.safeParse({
      message,
      moveInDate: moveInDate || undefined,
      stayMonths: stay === 'none' ? undefined : Number(stay),
      sharePhone,
      shareEmail,
    });
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    let failure: unknown;
    const result = await run(
      () =>
        api.apply(property.id, parsed.data).catch((error: unknown) => {
          failure = error;
          throw error;
        }),
      'Application sent. The landlord will review it.',
      { keys: [['applications']] },
    );
    if (result) setDone(true);
    else setErrors(serverFields(failure));
  }

  if (done) {
    return (
      <Modal
        title={t('Application sent')}
        icon="check"
        tone="success"
        onClose={onClose}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              {t('Close')}
            </Button>
            <Link className={buttonClass()} to="/student/applications">
              {t('Go to my applications')}
            </Link>
          </>
        }
      >
        <p>{t('You will get a notification when the landlord replies.')}</p>
      </Modal>
    );
  }

  return (
    <Modal
      wide
      title={t('Apply for {title}', { title: property.title })}
      icon="doc"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button icon="send" disabled={busy} onClick={() => void send()}>
            {t('Send application')}
          </Button>
        </>
      }
    >
      <div className="notice info">
        <Icon name="info" />
        <span>
          {t(
            'Applying tells the landlord you want to rent this room. It does not reserve the room, take any payment or make a contract. You agree terms directly with the landlord.',
          )}
        </span>
      </div>
      <Field
        id="apply-message"
        label={t('About you')}
        required
        rows={4}
        maxLength={1000}
        value={message}
        placeholder={t(
          'e.g. I am a second-year student at CST. I am quiet, tidy and can pay at the start of each month.',
        )}
        error={errors.message}
        onChange={setMessage}
      />
      <Field
        id="apply-move-in"
        label={t('When would you like to move in? (optional)')}
        type="date"
        value={moveInDate}
        error={errors.moveInDate}
        onChange={setMoveInDate}
      />
      <PickGroup
        label={t('How long do you plan to stay?')}
        value={stay}
        compact
        error={errors.stayMonths}
        options={[
          { value: 'none', label: 'Not sure yet' },
          ...STAY_MONTHS.map((months) => ({
            value: String(months),
            label: t('{months} months', { months }),
          })),
        ]}
        onChange={setStay}
      />
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="t-label mb-1">{t('What the landlord can see')}</legend>
        <p className="t-support m-0">
          {t('Your name and message are always shared. Contact details only if you choose.')}
        </p>
        <Switch
          label={t('Share my phone number')}
          hint={user?.phone ? user.phone : t('Add a phone number in your account first.')}
          checked={sharePhone}
          disabled={!user?.phone}
          onChange={setSharePhone}
        />
        <Switch
          label={t('Share my email address')}
          hint={user?.email ?? ''}
          checked={shareEmail}
          onChange={setShareEmail}
        />
        {errors.sharePhone && (
          <p className="err-msg">
            <Icon name="alert" />
            {tNode(errors.sharePhone)}
          </p>
        )}
      </fieldset>
    </Modal>
  );
}

/** Book a viewing and Apply, on an approved listing. Guests are asked to log in first. */
export function StudentPropertyActions({ property }: { property: PropertyDetail }) {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState<'view' | 'apply' | null>(null);
  if (property.reviewStatus !== 'APPROVED') return null;
  if (user && user.role !== 'STUDENT') return null;
  const occupied = property.availability !== 'AVAILABLE';

  if (!user) {
    return (
      <p className="t-support m-0">
        <Link to="/login" state={{ from: location.pathname }}>
          {t('Log in as a student')}
        </Link>{' '}
        {t('to book a viewing or apply for this room.')}
      </p>
    );
  }
  if (occupied) {
    return (
      <p className="t-support m-0">
        {t('Viewings and applications open again when the landlord marks the room available.')}
      </p>
    );
  }
  return (
    <>
      <div className="row price-row">
        <Button variant="outline" icon="clock" onClick={() => setOpen('view')}>
          {t('Book a viewing')}
        </Button>
        <Button variant="outline" icon="doc" onClick={() => setOpen('apply')}>
          {t('Apply')}
        </Button>
      </div>
      {open === 'view' && <BookViewingDialog property={property} onClose={() => setOpen(null)} />}
      {open === 'apply' && <ApplyDialog property={property} onClose={() => setOpen(null)} />}
    </>
  );
}
