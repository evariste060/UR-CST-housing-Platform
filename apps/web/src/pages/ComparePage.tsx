import { useQuery } from '@tanstack/react-query';
import type { PropertySummary } from '@urcst/shared';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AvailabilityBadge, badgeClass } from '../components/Badge';
import { Button, buttonClass } from '../components/Button';
import { Icon } from '../components/Icon';
import { ListingCard } from '../components/ListingCard';
import { ToggleChip } from '../components/PickGroup';
import { EmptyState, ErrorState, SkeletonCards } from '../components/StateBlocks';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';
import { formatNumber, formatRwf, layoutLabel, typeLabel, formatKm } from '../lib/format';
import { MAX_COMPARE, useCompare } from '../student/CompareProvider';
import { useSaved } from '../student/SavedProvider';
import { usePropertiesByIds } from '../student/queries';
import { t, tNode } from '../i18n';

interface Row {
  label: string;
  cell: (property: PropertySummary) => ReactNode;
  /** Two values that match here mean the row is not marked "Differs". */
  key: (property: PropertySummary) => string | number | boolean;
}

function YesNo({
  value,
  yes = 'Included',
  no = 'Not included',
}: {
  value: boolean;
  yes?: string;
  no?: string;
}) {
  return value ? (
    <span className="yes-txt">
      <Icon name="check" />
      {tNode(yes)}
    </span>
  ) : (
    <span className="no-txt">
      <Icon name="x" />
      {tNode(no)}
    </span>
  );
}

function Best({ children }: { children: ReactNode }) {
  return <span className={`${badgeClass('available')} best`}>{children}</span>;
}

function rows(properties: PropertySummary[]): Row[] {
  const lowest = Math.min(...properties.map(({ rentRwf }) => rentRwf));
  const closest = Math.min(...properties.map(({ distanceKm }) => distanceKm));

  return [
    {
      label: 'Monthly rent',
      key: ({ rentRwf }) => rentRwf,
      cell: ({ rentRwf }) => (
        <>
          <b className="num">{formatRwf(rentRwf)}</b>{' '}
          {rentRwf === lowest && <Best>{t('Lowest')}</Best>}
        </>
      ),
    },
    {
      label: 'Distance',
      key: ({ distanceKm }) => distanceKm,
      cell: ({ distanceKm }) => (
        <>
          <b className="num">{formatKm(distanceKm)}</b>{' '}
          {distanceKm === closest && <Best>{t('Closest')}</Best>}
        </>
      ),
    },
    { label: 'Location', key: ({ area }) => area, cell: ({ area }) => area },
    {
      label: 'Accommodation type',
      key: ({ type, selfContained }) => `${type}-${selfContained}`,
      cell: (property) => (
        <>
          {tNode(typeLabel(property))}
          <br />
          <span className="t-support">{tNode(layoutLabel(property))}</span>
        </>
      ),
    },
    { label: 'Water', key: ({ water }) => water, cell: ({ water }) => <YesNo value={water} /> },
    {
      label: 'Electricity',
      key: ({ electricity }) => electricity,
      cell: ({ electricity }) => <YesNo value={electricity} />,
    },
    {
      label: 'Bathroom',
      key: ({ bathroom }) => bathroom,
      cell: ({ bathroom }) =>
        bathroom === 'PRIVATE' ? (
          <span className="yes-txt">
            <Icon name="check" />
            {t('Private')}
          </span>
        ) : (
          <span className="no-txt">
            <Icon name="users" />
            {t('Shared')}
          </span>
        ),
    },
    {
      label: 'Security',
      key: ({ security }) => security,
      cell: ({ security }) => (
        <YesNo value={security} yes={t('Guard / locked gate')} no={t('No guard')} />
      ),
    },
    {
      label: 'Availability',
      key: ({ availability }) => availability,
      cell: ({ availability }) => <AvailabilityBadge availability={availability} />,
    },
  ];
}

function AddProperty() {
  const compare = useCompare();
  const toast = useToast();
  const [choice, setChoice] = useState('');
  const { data } = useQuery({
    queryKey: ['compare-options'],
    queryFn: async () => (await api.properties(new URLSearchParams({ pageSize: '50' }))).items,
  });
  const others = (data ?? []).filter(({ id }) => !compare.isComparing(id));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!choice) {
      toast('Choose a property to add.', { type: 'error' });
      return;
    }
    compare.add(choice);
    setChoice('');
  }

  return (
    <form className="row cmp-add" onSubmit={submit}>
      <label htmlFor="cmp-add" className="sr-only">
        {t('Add a property to compare')}
      </label>
      <select
        className="select"
        id="cmp-add"
        value={choice}
        onChange={(event) => setChoice(event.target.value)}
      >
        <option value="">{t('Add a property…')}</option>
        {others.map(({ id, title, rentRwf }) => (
          <option key={id} value={id}>
            {tNode(title)} · {formatNumber(rentRwf)} {t('RWF')}
          </option>
        ))}
      </select>
      <Button variant="secondary" icon="plus" type="submit">
        {t('Add')}
      </Button>
    </form>
  );
}

const facilityCount = (p: PropertySummary) =>
  [p.water, p.electricity, p.bathroom === 'PRIVATE', p.security].filter(Boolean).length;

/** The single best property for each thing students weigh most, so the choice is quick. */
function AtAGlance({ properties }: { properties: PropertySummary[] }) {
  const cheapest = [...properties].sort((a, b) => a.rentRwf - b.rentRwf)[0]!;
  const closest = [...properties].sort((a, b) => a.distanceKm - b.distanceKm)[0]!;
  const fullest = [...properties].sort((a, b) => facilityCount(b) - facilityCount(a))[0]!;
  const tiles = [
    {
      icon: 'coins' as const,
      label: 'Lowest rent',
      property: cheapest,
      value: <span className="num">{formatRwf(cheapest.rentRwf)}</span>,
    },
    {
      icon: 'pin' as const,
      label: 'Closest to UR-CST',
      property: closest,
      value: <span className="num">{formatKm(closest.distanceKm)}</span>,
    },
    {
      icon: 'check' as const,
      label: 'Most included',
      property: fullest,
      value: t('{count} of 4 facilities', { count: facilityCount(fullest) }),
    },
  ];

  return (
    <section aria-labelledby="glance-h" className="mb-5">
      <h2 id="glance-h" className="sr-only">
        {t('At a glance')}
      </h2>
      <ul className="m-0 grid list-none gap-3 p-0 tablet:grid-cols-3">
        {tiles.map(({ icon, label, property, value }) => (
          <li
            key={label}
            className="flex items-start gap-3 rounded-lg border border-line bg-card p-4"
          >
            <span className="grid size-10 flex-none place-items-center rounded-md bg-blue-50 text-blue-700">
              <Icon name={icon} />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-sm text-muted">{tNode(label)}</span>
              <Link className="truncate font-semibold text-ink" to={`/properties/${property.id}`}>
                {tNode(property.title)}
              </Link>
              <span className="text-sm font-semibold text-blue-700">{value}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A property's column heading: what it is, and everything a student can do with it. */
function PropertyHead({ property }: { property: PropertySummary }) {
  const compare = useCompare();
  const saved = useSaved();
  const { id, title, coverUrl, rentRwf, availability } = property;
  const isSaved = saved.isSaved(id);

  return (
    <th scope="col" className="head-cell align-top">
      <div className="flex flex-col gap-2.5">
        <div className="relative">
          {coverUrl ? (
            <img src={coverUrl} alt="" />
          ) : (
            <span className="grid h-[120px] place-items-center rounded-[10px] bg-surface text-muted">
              <Icon name="image" />
            </span>
          )}
          <button
            type="button"
            className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-full border border-line bg-card text-ink shadow-soft hover:bg-red-50 hover:text-red-text"
            aria-label={t('Remove {title} from compare', { title })}
            onClick={() => compare.toggle(id)}
          >
            <Icon name="x" />
          </button>
        </div>
        <Link className="cmp-title mt-0! font-semibold" to={`/properties/${id}`}>
          {tNode(title)}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <b className="num text-blue-700">{formatRwf(rentRwf)}</b>
          <AvailabilityBadge availability={availability} />
        </div>
        <Link
          className={buttonClass({ block: true })}
          to={`/properties/${id}/contact`}
          aria-label={t('Contact the landlord of {title}', { title })}
        >
          <Icon name="message" />
          {t('Contact landlord')}
        </Link>
        <div className="grid grid-cols-2 gap-2">
          <Link
            className={buttonClass({ variant: 'secondary', size: 'sm' })}
            to={`/properties/${id}`}
            aria-label={t('Details of {title}', { title })}
          >
            <Icon name="eye" />
            {t('Details')}
          </Link>
          <Button
            variant={isSaved ? 'outline' : 'secondary'}
            size="sm"
            icon={isSaved ? 'check' : 'heart'}
            aria-pressed={isSaved}
            aria-label={isSaved ? t('Saved: {title}', { title }) : t('Save {title}', { title })}
            onClick={() => saved.toggle(id)}
          >
            {isSaved ? t('Saved') : t('Save')}
          </Button>
        </div>
      </div>
    </th>
  );
}

function CompareTable({ properties }: { properties: PropertySummary[] }) {
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const all = rows(properties).map((row) => ({
    ...row,
    differs: new Set(properties.map(row.key)).size > 1,
  }));
  const shown = onlyDifferences ? all.filter(({ differs }) => differs) : all;

  return (
    <>
      <AtAGlance properties={properties} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <ToggleChip
            label="Show only differences"
            icon="filter"
            pressed={onlyDifferences}
            onToggle={() => setOnlyDifferences(!onlyDifferences)}
          />
          <span className="t-support">
            {t('Rows marked "Differs" are where these properties are not the same.')}
          </span>
        </div>
        {properties.length < MAX_COMPARE ? (
          <AddProperty />
        ) : (
          <span className="t-support">
            <Icon name="info" /> {t('Maximum of four reached.')}
          </span>
        )}
      </div>
      <div className="table-wrap">
        <table className="cmp">
          <caption className="sr-only">
            {t('Side-by-side comparison of')} {tNode(properties.length)} {t('properties')}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="align-bottom">
                {t('Property')}
              </th>
              {properties.map((property) => (
                <PropertyHead key={property.id} property={property} />
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ label, cell, differs }) => (
              <tr key={label} className={differs ? 'diff' : undefined}>
                <th scope="row">{tNode(label)}</th>
                {properties.map((property) => (
                  <td key={property.id}>{tNode(cell(property))}</td>
                ))}
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={properties.length + 1}>
                  {t(
                    'These properties are the same in every row. Turn off "Show only differences" to see them all.',
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function ComparePage() {
  const compare = useCompare();
  const { items, isPending, isError, refetch } = usePropertiesByIds(compare.ids);

  function content() {
    if (isError) {
      return (
        <ErrorState
          icon="wifi"
          title={t('Unable to load these properties. Please try again.')}
          text={t('Check your internet connection, then try again.')}
          actions={
            <Button icon="refresh" onClick={() => void refetch()}>
              {t('Try again')}
            </Button>
          }
        />
      );
    }
    if (isPending) return <SkeletonCards count={2} />;
    if (items.length >= 2) return <CompareTable properties={items} />;

    return (
      <>
        <EmptyState
          icon="compare"
          title={items.length ? t('Add one more property to compare') : t('Nothing to compare yet')}
          text={t('Select Compare on two to four properties. You can also add one here.')}
          actions={
            <Link className={buttonClass()} to="/search">
              <Icon name="search" />
              {t('Return to search')}
            </Link>
          }
        />
        <div className="cmp-empty-add">
          <AddProperty />
        </div>
        {items.length > 0 && (
          <div className="grid-cards cmp-empty-cards">
            {items.map((property) => (
              <ListingCard key={property.id} property={property} />
            ))}
          </div>
        )}
      </>
    );
  }

  return (
    <main className="page" id="main">
      <div className="page-head">
        <div>
          <h1 className="t-page">{t('Compare properties')}</h1>
          <p className="muted">{t('Compare up to four properties side by side.')}</p>
        </div>
        {compare.ids.length > 0 && (
          <Button variant="secondary" onClick={compare.clear}>
            {t('Clear comparison')}
          </Button>
        )}
      </div>
      {content()}
    </main>
  );
}
