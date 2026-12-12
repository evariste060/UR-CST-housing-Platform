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
import { Button } from '../../components/Button';
import { StatCard } from '../../components/DashCard';
import { Icon, type IconName } from '../../components/Icon';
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
import { locale, t, tNode } from '../../i18n';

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
  const today = kigaliToday();
  const [from, setFrom] = useState(() => weekStart(today));
  const { data, isError, refetch } = useQuery({
    queryKey: ['viewings', 'calendar', from],
    queryFn: () => api.landlordCalendar(from),
  });
  const days = Array.from({ length: 7 }, (_, index) => addDays(from, index));
  const header = (day: string) => {
    const date = new Date(`${day}T12:00:00Z`);
    const part = (options: Intl.DateTimeFormatOptions) =>
      date.toLocaleDateString(locale(), { ...options, timeZone: 'UTC' });
    return { weekday: part({ weekday: 'short' }), day: part({ day: 'numeric' }) };
  };

  return (
    <section className="rounded-lg border border-line bg-card p-5 shadow-soft">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="t-card m-0">
            {t('Week of {date}', { date: formatCalendarDay(from, 'short') })}
          </h2>
          <p className="t-support m-0">{t('Select a visit to open it in the list.')}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            icon="chevL"
            aria-label={t('Previous week')}
            onClick={() => setFrom(addDays(from, -7))}
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={from === weekStart(today)}
            onClick={() => setFrom(weekStart(today))}
          >
            {t('This week')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon="chevR"
            aria-label={t('Next week')}
            onClick={() => setFrom(addDays(from, 7))}
          />
        </div>
      </div>
      {isError ? (
        <ErrorState
          title={t('The calendar could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      ) : !data ? (
        <Skeleton height={240} />
      ) : (
        <ol className="m-0 grid list-none gap-2 p-0 tablet:grid-cols-7">
          {days.map((day) => {
            const items = data.items.filter((item) => kigaliParts(item.startsAt).date === day);
            const isToday = day === today;
            const { weekday, day: number } = header(day);
            return (
              <li
                key={day}
                className={`flex min-h-36 flex-col overflow-hidden rounded-md border max-tablet:min-h-0 ${isToday ? 'border-blue' : 'border-line'}`}
              >
                <div
                  className={`flex items-baseline justify-between gap-1 px-2.5 py-2 tablet:flex-col tablet:items-start tablet:gap-0 ${isToday ? 'bg-blue text-white' : 'bg-surface'}`}
                >
                  <span className="text-sm font-semibold uppercase">{weekday}</span>
                  <span className="num text-xl leading-tight font-semibold">
                    {number}
                    {isToday && <span className="ml-1.5 text-sm font-semibold">{t('Today')}</span>}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-1.5">
                  {items.length === 0 ? (
                    <span className="t-support px-1 py-1 text-sm">{t('No viewings')}</span>
                  ) : (
                    items.map((item) => (
                      <Link
                        key={item.id}
                        className="flex flex-col gap-1 rounded-sm border border-l-4 border-line border-l-blue bg-card p-2 text-sm text-ink no-underline transition-colors hover:border-blue hover:bg-blue-50"
                        to={`?scope=all&open=${item.id}`}
                      >
                        <span className="num inline-flex items-center gap-1 font-semibold">
                          <Icon name="clock" />
                          {kigaliParts(item.startsAt).time}
                        </span>
                        <span className="font-semibold break-words">{item.property.title}</span>
                        <span className="text-muted break-words">{item.student.name}</span>
                        <ViewingStatusBadge status={item.status} />
                      </Link>
                    ))
                  )}
                </div>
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
    <div className="grid items-start gap-4 desktop:grid-cols-2">
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5 shadow-soft">
        <div className="flex gap-3">
          <span className="grid size-11 flex-none place-items-center rounded-md bg-blue-50 text-blue-700 [&_.ic]:text-inherit">
            <Icon name="plus" />
          </span>
          <div>
            <h2 className="t-card m-0">{t('Add times you are free')}</h2>
            <p className="t-support m-0">
              {t(
                'Students can only pick from these times. With no times set, students can ask for any half hour from 08:00 to 17:30.',
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="t-label inline-flex items-center gap-2">
            <span className="num grid size-7 place-items-center rounded-full bg-blue text-sm text-white">
              1
            </span>
            {t('Pick a day')}
          </span>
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
        </div>
        <div className="flex flex-col gap-2">
          <span className="t-label inline-flex items-center gap-2">
            <span
              className={`num grid size-7 place-items-center rounded-full text-sm ${date ? 'bg-blue text-white' : 'bg-slate-100 text-ink'}`}
            >
              2
            </span>
            {t('Pick the times')}{' '}
            <span className="t-support">{t('Selected: {count}', { count: times.length })}</span>
          </span>
          {date ? (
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
          ) : (
            <p className="t-support m-0">{t('Pick a day first.')}</p>
          )}
        </div>
        <Button
          className="self-start"
          icon="check"
          disabled={busy || !date || times.length === 0}
          onClick={() =>
            date &&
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
      </section>

      <section className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5 shadow-soft">
        <div className="flex gap-3">
          <span className="grid size-11 flex-none place-items-center rounded-md bg-green-50 text-green-text [&_.ic]:text-inherit">
            <Icon name="clock" />
          </span>
          <div>
            <h2 className="t-card m-0">{t('Your free times')}</h2>
            <p className="t-support m-0">{t('Remove a time if you can no longer make it.')}</p>
          </div>
        </div>
        {isError ? (
          <ErrorState
            title={t('Your free times could not be loaded.')}
            text={t('Check your internet connection, then try again.')}
            actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
          />
        ) : !data ? (
          <Skeleton height={120} />
        ) : byDay.size === 0 ? (
          <p className="m-0 rounded-md border border-dashed border-line-strong p-4 text-center text-muted">
            {t('You have not set any free times.')}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {[...byDay.entries()].map(([day, slots]) => (
              <li key={day} className="flex flex-col gap-2 rounded-md border border-line p-3">
                <b>{tNode(formatCalendarDay(day, 'long'))}</b>
                <span className="flex flex-wrap gap-1.5">
                  {slots.map((slot) => (
                    <span
                      key={slot.id}
                      className="num inline-flex min-h-11 items-center gap-0.5 rounded-full border border-line bg-surface ps-3 font-semibold"
                    >
                      {slot.time}
                      <button
                        type="button"
                        className="grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent hover:bg-red-50 hover:[&_.ic]:text-red-text"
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
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const VIEWS = [
  { value: 'list', label: 'Requests and visits', icon: 'list' },
  { value: 'calendar', label: 'Calendar', icon: 'grid' },
  { value: 'times', label: 'Free times', icon: 'clock' },
] as const satisfies readonly { value: string; label: string; icon: IconName }[];

/** Numbers at the top: what needs an answer, what is coming and the free times set. */
function Summary() {
  const counts = useQuery({
    queryKey: ['viewings', 'landlord', 'summary'],
    queryFn: () => api.landlordViewings('requests', 1, 1),
  });
  const slots = useQuery({ queryKey: ['viewings', 'slots'], queryFn: api.landlordSlots });
  const c = counts.data?.counts;
  return (
    <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
      <StatCard
        to="/landlord/viewings?scope=requests"
        label={t('Needs your answer')}
        value={c?.requests ?? 0}
        hint={t('New requests and new times')}
        icon="bell"
        tone="amber"
      />
      <StatCard
        to="/landlord/viewings?scope=upcoming"
        label={t('Upcoming')}
        value={c?.upcoming ?? 0}
        hint={t('Visits coming up')}
        icon="clock"
        tone="blue"
      />
      <StatCard
        to="/landlord/viewings?scope=past"
        label={t('Past')}
        value={c?.past ?? 0}
        hint={t('Finished, cancelled or declined')}
        icon="check"
        tone="green"
      />
      <StatCard
        to="/landlord/viewings?view=times"
        label={t('Free times set')}
        value={slots.data?.items.length ?? 0}
        hint={t('Times students can pick')}
        icon="hand"
        tone="slate"
      />
    </div>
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
      <Summary />
      <div
        className="mb-5 inline-flex flex-wrap gap-1 rounded-lg border border-line bg-card p-1 shadow-soft max-phone:flex"
        role="group"
        aria-label={t('Viewing views')}
      >
        {VIEWS.map((option) => {
          const on = option.value === view;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border-0 bg-transparent px-4 font-semibold whitespace-nowrap text-ink transition-colors hover:bg-blue-50 aria-pressed:bg-blue aria-pressed:text-white"
              onClick={() => setParams(option.value === 'list' ? {} : { view: option.value })}
            >
              <Icon name={on ? 'check' : option.icon} />
              {tNode(option.label)}
            </button>
          );
        })}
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
