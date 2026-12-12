import { useQuery } from '@tanstack/react-query';
import {
  addDays,
  kigaliMoment,
  kigaliParts,
  kigaliToday,
  VIEWING_TIMES,
  viewingTimeProblem,
  type ViewingScope,
} from '@urcst/shared';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CountTabs } from '../../admin/Tabs';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { PickGroup, ToggleChip } from '../../components/PickGroup';
import { LIST_PAGE_SIZE, ScopedList } from '../../components/ScopedList';
import { ErrorState, Skeleton } from '../../components/StateBlocks';
import { ViewingCard } from '../../components/ViewingCard';
import {
  formatCalendarDay,
  PageHeader,
  useAction,
  ViewingStatusBadge,
} from '../../components/Workflow';
import { api } from '../../lib/api';
import { t, tNode } from '../../i18n';

const SCOPES: { value: ViewingScope; label: string }[] = [
  { value: 'requests', label: 'Needs your answer' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
  { value: 'all', label: 'All' },
];

/** Monday of the week that holds `date`. */
function weekStart(date: string) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
}

function Calendar() {
  const [from, setFrom] = useState(() => weekStart(kigaliToday()));
  const { data, isError, refetch } = useQuery({
    queryKey: ['viewings', 'calendar', from],
    queryFn: () => api.landlordCalendar(from),
  });
  const days = Array.from({ length: 7 }, (_, index) => addDays(from, index));

  return (
    <section className="panel">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="t-card m-0">
          {t('Week of {date}', { date: formatCalendarDay(from, 'short') })}
        </h2>
        <span className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            icon="chevL"
            onClick={() => setFrom(addDays(from, -7))}
          >
            {t('Previous week')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setFrom(weekStart(kigaliToday()))}>
            {t('This week')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setFrom(addDays(from, 7))}>
            {t('Next week')} <Icon name="chevR" />
          </Button>
        </span>
      </div>
      {isError ? (
        <ErrorState
          title={t('The calendar could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      ) : !data ? (
        <Skeleton height={200} />
      ) : (
        <ol className="m-0 grid list-none gap-2 p-0 md:grid-cols-7">
          {days.map((day) => {
            const items = data.items.filter((item) => kigaliParts(item.startsAt).date === day);
            return (
              <li
                key={day}
                className="flex min-h-24 flex-col gap-1.5 rounded-md border border-line p-2"
              >
                <b className="text-sm">{tNode(formatCalendarDay(day, 'short'))}</b>
                {items.length === 0 ? (
                  <span className="t-support">{t('No viewings')}</span>
                ) : (
                  items.map((item) => (
                    <Link
                      key={item.id}
                      className="flex flex-col gap-1 rounded-sm bg-surface p-1.5 text-sm no-underline"
                      to={`?scope=all&open=${item.id}`}
                    >
                      <span className="num font-semibold">{kigaliParts(item.startsAt).time}</span>
                      <span className="truncate">{item.property.title}</span>
                      <span className="truncate text-muted">{item.student.name}</span>
                      <ViewingStatusBadge status={item.status} />
                    </Link>
                  ))
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function FreeTimes() {
  const today = kigaliToday();
  const days = Array.from({ length: 21 }, (_, index) => addDays(today, index)).filter((day) =>
    VIEWING_TIMES.some((time) => viewingTimeProblem(kigaliMoment(day, time)) === null),
  );
  const [date, setDate] = useState<string>();
  const [times, setTimes] = useState<string[]>([]);
  const { busy, run } = useAction();
  const { data, isError, refetch } = useQuery({
    queryKey: ['viewings', 'slots'],
    queryFn: api.landlordSlots,
  });
  const choices = date
    ? VIEWING_TIMES.filter((time) => viewingTimeProblem(kigaliMoment(date, time)) === null)
    : [];
  const byDay = new Map<string, { id: string; time: string }[]>();
  for (const slot of data?.items ?? []) {
    const { date: day, time } = kigaliParts(slot.startsAt);
    byDay.set(day, [...(byDay.get(day) ?? []), { id: slot.id, time }]);
  }

  return (
    <section className="panel flex flex-col gap-4">
      <div>
        <h2 className="t-card m-0">{t('Times you are free for viewings')}</h2>
        <p className="t-support m-0">
          {t(
            'Students can only pick from these times. With no times set, students can ask for any half hour from 08:00 to 17:30.',
          )}
        </p>
      </div>
      <PickGroup
        label={t('Day')}
        value={date}
        none={t('Nothing yet')}
        compact
        options={days.map((value) => ({ value, label: formatCalendarDay(value, 'short') }))}
        onChange={(value) => {
          setDate(value);
          setTimes([]);
        }}
      />
      {date && (
        <div className="flex flex-col gap-2">
          <span className="t-label">
            {t('Times')}{' '}
            <span className="t-support">{t('Selected: {count}', { count: times.length })}</span>
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Times')}>
            {choices.map((time) => (
              <ToggleChip
                key={time}
                label={time}
                pressed={times.includes(time)}
                onToggle={() =>
                  setTimes(
                    times.includes(time)
                      ? times.filter((value) => value !== time)
                      : [...times, time],
                  )
                }
              />
            ))}
          </div>
          <Button
            className="self-start"
            icon="plus"
            disabled={busy || times.length === 0}
            onClick={() =>
              void run(
                () => api.addSlots(date, times),
                'Free times saved. Students can pick them now.',
                {
                  keys: [['viewings', 'slots']],
                },
              ).then((done) => done && setTimes([]))
            }
          >
            {t('Save these times')}
          </Button>
        </div>
      )}
      {isError ? (
        <ErrorState
          title={t('Your free times could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      ) : !data ? (
        <Skeleton height={80} />
      ) : byDay.size === 0 ? (
        <p className="t-support m-0">{t('You have not set any free times.')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {[...byDay.entries()].map(([day, slots]) => (
            <li key={day} className="flex flex-wrap items-center gap-2">
              <b className="w-36">{tNode(formatCalendarDay(day, 'short'))}</b>
              {slots.map((slot) => (
                <span key={slot.id} className="fchip inline-flex items-center gap-1">
                  {slot.time}
                  <button
                    type="button"
                    className="grid min-h-8 min-w-8 cursor-pointer place-items-center border-0 bg-transparent"
                    aria-label={t('Remove {time} on {day}', {
                      time: slot.time,
                      day: formatCalendarDay(day, 'short'),
                    })}
                    onClick={() =>
                      void run(() => api.removeSlot(slot.id), 'Time removed.', {
                        keys: [['viewings', 'slots']],
                      })
                    }
                  >
                    <Icon name="x" />
                  </button>
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LandlordViewingsPage() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') ?? 'list';

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('House viewings')}
        intro={t('Confirm, decline or move visits from students. All times are Kigali time.')}
      />
      <div className="mb-4">
        <CountTabs
          label={t('Viewing views')}
          value={view}
          options={[
            { value: 'list', label: 'Requests and visits' },
            { value: 'calendar', label: 'Calendar' },
            { value: 'times', label: 'Free times' },
          ]}
          onChange={(value) => setParams(value === 'list' ? {} : { view: value })}
        />
      </div>
      {view === 'calendar' ? (
        <Calendar />
      ) : view === 'times' ? (
        <FreeTimes />
      ) : (
        <ScopedList
          queryKey={['viewings', 'landlord']}
          scopes={SCOPES}
          defaultScope="requests"
          load={(scope, page) => api.landlordViewings(scope, page, LIST_PAGE_SIZE)}
          render={(viewing, open, listKey) => (
            <ViewingCard
              key={viewing.id}
              viewing={viewing}
              side="LANDLORD"
              open={open}
              listKey={listKey}
            />
          )}
          empty={{
            requests: {
              title: t('Nothing needs your answer'),
              text: t('New viewing requests appear here.'),
            },
            upcoming: {
              title: t('No upcoming viewings'),
              text: t('Confirmed visits appear here.'),
            },
            past: {
              title: t('No past viewings'),
              text: t('Finished, cancelled and declined visits appear here.'),
            },
            all: {
              title: t('No viewings yet'),
              text: t('When a student asks to visit one of your listings, it appears here.'),
            },
          }}
          noun={t('viewings')}
          label={t('Viewings')}
        />
      )}
    </main>
  );
}
