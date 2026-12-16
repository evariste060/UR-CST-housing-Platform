import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  academicYearLabel,
  addDays,
  isCalendarDate,
  kigaliToday,
  LIVING_ARRANGEMENT_LABELS,
  LIVING_ARRANGEMENTS,
  recentAcademicYears,
  RENT_BAND_LABELS,
  RENT_BANDS,
  REPORT_SECTIONS,
  ROOM_TYPE_LABELS,
  SCHOOL_LABELS,
  SCHOOLS,
  STUDY_YEAR_LABELS,
  STUDY_YEARS,
  VERIFICATION_STATUS_LABELS,
  VERIFICATION_STATUSES,
  type ReportList,
  type ReportSection,
  type SystemReport,
  type SystemReportParams,
} from '@urcst/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SearchBox } from '../../admin/Tabs';
import { Badge } from '../../components/Badge';
import { Button, buttonClass } from '../../components/Button';
import { Icon, type IconName } from '../../components/Icon';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { useToast } from '../../components/Toast';
import { PickGroup } from '../../components/PickGroup';
import { EmptyState, ErrorState } from '../../components/StateBlocks';
import { ListSkeleton, PageHeader } from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatDate, formatNumber, formatRwf } from '../../lib/format';
import { t, tNode } from '../../i18n';

/**
 * The platform report. Choose what it is about, search or filter, and the matching records are
 * listed straight below as a table. The PDF download holds exactly what is shown.
 */

// ----- What the report is about -----

type ReportType = 'students' | 'landlords' | 'listings' | 'activity' | 'full';

interface TypeSetup {
  label: string;
  icon: IconName;
  sections: ReportSection[];
  /** The search box's label, or none when this report has nothing to search. */
  search: string;
  filters: Filter[];
}

const TYPES: Record<ReportType, TypeSetup> = {
  students: {
    label: 'Students',
    icon: 'users',
    sections: ['students', 'homes'],
    search: 'Search by name, email, programme or place',
    filters: [
      'home',
      'arrangement',
      'studyYear',
      'school',
      'academicYear',
      'studentStatus',
      'signUp',
    ],
  },
  landlords: {
    label: 'Landlords',
    icon: 'building',
    sections: ['landlords'],
    search: 'Search by name, email, listing title or place',
    filters: ['sector', 'verification', 'landlordStatus'],
  },
  listings: {
    label: 'Listings',
    icon: 'grid',
    sections: ['properties', 'areas'],
    search: 'Search by listing title, landlord or place',
    filters: ['sector', 'roomType', 'availability', 'rentBand', 'furnished'],
  },
  activity: {
    label: 'Contacts and viewings',
    icon: 'message',
    sections: ['activity'],
    search: 'Search by student name, email or programme',
    filters: ['sector', 'home', 'studyYear', 'school'],
  },
  full: {
    label: 'Whole platform',
    icon: 'layers',
    sections: [...REPORT_SECTIONS],
    search: 'Search by name, email, programme or place',
    filters: ['sector'],
  },
};
const TYPE_ORDER = Object.keys(TYPES) as ReportType[];

// ----- Filters -----

type Preset = 'month' | 'quarter' | 'year' | 'all' | 'custom';

/** The first day the platform could have records. "All time" starts here. */
const PLATFORM_START = '2025-01-01';

function presetRange(preset: Exclude<Preset, 'custom'>, today = kigaliToday()) {
  const month = today.slice(0, 7);
  if (preset === 'month') return { from: `${month}-01`, to: today };
  if (preset === 'quarter') return { from: addDays(today, -89), to: today };
  if (preset === 'year') return { from: `${today.slice(0, 4)}-01-01`, to: today };
  return { from: PLATFORM_START, to: today };
}

const PERIODS: { value: Preset; label: string }[] = [
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'Last 90 days' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Choose dates' },
];

type Filter =
  | 'sector'
  | 'home'
  | 'studyYear'
  | 'school'
  | 'arrangement'
  | 'academicYear'
  | 'studentStatus'
  | 'signUp'
  | 'roomType'
  | 'availability'
  | 'rentBand'
  | 'furnished'
  | 'verification'
  | 'landlordStatus';
type Filters = Record<Filter, string>;

const all = (label = 'All') => ({ value: 'all', label });
const ACCOUNT_OPTIONS = [
  all(),
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
];

/** Each filter's name and its choices. "all" means the filter is off. */
function filterOptions(
  sectors: { code: string; name: string }[],
): Record<Filter, { label: string; options: { value: string; label: string }[] }> {
  return {
    sector: {
      label: 'Neighbourhood',
      options: [
        all('All neighbourhoods'),
        ...sectors.map(({ code, name }) => ({ value: code, label: name })),
      ],
    },
    home: {
      label: 'Where they live',
      options: [
        all('Anywhere'),
        ...sectors.map(({ code, name }) => ({ value: code, label: name })),
      ],
    },
    studyYear: {
      label: 'Year of study',
      options: [all(), ...STUDY_YEARS.map((value) => ({ value, label: STUDY_YEAR_LABELS[value] }))],
    },
    school: {
      label: 'School',
      options: [all(), ...SCHOOLS.map((value) => ({ value, label: SCHOOL_LABELS[value] }))],
    },
    arrangement: {
      label: 'How they live',
      options: [
        all(),
        { value: 'RENTED', label: 'Rented (alone or shared)' },
        ...LIVING_ARRANGEMENTS.map((value) => ({
          value,
          label: LIVING_ARRANGEMENT_LABELS[value],
        })),
      ],
    },
    academicYear: {
      label: 'Academic year',
      options: [
        all('All in the period'),
        ...recentAcademicYears().map((value) => ({ value, label: academicYearLabel(value) })),
      ],
    },
    studentStatus: { label: 'Account', options: ACCOUNT_OPTIONS },
    signUp: {
      label: 'Signed up with',
      options: [
        all(),
        { value: 'GOOGLE', label: 'Google' },
        { value: 'EMAIL', label: 'Email and password' },
      ],
    },
    roomType: {
      label: 'Room type',
      options: [
        all(),
        ...Object.entries(ROOM_TYPE_LABELS).map(([value, label]) => ({ value, label })),
      ],
    },
    availability: {
      label: 'Availability',
      options: [
        all(),
        { value: 'AVAILABLE', label: 'Available' },
        { value: 'OCCUPIED', label: 'Occupied' },
      ],
    },
    rentBand: {
      label: 'Monthly rent',
      options: [all(), ...RENT_BANDS.map((value) => ({ value, label: RENT_BAND_LABELS[value] }))],
    },
    furnished: {
      label: 'Furnished',
      options: [
        all(),
        { value: 'YES', label: 'Furnished' },
        { value: 'NO', label: 'Not furnished' },
      ],
    },
    verification: {
      label: 'Identity check',
      options: [
        all(),
        ...VERIFICATION_STATUSES.map((value) => ({
          value,
          label: VERIFICATION_STATUS_LABELS[value],
        })),
      ],
    },
    landlordStatus: { label: 'Account', options: ACCOUNT_OPTIONS },
  };
}

const NO_FILTERS = Object.fromEntries(
  Object.keys(filterOptions([])).map((key) => [key, 'all']),
) as Filters;

const PAGE_SIZE = 20;

const percent = (value: number | null) => (value === null ? '–' : `${value}%`);
const rwfOrDash = (value: number | null) => (value === null ? '–' : formatRwf(value));

// ----- Tables -----

/**
 * A table. The first `textColumns` columns hold words and are left-aligned; the rest are numbers
 * and line up on the right.
 */
function Table({
  caption,
  headers,
  rows,
  textColumns = 1,
  empty = 'No records match these choices.',
}: {
  caption: string;
  headers: string[];
  rows: ReactNode[][];
  textColumns?: number;
  empty?: string;
}) {
  const align = (index: number) => (index < textColumns ? 'text-left' : 'text-right');
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-card">
      <table className="w-full border-collapse">
        <caption className="sr-only">{tNode(caption)}</caption>
        <thead className="bg-surface">
          <tr>
            {headers.map((heading, index) => (
              <th
                key={heading}
                scope="col"
                className={`px-3 py-2 font-semibold text-muted ${align(index)}`}
              >
                {tNode(heading)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr className="border-t border-line">
              <td colSpan={headers.length} className="px-3 py-3 text-muted">
                {tNode(empty)}
              </td>
            </tr>
          ) : (
            rows.map((cells, rowIndex) => (
              <tr key={rowIndex} className="border-t border-line even:bg-surface/60">
                {cells.map((cell, index) =>
                  index === 0 ? (
                    <th key={index} scope="row" className="px-3 py-2 text-left font-semibold">
                      {cell}
                    </th>
                  ) : (
                    <td
                      key={index}
                      className={`px-3 py-2 ${align(index)} ${index >= textColumns ? 'num' : ''}`}
                    >
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Measure and value, for key figures. */
function FiguresTable({ caption, rows }: { caption: string; rows: [string, string][] }) {
  return (
    <Table
      caption={caption}
      headers={['Measure', 'Value']}
      rows={rows.map(([label, value]) => [tNode(label), value])}
    />
  );
}

/** A titled block inside a report section. */
function Block({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="t-card m-0">{tNode(title)}</h3>
      {children}
      {note && <p className="t-support m-0">{tNode(note)}</p>}
    </div>
  );
}

function Pair({ children }: { children: ReactNode }) {
  return <div className="grid gap-5 desktop:grid-cols-2">{children}</div>;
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

// ----- Report sections -----

function Summary({ report }: { report: SystemReport }) {
  const { students, landlords, properties: p, activity: a } = report;
  return (
    <>
      <FiguresTable
        caption="Key figures"
        rows={[
          ['Students on the platform', formatNumber(students.accounts.totalAtEnd)],
          ['New students in the period', formatNumber(students.accounts.registeredInPeriod)],
          ['Landlords on the platform', formatNumber(landlords.accounts.totalAtEnd)],
          ['Approved listings now', formatNumber(p.published)],
          ['Available rooms now', formatNumber(p.available)],
          ['Average rent (approved)', rwfOrDash(p.rent.average)],
          ['Messages to landlords', formatNumber(a.inquiries)],
          ['Viewings booked', formatNumber(a.viewings)],
          ['Viewings that took place', percent(a.completionRate)],
        ]}
      />
      <Pair>
        <Block title="Findings">
          <ul className="m-0 flex flex-col gap-2 pl-5">
            {report.findings.map((item) => (
              <li key={item}>{tNode(item)}</li>
            ))}
          </ul>
        </Block>
        <Block title="Recommendations">
          <ul className="m-0 flex flex-col gap-2 pl-5">
            {report.recommendations.map((item) => (
              <li key={item}>{tNode(item)}</li>
            ))}
          </ul>
        </Block>
      </Pair>
    </>
  );
}

// ----- Registers -----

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
              ['School', s.school ? tNode(SCHOOL_LABELS[s.school]) : t('Not given')],
              ['Programme', s.programme ?? t('Not given')],
              ['Roommate profile', s.roommateProfile ? t('Yes') : t('No')],
              ['Properties saved', formatNumber(s.saved)],
            ]}
          />
          <h3 className="t-card m-0">{t('Where they lived')}</h3>
          <Table
            caption="Where they lived"
            headers={['Academic year', 'Year of study', 'Place', 'How they lived', 'Rent']}
            rows={s.homes.map((home) => [
              academicYearLabel(home.academicYear),
              tNode(STUDY_YEAR_LABELS[home.studyYear]),
              home.place,
              tNode(LIVING_ARRANGEMENT_LABELS[home.arrangement]),
              rwfOrDash(home.rentRwf),
            ])}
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

// ----- Results -----

/** Rows shown a page at a time. The results are remounted when the choices change, so a new
 * search always starts on page 1. */
function usePage<T>(rows: T[]) {
  const [page, setPage] = useState(1);
  return {
    rows: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    pager:
      rows.length > PAGE_SIZE ? (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={rows.length}
          noun={t('rows')}
          label={t('Result pages')}
          onChange={setPage}
        />
      ) : null,
  };
}

function OpenButton({ name, onOpen }: { name: string; onOpen: () => void }) {
  return (
    <Button
      size="sm"
      variant="secondary"
      aria-label={t('Open the record of {name}', { name })}
      onClick={onOpen}
    >
      {t('Open record')}
    </Button>
  );
}

/** A main line in bold and up to two quieter lines under it, so one cell holds one idea. */
function Lines({ main, rest = [] }: { main: ReactNode; rest?: (ReactNode | null | false)[] }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="font-semibold">{main}</span>
      {rest.filter(Boolean).map((line, index) => (
        <span key={index} className="t-support font-normal break-words">
          {line}
        </span>
      ))}
    </span>
  );
}

/** Nothing found: say so, and offer the way out. */
function NoResults({ text, onClear }: { text: string; onClear?: () => void }) {
  return (
    <EmptyState
      icon="search"
      title={t('Nothing found')}
      text={tNode(text)}
      actions={
        onClear && (
          <Button variant="secondary" icon="x" onClick={onClear}>
            {t('Clear the search and filters')}
          </Button>
        )
      }
    />
  );
}

interface ResultsProps {
  report: SystemReport;
  onOpen: (id: string) => void;
  onClear?: () => void;
}

function StudentResults({ report, onOpen, onClear }: ResultsProps) {
  const { rows, pager } = usePage(report.records.students);
  if (report.records.students.length === 0) {
    return (
      <NoResults
        text="No students match. Check the spelling, or remove a filter."
        onClear={onClear}
      />
    );
  }
  return (
    <>
      <Table
        caption="Students found"
        textColumns={5}
        headers={['Student', 'Studies', 'Home', 'Activity in the period', 'Record']}
        rows={rows.map((row) => [
          <Lines
            key="n"
            main={row.name}
            rest={[row.email, <StatusBadge key="b" status={row.status} />]}
          />,
          <Lines
            key="s"
            main={tNode(row.school)}
            rest={[row.programme, row.studyYear && tNode(row.studyYear)]}
          />,
          row.place ? (
            <Lines
              key="h"
              main={row.place}
              rest={[
                row.arrangement && tNode(row.arrangement),
                row.rentRwf !== null && t('{rent} a month', { rent: formatRwf(row.rentRwf) }),
              ]}
            />
          ) : (
            <span className="t-support">{t('Not recorded yet')}</span>
          ),
          <Lines
            key="a"
            main={t('{count} messages', { count: formatNumber(row.inquiries) })}
            rest={[t('{count} viewings', { count: formatNumber(row.viewings) })]}
          />,
          <OpenButton key="o" name={row.name} onOpen={() => onOpen(row.id)} />,
        ])}
      />
      {pager}
    </>
  );
}

function LandlordResults({ report, onOpen, onClear }: ResultsProps) {
  const { rows, pager } = usePage(report.landlords.landlords);
  if (report.landlords.landlords.length === 0) {
    return (
      <NoResults
        text="No landlords match. Check the spelling, or remove a filter."
        onClear={onClear}
      />
    );
  }
  return (
    <>
      <Table
        caption="Landlords found"
        textColumns={5}
        headers={['Landlord', 'Identity check', 'Listings', 'Activity in the period', 'Record']}
        rows={rows.map((row) => [
          <Lines
            key="n"
            main={row.name}
            rest={[
              `${t('Joined')} ${formatDate(row.registeredAt)}`,
              <StatusBadge key="b" status={row.status} />,
            ]}
          />,
          tNode(row.verification),
          <Lines
            key="l"
            main={t('{count} listings', { count: formatNumber(row.listings) })}
            rest={[
              t('{approved} approved, {available} available', {
                approved: formatNumber(row.approved),
                available: formatNumber(row.available),
              }),
              row.sectors.join(', '),
            ]}
          />,
          <Lines
            key="a"
            main={t('{count} messages', { count: formatNumber(row.inquiries) })}
            rest={[t('{count} viewings', { count: formatNumber(row.viewings) })]}
          />,
          <OpenButton key="o" name={row.name} onOpen={() => onOpen(row.id)} />,
        ])}
      />
      {pager}
    </>
  );
}

function ListingResults({ report, onClear }: Omit<ResultsProps, 'onOpen'>) {
  const { rows, pager } = usePage(report.records.listings);
  if (report.records.listings.length === 0) {
    return (
      <NoResults
        text="No listings match. Check the spelling, or remove a filter."
        onClear={onClear}
      />
    );
  }
  return (
    <>
      <Table
        caption="Listings found"
        textColumns={5}
        headers={['Listing', 'Place', 'Admin approval', 'Availability', 'Activity in the period']}
        rows={rows.map((row) => [
          <Lines
            key="t"
            main={row.title}
            rest={[
              `${tNode(row.roomType)} · ${t('{rent} a month', { rent: formatRwf(row.rentRwf) })}`,
              t('Landlord: {name}', { name: row.landlord }),
            ]}
          />,
          row.place ?? '–',
          <ApprovalBadge key="r" status={row.reviewStatus} />,
          <AvailabilityBadge key="v" availability={row.availability} />,
          <Lines
            key="a"
            main={t('{count} messages', { count: formatNumber(row.inquiries) })}
            rest={[t('{count} viewings', { count: formatNumber(row.viewings) })]}
          />,
        ])}
      />
      {pager}
    </>
  );
}

/** Admin approval as a badge with an icon and a word, never colour alone. */
function ApprovalBadge({ status }: { status: string }) {
  const approved = status === 'Approved';
  return (
    <Badge tone={approved ? 'approved' : 'pending'} icon={approved ? 'shieldcheck' : 'clock'}>
      {tNode(status)}
    </Badge>
  );
}

/** Availability is set by the landlord, so it gets its own badge beside the approval. */
function AvailabilityBadge({ availability }: { availability: string }) {
  return availability === 'Available' ? (
    <Badge tone="available" icon="check">
      {t('Available')}
    </Badge>
  ) : (
    <Badge tone="occupied" icon="lock">
      {t('Occupied')}
    </Badge>
  );
}

function ContactResults({ report, onClear }: Omit<ResultsProps, 'onOpen'>) {
  const { rows, pager } = usePage(report.records.contacts);
  if (report.records.contacts.length === 0) {
    return (
      <NoResults
        text="No messages or viewings match. Try a longer period, or remove a filter."
        onClear={onClear}
      />
    );
  }
  return (
    <>
      <Table
        caption="Messages and viewings found"
        textColumns={5}
        headers={['Date', 'What', 'Student', 'Listing', 'Status']}
        rows={rows.map((row) => [
          formatDate(row.at),
          <span key="k" className="inline-flex items-center gap-2">
            <Icon name={row.kind === 'Message' ? 'message' : 'clock'} />
            {tNode(row.kind)}
          </span>,
          row.student,
          row.listing,
          tNode(row.status),
        ])}
      />
      {pager}
    </>
  );
}

const NOUNS: Record<Exclude<ReportType, 'full'>, [string, string]> = {
  students: ['student', 'students'],
  landlords: ['landlord', 'landlords'],
  listings: ['listing', 'listings'],
  activity: ['message or viewing', 'messages and viewings'],
};

/** How many records were found, in plain words: "1 student found", "12 listings found". */
function foundLine(type: ReportType, report: SystemReport) {
  if (type === 'full') return null;
  const { records } = report;
  const counts: Record<Exclude<ReportType, 'full'>, [number, number]> = {
    students: [records.studentTotal, records.students.length],
    landlords: [report.landlords.landlords.length, report.landlords.landlords.length],
    listings: [records.listingTotal, records.listings.length],
    activity: [records.contactTotal, records.contacts.length],
  };
  const [total, shown] = counts[type];
  const noun = t(NOUNS[type][total === 1 ? 0 : 1]);
  return total > shown
    ? t('{total} {noun} found. The first {shown} are listed here and in the downloads.', {
        total: formatNumber(total),
        shown: formatNumber(shown),
        noun,
      })
    : t('{total} {noun} found.', { total: formatNumber(total), noun });
}

// ----- Filters pop-up -----

interface Choices {
  preset: Preset;
  custom: { from: string; to: string };
  filters: Filters;
}

function rangeOf({ preset, custom }: Choices) {
  return preset === 'custom' ? custom : presetRange(preset);
}

function rangeProblem(range: { from: string; to: string }) {
  if (!isCalendarDate(range.from) || !isCalendarDate(range.to)) {
    return t('Choose a start date and an end date.');
  }
  if (range.from > range.to) return t('The start date must be on or before the end date.');
  return null;
}

/**
 * Every filter of this type of report in one pop-up. Nothing changes until "Generate report",
 * so the admin can set several values and see the matching report once.
 */
function FiltersDialog({
  setup,
  current,
  sectors,
  onGenerate,
  onClose,
}: {
  setup: TypeSetup;
  current: Choices;
  sectors: { code: string; name: string }[];
  onGenerate: (choices: Choices) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Choices>(current);
  const [error, setError] = useState<string | null>(null);
  const options = filterOptions(sectors);
  const range = rangeOf(draft);

  function generate() {
    const problem = rangeProblem(range);
    if (problem) {
      setError(problem);
      document.getElementById('report-from')?.focus();
      return;
    }
    onGenerate(draft);
  }

  return (
    <Modal
      wide
      icon="filter"
      title={t('Choose the details of the {type} report', { type: t(setup.label).toLowerCase() })}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="ghost"
            icon="refresh"
            onClick={() => {
              setDraft({ ...draft, preset: 'year', filters: NO_FILTERS });
              setError(null);
            }}
          >
            {t('Reset')}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button icon="doc" onClick={generate}>
            {t('Generate report')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="t-support m-0">
          {t(
            'Pick a value in each group you need. Leave a group on "All" to include everyone. Then choose Generate report.',
          )}
        </p>
        <fieldset className="m-0 flex flex-col gap-3 rounded-lg border border-line p-4">
          <legend className="px-1 font-semibold">{t('Period')}</legend>
          <PickGroup<Preset>
            compact
            label="Reporting period"
            value={draft.preset}
            options={PERIODS}
            onChange={(preset) => {
              setDraft({ ...draft, preset, custom: preset === 'custom' ? range : draft.custom });
              setError(null);
            }}
          />
          {draft.preset === 'custom' && (
            <div className="flex flex-wrap gap-4">
              <label className="flex flex-col gap-1 font-semibold" htmlFor="report-from">
                {t('Start date')}
                <input
                  id="report-from"
                  className="input"
                  type="date"
                  value={draft.custom.from}
                  max={draft.custom.to}
                  aria-invalid={!!error}
                  aria-describedby={error ? 'report-dates-error' : undefined}
                  onChange={(event) => {
                    setDraft({ ...draft, custom: { ...draft.custom, from: event.target.value } });
                    setError(null);
                  }}
                />
              </label>
              <label className="flex flex-col gap-1 font-semibold" htmlFor="report-to">
                {t('End date')}
                <input
                  id="report-to"
                  className="input"
                  type="date"
                  value={draft.custom.to}
                  min={draft.custom.from}
                  aria-invalid={!!error}
                  aria-describedby={error ? 'report-dates-error' : undefined}
                  onChange={(event) => {
                    setDraft({ ...draft, custom: { ...draft.custom, to: event.target.value } });
                    setError(null);
                  }}
                />
              </label>
            </div>
          )}
          {error && (
            <p className="err-msg m-0" id="report-dates-error" role="alert">
              <Icon name="alert" />
              {error}
            </p>
          )}
          <p className="t-help m-0">
            {t(
              'The period decides which accounts are counted (those that existed by its end) and which messages and viewings are included (those sent during it).',
            )}
          </p>
        </fieldset>
        {setup.filters.length > 0 && (
          <fieldset className="m-0 flex flex-col gap-4 rounded-lg border border-line p-4">
            <legend className="px-1 font-semibold">{tNode(setup.label)}</legend>
            {setup.filters.map((key) => (
              <PickGroup
                key={key}
                compact
                label={options[key].label}
                value={draft.filters[key]}
                options={options[key].options}
                onChange={(value) =>
                  setDraft({ ...draft, filters: { ...draft.filters, [key]: value } })
                }
              />
            ))}
          </fieldset>
        )}
      </div>
    </Modal>
  );
}

// ----- Page -----

/** The value once typing has paused, so the report is not counted again on every key. */
function useSettled(value: string, delay = 350) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  // Clearing the box shows everyone again at once.
  return value === '' ? '' : settled;
}

/** Puts the keyboard back on an element once the screen has updated. */
function focusLater(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

const START: Choices = { preset: 'year', custom: presetRange('year'), filters: NO_FILTERS };

/** The list each report type downloads: the logo, the title with the choices, and the table. */
const LIST_OF: Partial<Record<ReportType, ReportList>> = {
  students: 'students',
  landlords: 'landlords',
  listings: 'listings',
  activity: 'contacts',
};

export function AdminPlatformReportPage() {
  const [address, setAddress] = useSearchParams();
  const asked = address.get('type') as ReportType | null;
  const type: ReportType = asked && asked in TYPES ? asked : 'students';
  const setup = TYPES[type];

  const [choices, setChoices] = useState<Choices>(START);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [record, setRecord] = useState<{ who: 'students' | 'landlords'; id: string } | null>(null);
  const q = useSettled(search.trim());
  const toast = useToast();
  const { preset, filters } = choices;

  const range = rangeOf(choices);
  const rangeError = rangeProblem(range);

  // Only the filters of this type of report travel, and only those that are on.
  const params: SystemReportParams = {
    ...range,
    ...(setup.sections.length < REPORT_SECTIONS.length && { sections: setup.sections.join(',') }),
    ...(q && { q }),
    ...Object.fromEntries(
      setup.filters.filter((key) => filters[key] !== 'all').map((key) => [key, filters[key]]),
    ),
  };
  const download: SystemReportParams = { ...params, ...(LIST_OF[type] && { list: LIST_OF[type] }) };
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['admin', 'system-report', params],
    queryFn: () => api.systemReport(params),
    enabled: !rangeError,
    placeholderData: keepPreviousData,
  });

  const options = filterOptions(data?.sectors ?? []);
  const labelOf = (key: Filter) =>
    options[key].options.find(({ value }) => value === filters[key])?.label ?? filters[key];
  const periodLabel =
    preset === 'custom'
      ? t('{from} to {to}', {
          from: formatDate(`${range.from}T12:00:00Z`),
          to: formatDate(`${range.to}T12:00:00Z`),
        })
      : t(PERIODS.find(({ value }) => value === preset)!.label);
  const activeFilters = setup.filters.filter((key) => filters[key] !== 'all');

  function chooseType(next: ReportType) {
    setAddress({ type: next }, { replace: true });
  }
  function generate(next: Choices) {
    setChoices(next);
    setDialogOpen(false);
    toast(t('Report generated with your choices.'));
    // Show the results straight away, not the choices above them.
    setTimeout(() => document.getElementById('report-results')?.focus(), 0);
  }
  /** Removes one choice. Its tag disappears, so the keyboard goes to the Filters button. */
  function removeFilter(key: Filter) {
    setChoices((current) => ({ ...current, filters: { ...current.filters, [key]: 'all' } }));
    focusLater('report-filters');
  }
  function clearAll() {
    setChoices((current) => ({ ...current, filters: NO_FILTERS }));
    setSearch('');
    focusLater('report-search-box');
  }
  function downloading() {
    toast(t('Preparing your PDF. It downloads in a few seconds.'));
  }

  function results() {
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
    const open = (who: 'students' | 'landlords') => (id: string) => setRecord({ who, id });
    const onClear = activeFilters.length > 0 || q ? clearAll : undefined;
    // A new key for new choices starts the table again on page 1.
    const key = JSON.stringify(params);
    const table = {
      students: (
        <StudentResults key={key} report={data} onOpen={open('students')} onClear={onClear} />
      ),
      landlords: (
        <LandlordResults key={key} report={data} onOpen={open('landlords')} onClear={onClear} />
      ),
      listings: <ListingResults key={key} report={data} onClear={onClear} />,
      activity: <ContactResults key={key} report={data} onClear={onClear} />,
      full: <Summary report={data} />,
    }[type];
    return (
      <div className="flex flex-col gap-4" aria-busy={isFetching}>
        {table}
      </div>
    );
  }

  const found = data && !rangeError ? foundLine(type, data) : null;

  return (
    <main className="page" id="main">
      <PageHeader
        title="Platform report"
        intro="Choose what the report is about, search or set the filters, then generate. The table below shows what was found, and the PDF download holds exactly the same."
      />
      <div className="flex flex-col gap-4">
        <section className="panel flex flex-col gap-4" aria-label={t('Report choices')}>
          <PickGroup<ReportType>
            label="Report on"
            value={type}
            options={TYPE_ORDER.map((value) => ({
              value,
              label: TYPES[value].label,
              icon: TYPES[value].icon,
            }))}
            onChange={chooseType}
          />
          <div className="flex flex-col gap-1">
            <span className="t-label" aria-hidden="true">
              {tNode(setup.search)}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <SearchBox
                id="report-search-box"
                label={setup.search}
                placeholder={t('For example Aline, Civil Engineering or Biryogo')}
                value={search}
                onChange={setSearch}
              />
              <Button
                id="report-filters"
                variant="outline"
                icon="filter"
                aria-haspopup="dialog"
                onClick={() => setDialogOpen(true)}
              >
                {activeFilters.length > 0
                  ? t('Filters ({count})', { count: formatNumber(activeFilters.length) })
                  : t('Filters')}
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2" aria-live="polite">
            <span className="t-support">{t('This report shows:')}</span>
            <span className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface px-3">
              <Icon name="clock" />
              {periodLabel}
            </span>
            {q && (
              <Button
                size="sm"
                variant="secondary"
                icon="x"
                onClick={() => {
                  setSearch('');
                  focusLater('report-search-box');
                }}
              >
                {t('“{text}”', { text: q })}
                <span className="sr-only"> {t('(remove)')}</span>
              </Button>
            )}
            {activeFilters.map((key) => (
              <Button
                key={key}
                size="sm"
                variant="secondary"
                icon="x"
                onClick={() => removeFilter(key)}
              >
                {tNode(options[key].label)}: {tNode(labelOf(key))}
                <span className="sr-only"> {t('(remove)')}</span>
              </Button>
            ))}
            {activeFilters.length === 0 && !q && (
              <span className="t-support">{t('everyone, with no filters.')}</span>
            )}
            {(activeFilters.length > 0 || q) && (
              <Button size="sm" variant="ghost" onClick={clearAll}>
                {t('Clear all')}
              </Button>
            )}
          </div>
        </section>

        {rangeError ? (
          <p className="notice err m-0" role="alert">
            <Icon name="alert" />
            {rangeError}
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex min-w-0 flex-col gap-1 scroll-mt-24 rounded-md outline-offset-4"
              id="report-results"
              tabIndex={-1}
              aria-live="polite"
            >
              {/* The title holds every choice, as on the PDF download. */}
              <h2 className="t-section m-0">
                {data && LIST_OF[type] ? data.titles[LIST_OF[type]] : tNode(setup.label)}
              </h2>
              <p className="t-support m-0">
                {periodLabel}
                {found && <> · {found}</>}
                {isFetching && data && (
                  <span className="ml-2 inline-flex items-center gap-1">
                    <Icon name="refresh" />
                    {t('Updating…')}
                  </span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                className={buttonClass()}
                href={api.systemReportPdf(download)}
                download
                onClick={downloading}
              >
                <Icon name="doc" />
                {t('Download PDF')}
              </a>
            </div>
          </div>
        )}
        {results()}
      </div>
      {dialogOpen && (
        <FiltersDialog
          setup={setup}
          current={choices}
          sectors={data?.sectors ?? []}
          onGenerate={generate}
          onClose={() => setDialogOpen(false)}
        />
      )}
      {record && <RecordDialog who={record.who} id={record.id} onClose={() => setRecord(null)} />}
    </main>
  );
}
