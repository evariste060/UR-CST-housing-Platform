import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  addDays,
  isCalendarDate,
  kigaliToday,
  type AccountFigures,
  type LandlordRegister,
  type ReportRow,
  type StudentRegister,
  type SystemReport,
  type SystemReportQuery,
} from '@urcst/shared';
import { useDeferredValue, useState, type ReactNode } from 'react';
import { CountTabs, SearchBox } from '../../admin/Tabs';
import { Badge } from '../../components/Badge';
import { Button, buttonClass } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { PickGroup } from '../../components/PickGroup';
import { EmptyState, ErrorState, Skeleton } from '../../components/StateBlocks';
import { ListSkeleton, PageHeader } from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatDate, formatNumber, formatRwf } from '../../lib/format';
import { locale, t, tNode } from '../../i18n';

type Preset = 'month' | 'quarter' | 'year' | 'all' | 'custom';
type View =
  'summary' | 'students' | 'landlords' | 'properties' | 'activity' | 'areas' | 'registers';

/** The first day the platform could have records. "All time" starts here. */
const PLATFORM_START = '2025-01-01';

function presetRange(preset: Exclude<Preset, 'custom'>, today = kigaliToday()) {
  const month = today.slice(0, 7);
  if (preset === 'month') return { from: `${month}-01`, to: today };
  if (preset === 'quarter') return { from: addDays(today, -89), to: today };
  if (preset === 'year') return { from: `${today.slice(0, 4)}-01-01`, to: today };
  return { from: PLATFORM_START, to: today };
}

const VIEWS: { value: View; label: string }[] = [
  { value: 'summary', label: 'Summary' },
  { value: 'students', label: 'Students' },
  { value: 'landlords', label: 'Landlords' },
  { value: 'properties', label: 'Properties' },
  { value: 'activity', label: 'Contacts and viewings' },
  { value: 'areas', label: 'Neighbourhoods' },
  { value: 'registers', label: 'Registers' },
];

const percent = (value: number | null) => (value === null ? '–' : `${value}%`);
const rwfOrDash = (value: number | null) => (value === null ? '–' : formatRwf(value));

// ----- Building blocks -----

function Tile({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: Parameters<typeof Icon>[0]['name'];
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-line bg-card p-4">
      <span className="grid size-10 flex-none place-items-center rounded-md bg-blue-50 text-blue-700">
        <Icon name={icon} />
      </span>
      <span className="flex flex-col gap-1">
        <span className="num text-[1.5rem] leading-none font-semibold">{value}</span>
        <span className="t-support">{tNode(label)}</span>
      </span>
    </div>
  );
}

function Tiles({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 phone:grid-cols-2 desktop:grid-cols-3">{children}</div>;
}

function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="panel flex flex-col gap-3">
      <h2 className="t-card m-0">{tNode(title)}</h2>
      {children}
      {note && <p className="t-support m-0">{tNode(note)}</p>}
    </section>
  );
}

/** Bars with the number written beside each, so nothing relies on colour or length alone. */
function Bars({ rows }: { rows: ReportRow[] }) {
  if (rows.length === 0) return <p className="t-support m-0">{t('No records for this period.')}</p>;
  const most = Math.max(1, ...rows.map(({ count }) => count));
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {rows.map((row) => (
        <li
          key={row.key}
          className="grid grid-cols-[minmax(0,14rem)_1fr_3.5rem] items-center gap-2"
        >
          <span className="break-words">{tNode(row.label)}</span>
          <span className="h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            <span
              className="block h-full rounded-full bg-blue"
              style={{ width: `${(row.count / most) * 100}%` }}
            />
          </span>
          <span className="num text-right font-semibold">{formatNumber(row.count)}</span>
        </li>
      ))}
    </ul>
  );
}

function Table({
  caption,
  headers,
  rows,
}: {
  caption: string;
  headers: string[];
  rows: ReactNode[][];
}) {
  if (rows.length === 0) return <p className="t-support m-0">{t('No records for this period.')}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{tNode(caption)}</caption>
        <thead>
          <tr className="border-b border-line">
            {headers.map((heading, index) => (
              <th
                key={heading}
                scope="col"
                className={`p-2 text-sm font-semibold text-muted ${index ? 'text-right' : ''}`}
              >
                {tNode(heading)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, rowIndex) => (
            <tr key={rowIndex} className="border-b border-line last:border-b-0">
              {cells.map((cell, index) =>
                index === 0 ? (
                  <th key={index} scope="row" className="p-2 font-semibold">
                    {cell}
                  </th>
                ) : (
                  <td key={index} className="num p-2 text-right">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function monthName(month: string) {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString(locale(), {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function Monthly({ months, label }: { months: { month: string; count: number }[]; label: string }) {
  return (
    <Table
      caption={label}
      headers={['Month', label]}
      rows={months.map(({ month, count }) => [monthName(month), formatNumber(count)])}
    />
  );
}

function AccountTable({ figures, noun }: { figures: AccountFigures; noun: string }) {
  return (
    <Table
      caption={noun}
      headers={['Measure', noun]}
      rows={[
        [t('Registered during the period'), formatNumber(figures.registeredInPeriod)],
        [t('Total accounts by the end of the period'), formatNumber(figures.totalAtEnd)],
        [t('Active at the end of the period'), formatNumber(figures.activeAtEnd)],
        [t('Suspended at the end of the period'), formatNumber(figures.suspendedAtEnd)],
        [t('Active today'), formatNumber(figures.activeNow)],
        [t('Suspended today'), formatNumber(figures.suspendedNow)],
      ]}
    />
  );
}

function StatusBadge({ status }: { status: 'ACTIVE' | 'SUSPENDED' }) {
  return status === 'ACTIVE' ? (
    <Badge tone="available" icon="check">
      {t('Active')}
    </Badge>
  ) : (
    <Badge tone="suspended" icon="lock">
      {t('Suspended')}
    </Badge>
  );
}

// ----- Report views -----

function Summary({ report }: { report: SystemReport }) {
  const { students, landlords, properties: p, activity: a } = report;
  return (
    <div className="flex flex-col gap-5">
      <Tiles>
        <Tile
          icon="users"
          label="Students on the platform"
          value={formatNumber(students.accounts.totalAtEnd)}
        />
        <Tile
          icon="plus"
          label="New students in the period"
          value={formatNumber(students.accounts.registeredInPeriod)}
        />
        <Tile
          icon="user"
          label="Landlords on the platform"
          value={formatNumber(landlords.accounts.totalAtEnd)}
        />
        <Tile icon="building" label="Approved listings now" value={formatNumber(p.published)} />
        <Tile icon="door" label="Available rooms now" value={formatNumber(p.available)} />
        <Tile icon="coins" label="Average rent (approved)" value={rwfOrDash(p.rent.average)} />
        <Tile icon="message" label="Messages to landlords" value={formatNumber(a.inquiries)} />
        <Tile icon="clock" label="Viewings booked" value={formatNumber(a.viewings)} />
        <Tile icon="check" label="Viewings that took place" value={percent(a.completionRate)} />
      </Tiles>
      <div className="grid gap-4 desktop:grid-cols-2">
        <Panel title="Findings">
          <ul className="m-0 flex flex-col gap-2 pl-5">
            {report.findings.map((item) => (
              <li key={item}>{tNode(item)}</li>
            ))}
          </ul>
        </Panel>
        <Panel title="Recommendations">
          <ul className="m-0 flex flex-col gap-2 pl-5">
            {report.recommendations.map((item) => (
              <li key={item}>{tNode(item)}</li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function Students({ report }: { report: SystemReport }) {
  const { students } = report;
  return (
    <div className="grid gap-4 desktop:grid-cols-2">
      <Panel
        title="Student accounts"
        note="The platform does not record where students live or what they study, so those are not reported."
      >
        <AccountTable figures={students.accounts} noun="Students" />
      </Panel>
      <Panel title="New students each month">
        <Monthly months={students.monthly} label="New students" />
      </Panel>
      <Panel title="How students signed up">
        <Bars rows={students.signUpMethod} />
      </Panel>
      <Panel
        title="Profile details given"
        note="Counted among all students by the end of the period."
      >
        <Bars rows={students.profile} />
      </Panel>
      <Panel
        title="What students did during the period"
        note="Each student is counted once per activity."
      >
        <Bars rows={students.activity} />
      </Panel>
      <Panel title="Preferred areas (from roommate profiles)">
        <Bars rows={students.preferredAreas} />
      </Panel>
    </div>
  );
}

function Landlords({ report }: { report: SystemReport }) {
  const { landlords } = report;
  const labels = [
    ...new Set(
      [...landlords.verificationAtEnd, ...landlords.verificationNow].map(({ label }) => label),
    ),
  ];
  const countOf = (rows: ReportRow[], label: string) =>
    formatNumber(rows.find((row) => row.label === label)?.count ?? 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 desktop:grid-cols-2">
        <Panel
          title="Landlord accounts"
          note={t('{count} of these landlords have at least one listing.', {
            count: formatNumber(landlords.withListings),
          })}
        >
          <AccountTable figures={landlords.accounts} noun="Landlords" />
        </Panel>
        <Panel title="Identity checks">
          <Table
            caption="Identity checks"
            headers={['Status', 'End of period', 'Today']}
            rows={labels.map((label) => [
              tNode(label),
              countOf(landlords.verificationAtEnd, label),
              countOf(landlords.verificationNow, label),
            ])}
          />
        </Panel>
        <Panel title="New landlords each month">
          <Monthly months={landlords.monthly} label="New landlords" />
        </Panel>
      </div>
      <Panel
        title="Landlords and their listings"
        note="Messages and viewings count those received during the period. Not approved = changes requested, rejected or removed."
      >
        <Table
          caption="Landlords and their listings"
          headers={[
            'Landlord',
            'Account',
            'Identity check',
            'Listings',
            'Approved',
            'Waiting',
            'Not approved',
            'Available',
            'Occupied',
            'Messages',
            'Viewings',
          ]}
          rows={landlords.landlords.map((row) => [
            <span key="name" className="flex flex-col">
              {row.name}
              <span className="t-support font-normal">
                {t('Joined')} {tNode(formatDate(row.registeredAt))}
                {row.sectors.length > 0 && ` · ${row.sectors.join(', ')}`}
              </span>
            </span>,
            <StatusBadge key="status" status={row.status} />,
            tNode(row.verification),
            formatNumber(row.listings),
            formatNumber(row.approved),
            formatNumber(row.pending),
            formatNumber(row.notApproved),
            formatNumber(row.available),
            formatNumber(row.occupied),
            formatNumber(row.inquiries),
            formatNumber(row.viewings),
          ])}
        />
      </Panel>
    </div>
  );
}

function Properties({ report }: { report: SystemReport }) {
  const { properties: p } = report;
  return (
    <div className="flex flex-col gap-4">
      <Tiles>
        <Tile
          icon="plus"
          label="New listings in the period"
          value={formatNumber(p.submittedInPeriod)}
        />
        <Tile
          icon="shieldcheck"
          label="Approved in the period"
          value={formatNumber(p.approvedInPeriod)}
        />
        <Tile
          icon="layers"
          label="Listings by the end of the period"
          value={formatNumber(p.totalAtEnd)}
        />
        <Tile icon="building" label="Approved and visible now" value={formatNumber(p.published)} />
        <Tile icon="door" label="Available now" value={formatNumber(p.available)} />
        <Tile icon="lock" label="Occupied now" value={formatNumber(p.occupied)} />
      </Tiles>
      {p.hidden > 0 && (
        <p className="notice m-0" role="note">
          {t('{count} approved listings are hidden while a report is investigated.', {
            count: formatNumber(p.hidden),
          })}
        </p>
      )}
      <div className="grid gap-4 desktop:grid-cols-2">
        <Panel title="Listings by review status (today)" note="Drafts are left out.">
          <Bars rows={p.byStatus} />
        </Panel>
        <Panel title="Approved listings by room type">
          <Bars rows={p.byType} />
        </Panel>
        <Panel title="Furnished or not (approved listings)">
          <Bars rows={p.furnished} />
        </Panel>
        <Panel title="Monthly rent (approved listings)">
          <Table
            caption="Monthly rent"
            headers={['Measure', 'Rent']}
            rows={[
              [t('Lowest'), rwfOrDash(p.rent.minimum)],
              [t('Average'), rwfOrDash(p.rent.average)],
              [t('Middle (median)'), rwfOrDash(p.rent.median)],
              [t('Highest'), rwfOrDash(p.rent.maximum)],
            ]}
          />
          <Bars rows={p.rentBands} />
        </Panel>
      </div>
    </div>
  );
}

function Activity({ report }: { report: SystemReport }) {
  const { activity: a } = report;
  return (
    <div className="flex flex-col gap-4">
      <p className="t-support m-0">
        {t(
          'Students contact landlords and book viewings on the platform. It does not take bookings or payments, so a completed viewing is the furthest step it records.',
        )}
      </p>
      <Tiles>
        <Tile icon="message" label="Messages to landlords" value={formatNumber(a.inquiries)} />
        <Tile icon="send" label="Messages answered" value={formatNumber(a.inquiriesAnswered)} />
        <Tile
          icon="users"
          label="Students who sent a message"
          value={formatNumber(a.studentsWhoContacted)}
        />
        <Tile icon="clock" label="Viewings booked" value={formatNumber(a.viewings)} />
        <Tile icon="check" label="Accepted by the landlord" value={percent(a.acceptanceRate)} />
        <Tile icon="home" label="Viewings that took place" value={percent(a.completionRate)} />
        <Tile icon="heart" label="Properties saved" value={formatNumber(a.saves)} />
        <Tile icon="search" label="Searches saved" value={formatNumber(a.searches)} />
      </Tiles>
      <Panel title="Viewings by outcome">
        <Bars rows={a.viewingsByStatus} />
      </Panel>
    </div>
  );
}

function Areas({ report }: { report: SystemReport }) {
  return (
    <Panel
      title="Supply and demand by neighbourhood"
      note="Demand counts messages and viewing requests students sent about listings in each neighbourhood during the period."
    >
      <Table
        caption="Supply and demand by neighbourhood"
        headers={['Neighbourhood', 'Approved', 'Available', 'Occupied', 'Average rent', 'Demand']}
        rows={report.properties.bySector.map((row) => [
          row.name,
          formatNumber(row.approved),
          formatNumber(row.available),
          formatNumber(row.occupied),
          rwfOrDash(row.averageRentRwf),
          formatNumber(row.demand),
        ])}
      />
    </Panel>
  );
}

// ----- Registers -----

const REGISTER_PAGE_SIZE = 20;

function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 [&_dt]:font-semibold [&_dt]:text-muted">
      {items.map(([label, value]) => (
        <div key={label} className="contents">
          <dt>{tNode(label)}</dt>
          <dd className="m-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function History({ items }: { items: { at: string; text: string }[] }) {
  if (items.length === 0) return <p className="t-support m-0">{t('No recorded changes.')}</p>;
  return (
    <ul className="m-0 flex flex-col gap-1 pl-5">
      {items.map((item, index) => (
        <li key={index}>
          <span className="num text-muted">{tNode(formatDate(item.at))}</span> – {tNode(item.text)}
        </li>
      ))}
    </ul>
  );
}

function RecordDialog({
  who,
  id,
  onClose,
}: {
  who: 'students' | 'landlords';
  id: string;
  onClose: () => void;
}) {
  const student = useQuery({
    queryKey: ['admin', 'record', 'student', id],
    queryFn: () => api.studentRecord(id),
    enabled: who === 'students',
  });
  const landlord = useQuery({
    queryKey: ['admin', 'record', 'landlord', id],
    queryFn: () => api.landlordRecord(id),
    enabled: who === 'landlords',
  });
  const query = who === 'students' ? student : landlord;
  const name = query.data?.name;

  function body() {
    if (query.isError) return <p>{t('Unable to load this account. Please try again.')}</p>;
    if (student.data) {
      const s = student.data;
      return (
        <div className="flex flex-col gap-4">
          <Facts
            items={[
              ['Email', s.email],
              ['Phone', s.phone ?? t('Not given')],
              ['Registered', tNode(formatDate(s.registeredAt))],
              ['Status', <StatusBadge key="s" status={s.status} />],
              ['Signed up with', s.google ? t('Google') : t('Email and password')],
              ['Roommate profile', s.roommateProfile ? t('Yes') : t('No')],
              ['Properties saved', formatNumber(s.saved)],
            ]}
          />
          <h3 className="t-card m-0">{t('Messages to landlords')}</h3>
          <Table
            caption="Messages to landlords"
            headers={['Property', 'Sent', 'Status']}
            rows={s.inquiryList.map((row) => [
              row.property,
              tNode(formatDate(row.at)),
              tNode(row.status),
            ])}
          />
          <h3 className="t-card m-0">{t('Viewings')}</h3>
          <Table
            caption="Viewings"
            headers={['Property', 'Date', 'Status']}
            rows={s.viewingList.map((row) => [
              row.property,
              tNode(formatDate(row.startsAt)),
              tNode(row.status),
            ])}
          />
          <h3 className="t-card m-0">{t('History')}</h3>
          <History items={s.history} />
        </div>
      );
    }
    if (landlord.data) {
      const l = landlord.data;
      return (
        <div className="flex flex-col gap-4">
          <Facts
            items={[
              ['Email', l.email],
              ['Phone', l.phone ?? t('Not given')],
              ['Registered', tNode(formatDate(l.registeredAt))],
              ['Status', <StatusBadge key="s" status={l.status} />],
              ['Identity check', tNode(l.verification)],
              ['Messages received', formatNumber(l.inquiries)],
              ['Viewing requests received', formatNumber(l.viewings)],
            ]}
          />
          <h3 className="t-card m-0">{t('Listings')}</h3>
          <Table
            caption="Listings"
            headers={['Listing', 'Neighbourhood', 'Review status', 'Availability', 'Rent']}
            rows={l.listingList.map((row) => [
              row.title,
              row.sector ?? '–',
              tNode(row.reviewStatus),
              tNode(row.availability),
              formatRwf(row.rentRwf),
            ])}
          />
          <h3 className="t-card m-0">{t('History')}</h3>
          <History items={l.history} />
        </div>
      );
    }
    return <p role="status">{t('Loading…')}</p>;
  }

  return (
    <Modal
      wide
      title={name ?? t('Account details')}
      icon="user"
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t('Close')}
        </Button>
      }
    >
      {body()}
    </Modal>
  );
}

function Registers() {
  const [who, setWho] = useState<'students' | 'landlords'>('students');
  const [status, setStatus] = useState<'all' | 'ACTIVE' | 'SUSPENDED'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const q = useDeferredValue(search.trim());
  const query = { q, status, page, pageSize: REGISTER_PAGE_SIZE };
  const { data, isError, refetch } = useQuery<StudentRegister | LandlordRegister>({
    queryKey: ['admin', 'register', who, query],
    queryFn: () => (who === 'students' ? api.studentRegister(query) : api.landlordRegister(query)),
    placeholderData: keepPreviousData,
  });

  function content() {
    if (isError) {
      return (
        <ErrorState
          title={t('The register could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <Skeleton height={240} />;
    if (data.items.length === 0) {
      return (
        <EmptyState
          icon="users"
          title={t('No accounts match')}
          text={t('Try a different name or clear the search.')}
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <div className="overflow-x-auto rounded-lg border border-line bg-card">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">
              {who === 'students' ? t('Student register') : t('Landlord register')}
            </caption>
            <thead className="bg-surface">
              <tr className="[&_th]:px-4 [&_th]:py-3 [&_th]:text-sm [&_th]:text-muted">
                <th scope="col">{t('Name')}</th>
                <th scope="col">{t('Registered')}</th>
                <th scope="col">{t('Status')}</th>
                {who === 'students' ? (
                  <>
                    <th scope="col">{t('Messages')}</th>
                    <th scope="col">{t('Viewings')}</th>
                  </>
                ) : (
                  <>
                    <th scope="col">{t('Identity check')}</th>
                    <th scope="col">{t('Listings')}</th>
                  </>
                )}
                <th scope="col">
                  <span className="sr-only">{t('Actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => (
                <tr key={row.id} className="border-t border-line [&_td]:px-4 [&_td]:py-3">
                  <td>
                    <b className="block">{row.name}</b>
                    <span className="text-sm break-all text-muted">{row.email}</span>
                  </td>
                  <td className="num">{tNode(formatDate(row.registeredAt))}</td>
                  <td>
                    <StatusBadge status={row.status} />
                  </td>
                  {'inquiries' in row ? (
                    <>
                      <td className="num">{formatNumber(row.inquiries)}</td>
                      <td className="num">{formatNumber(row.viewings)}</td>
                    </>
                  ) : (
                    <>
                      <td>{tNode(row.verification)}</td>
                      <td className="num">
                        {formatNumber(row.listings)} ({formatNumber(row.approved)} {t('approved')})
                      </td>
                    </>
                  )}
                  <td>
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={t('Open the record of {name}', { name: row.name })}
                      onClick={() => setOpen(row.id)}
                    >
                      {t('Open record')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.total > REGISTER_PAGE_SIZE && (
          <Pagination
            page={page}
            pageSize={REGISTER_PAGE_SIZE}
            total={data.total}
            noun={t('accounts')}
            label={t('Register pages')}
            onChange={setPage}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="panel flex flex-col gap-4">
        <PickGroup
          label="Register"
          value={who}
          options={[
            { value: 'students', label: 'Students', icon: 'users' },
            { value: 'landlords', label: 'Landlords', icon: 'building' },
          ]}
          onChange={(next) => {
            setWho(next);
            setPage(1);
          }}
        />
        <PickGroup
          label="Account status"
          value={status}
          options={[
            { value: 'all', label: 'All' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'SUSPENDED', label: 'Suspended' },
          ]}
          onChange={(next) => {
            setStatus(next);
            setPage(1);
          }}
        />
        <SearchBox
          id="register-search"
          label="Search by name or email"
          placeholder={t('Search by name or email')}
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
        />
      </div>
      {content()}
      {open && <RecordDialog who={who} id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

// ----- Page -----

export function AdminPlatformReportPage() {
  const [preset, setPreset] = useState<Preset>('year');
  const [custom, setCustom] = useState(() => presetRange('year'));
  const [sector, setSector] = useState('all');
  const [view, setView] = useState<View>('summary');

  const range = preset === 'custom' ? custom : presetRange(preset);
  const rangeError =
    !isCalendarDate(range.from) || !isCalendarDate(range.to)
      ? t('Choose a start date and an end date.')
      : range.from > range.to
        ? t('The start date must be on or before the end date.')
        : null;
  const query: SystemReportQuery = { ...range, sector };
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['admin', 'system-report', query],
    queryFn: () => api.systemReport(query),
    enabled: !rangeError,
    placeholderData: keepPreviousData,
  });

  const sectorOptions = [
    { value: 'all', label: 'All neighbourhoods' },
    ...(data?.sectors ?? []).map(({ code, name }) => ({ value: code, label: name })),
  ];

  function report() {
    if (rangeError) return null;
    if (isError) {
      return (
        <ErrorState
          title={t('The report could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading')} />;
    const views: Record<Exclude<View, 'registers'>, ReactNode> = {
      summary: <Summary report={data} />,
      students: <Students report={data} />,
      landlords: <Landlords report={data} />,
      properties: <Properties report={data} />,
      activity: <Activity report={data} />,
      areas: <Areas report={data} />,
    };
    return view === 'registers' ? null : <div aria-busy={isFetching}>{views[view]}</div>;
  }

  const downloads = !rangeError && (
    <>
      <a className={buttonClass()} href={api.systemReportExport(query, 'pdf')} download>
        <Icon name="doc" />
        {t('Download PDF')}
      </a>
      <a
        className={buttonClass({ variant: 'secondary' })}
        href={api.systemReportExport(query, 'xlsx')}
        download
      >
        <Icon name="grid" />
        {t('Download Excel')}
      </a>
    </>
  );

  return (
    <main className="page" id="main">
      <PageHeader
        title="Platform report"
        intro="How students, landlords and listings are using the platform, from its own records. Download it as a PDF or Excel file to share."
        actions={downloads}
      />
      <div className="flex flex-col gap-5">
        <section className="panel flex flex-col gap-4" aria-label={t('Report filters')}>
          <PickGroup<Preset>
            label="Reporting period"
            value={preset}
            options={[
              { value: 'month', label: 'This month' },
              { value: 'quarter', label: 'Last 90 days' },
              { value: 'year', label: 'This year' },
              { value: 'all', label: 'All time' },
              { value: 'custom', label: 'Choose dates' },
            ]}
            onChange={(next) => {
              if (next === 'custom') setCustom(range);
              setPreset(next);
            }}
          />
          {preset === 'custom' && (
            <div className="flex flex-wrap gap-4">
              <label className="flex flex-col gap-1 font-semibold" htmlFor="report-from">
                {t('Start date')}
                <input
                  id="report-from"
                  className="input"
                  type="date"
                  value={custom.from}
                  max={custom.to}
                  onChange={(event) => setCustom({ ...custom, from: event.target.value })}
                />
              </label>
              <label className="flex flex-col gap-1 font-semibold" htmlFor="report-to">
                {t('End date')}
                <input
                  id="report-to"
                  className="input"
                  type="date"
                  value={custom.to}
                  min={custom.from}
                  onChange={(event) => setCustom({ ...custom, to: event.target.value })}
                />
              </label>
            </div>
          )}
          {rangeError ? (
            <p className="notice err m-0" role="alert">
              {rangeError}
            </p>
          ) : (
            <p className="t-support m-0" aria-live="polite">
              {t('Showing {from} to {to}.', {
                from: formatDate(`${range.from}T12:00:00Z`),
                to: formatDate(`${range.to}T12:00:00Z`),
              })}
            </p>
          )}
          <PickGroup
            label="Neighbourhood"
            value={sector}
            options={sectorOptions}
            onChange={setSector}
          />
          <p className="t-support m-0">
            {t(
              'The neighbourhood applies to listings, landlords with listings there, and student activity about those listings. Students have no home address on record.',
            )}
          </p>
        </section>
        <CountTabs label="Report sections" value={view} options={VIEWS} onChange={setView} />
        {view === 'registers' ? <Registers /> : report()}
      </div>
    </main>
  );
}
