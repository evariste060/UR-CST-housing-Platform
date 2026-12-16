import { z } from 'zod';
import { areaCodeSchema } from './geo';
import { paginationSchema, roomTypeSchema, type Paginated } from './properties';
import {
  academicYearSchema,
  LIVING_ARRANGEMENTS,
  SCHOOLS,
  STUDY_YEARS,
  type LivingArrangement,
  type School,
  type StudyYear,
} from './studies';
import { dateOnlySchema } from './time';
import { VERIFICATION_STATUSES } from './verification';

/**
 * The platform report administrators export to show how the system is being used. Every figure
 * comes from records in the database; nothing is estimated. Dates are Kigali calendar days.
 */
/** The parts of the report an administrator can choose. */
export const REPORT_SECTIONS = [
  'summary',
  'students',
  'homes',
  'landlords',
  'properties',
  'activity',
  'areas',
] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];
export const REPORT_SECTION_LABELS: Record<ReportSection, string> = {
  summary: 'Summary',
  students: 'Students',
  homes: 'Where students live',
  landlords: 'Landlords',
  properties: 'Properties',
  activity: 'Contacts and viewings',
  areas: 'Neighbourhoods',
};

/** "all", or one of the values. */
const choice = <T extends string>(values: readonly T[]) =>
  z.enum(['all', ...values] as [string, ...string[]]).default('all') as unknown as z.ZodDefault<
    z.ZodType<'all' | T>
  >;

export const RENT_BANDS = ['A', 'B', 'C', 'D'] as const;
export type RentBand = (typeof RENT_BANDS)[number];
export const RENT_BAND_LABELS: Record<RentBand, string> = {
  A: 'Under 50,000 RWF',
  B: '50,000 – 99,999 RWF',
  C: '100,000 – 149,999 RWF',
  D: '150,000 RWF or more',
};
/** The rent limits of each band, lowest included, highest left out. */
export const RENT_BAND_LIMITS: Record<RentBand, [number, number]> = {
  A: [0, 50_000],
  B: [50_000, 100_000],
  C: [100_000, 150_000],
  D: [150_000, Number.MAX_SAFE_INTEGER],
};

/** The lists a download can hold on its own. */
export const REPORT_LISTS = ['students', 'landlords', 'listings', 'contacts'] as const;
export type ReportList = (typeof REPORT_LISTS)[number];

export const systemReportQuerySchema = z
  .object({
    from: dateOnlySchema,
    to: dateOnlySchema,
    /** A neighbourhood sector code, or "all". */
    sector: z.string().trim().max(20).default('all'),
    /** For a download: just this list (logo, title, choices and the table) instead of the full report. */
    list: z.enum(REPORT_LISTS).optional(),
    /** The sections to show and export, separated by commas. Empty means all of them. */
    sections: z
      .string()
      .trim()
      .max(200)
      .default('')
      .transform((value) => value.split(',').filter(Boolean))
      .pipe(z.array(z.enum(REPORT_SECTIONS, { message: 'Choose sections from the list.' })))
      .transform((list) =>
        list.length ? REPORT_SECTIONS.filter((key) => list.includes(key)) : [...REPORT_SECTIONS],
      ),
    /** Typed search: narrows students and landlords to those whose name, email or programme match. */
    q: z.string().trim().max(100).default(''),
    // Students
    school: choice(SCHOOLS),
    studyYear: choice(STUDY_YEARS),
    academicYear: z.union([z.literal('all'), academicYearSchema]).default('all'),
    /** Where students live: a sector, cell or village code, or "all". */
    home: z.union([z.literal('all'), areaCodeSchema]).default('all'),
    arrangement: choice([...LIVING_ARRANGEMENTS, 'RENTED'] as const),
    signUp: choice(['GOOGLE', 'EMAIL'] as const),
    studentStatus: choice(['ACTIVE', 'SUSPENDED'] as const),
    // Listings
    roomType: choice(roomTypeSchema.options),
    availability: choice(['AVAILABLE', 'OCCUPIED'] as const),
    rentBand: choice(RENT_BANDS),
    furnished: choice(['YES', 'NO'] as const),
    // Landlords
    verification: choice(VERIFICATION_STATUSES),
    landlordStatus: choice(['ACTIVE', 'SUSPENDED'] as const),
  })
  .refine(({ from, to }) => from <= to, {
    message: 'The start date must be on or before the end date.',
    path: ['to'],
  });
export type SystemReportQuery = z.infer<typeof systemReportQuerySchema>;
/** The report choices as they travel in the address: every value a string. */
export type SystemReportParams = Partial<Record<keyof SystemReportQuery, string>> & {
  from: string;
  to: string;
};

export const REGISTER_STATUSES = ['all', 'ACTIVE', 'SUSPENDED'] as const;
export const registerQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).default(''),
  status: z.enum(REGISTER_STATUSES).default('all'),
});
export type RegisterQuery = z.infer<typeof registerQuerySchema>;

/** A label and a count. */
export interface ReportRow {
  key: string;
  label: string;
  count: number;
}

/** Accounts registered in the period, those existing by its end, and their status then and now. */
export interface AccountFigures {
  registeredInPeriod: number;
  totalAtEnd: number;
  activeAtEnd: number;
  suspendedAtEnd: number;
  activeNow: number;
  suspendedNow: number;
}

export interface StudentSection {
  accounts: AccountFigures;
  signUpMethod: ReportRow[];
  /** Fields students can fill in; each row counts students (existing by the end) who have it. */
  profile: ReportRow[];
  /** Students who did each thing during the period. */
  activity: ReportRow[];
  /** Areas students chose on their roommate profile. Students have no home address on record. */
  preferredAreas: ReportRow[];
  monthly: { month: string; count: number }[];
}

export interface LandlordReportRow {
  id: string;
  name: string;
  registeredAt: string;
  status: 'ACTIVE' | 'SUSPENDED';
  verification: string;
  sectors: string[];
  listings: number;
  approved: number;
  pending: number;
  notApproved: number;
  available: number;
  occupied: number;
  inquiries: number;
  viewings: number;
}

export interface LandlordSection {
  accounts: AccountFigures;
  /** Identity check status now, and as it stood at the end of the period. */
  verificationNow: ReportRow[];
  verificationAtEnd: ReportRow[];
  withListings: number;
  landlords: LandlordReportRow[];
  monthly: { month: string; count: number }[];
}

export interface SectorRow {
  code: string;
  name: string;
  approved: number;
  available: number;
  occupied: number;
  averageRentRwf: number | null;
  /** Messages and viewing requests students sent about listings here during the period. */
  demand: number;
}

export interface PropertySection {
  submittedInPeriod: number;
  approvedInPeriod: number;
  totalAtEnd: number;
  /** Listings now, by review status (drafts and deleted listings left out). */
  byStatus: ReportRow[];
  published: number;
  available: number;
  occupied: number;
  hidden: number;
  byType: ReportRow[];
  furnished: ReportRow[];
  rent: {
    minimum: number | null;
    average: number | null;
    median: number | null;
    maximum: number | null;
  };
  rentBands: ReportRow[];
  bySector: SectorRow[];
}

export interface ActivitySection {
  inquiries: number;
  inquiriesAnswered: number;
  studentsWhoContacted: number;
  viewings: number;
  viewingsByStatus: ReportRow[];
  /** Completed viewings as a share of requested ones, in whole percent. Null when none. */
  completionRate: number | null;
  /** Confirmed or completed, as a share of requested. */
  acceptanceRate: number | null;
  saves: number;
  searches: number;
}

/** One row of the list of students and their homes. No contact details. */
export interface StudentHomeRow {
  name: string;
  school: string;
  programme: string | null;
  academicYear: string;
  studyYear: string;
  place: string;
  arrangement: string;
  rentRwf: number | null;
  foundOnPlatform: boolean;
}

export interface HomesSection {
  /** Homes students recorded that match the choices (one per student per academic year). */
  records: number;
  students: number;
  byStudyYear: ReportRow[];
  bySchool: ReportRow[];
  byArrangement: ReportRow[];
  bySector: ReportRow[];
  byCell: ReportRow[];
  /** Cells (rows) by year of study (columns). */
  cellByYear: { cell: string; sector: string; counts: Record<StudyYear, number>; total: number }[];
  foundOnPlatform: number;
  rent: { average: number | null; median: number | null; given: number };
  /** Students who have said what they study, out of all students. */
  withStudies: number;
  /** The first 500 matching homes, sorted by place then name. */
  list: StudentHomeRow[];
}

/** One student in the results, with the home that matches the choices (or their latest). */
export interface StudentListRow {
  id: string;
  name: string;
  email: string;
  status: 'ACTIVE' | 'SUSPENDED';
  registeredAt: string;
  school: string;
  programme: string | null;
  studyYear: string | null;
  academicYear: string | null;
  place: string | null;
  arrangement: string | null;
  rentRwf: number | null;
  /** Messages and viewings during the period. */
  inquiries: number;
  viewings: number;
}

export interface ListingListRow {
  id: string;
  title: string;
  landlord: string;
  place: string | null;
  roomType: string;
  rentRwf: number;
  availability: string;
  reviewStatus: string;
  inquiries: number;
  viewings: number;
}

export interface ContactListRow {
  at: string;
  kind: 'Message' | 'Viewing';
  student: string;
  listing: string;
  status: string;
}

/** The records behind the figures: what a search finds. Each list holds at most 500 rows. */
export interface ReportRecords {
  students: StudentListRow[];
  studentTotal: number;
  listings: ListingListRow[];
  listingTotal: number;
  contacts: ContactListRow[];
  contactTotal: number;
}

export const REPORT_LIST_LIMIT = 500;

export interface SystemReport {
  from: string;
  to: string;
  sector: { code: string; name: string } | null;
  generatedAt: string;
  sections: ReportSection[];
  /** Every choice that narrows the report, in words, for the screen, the PDF cover and Excel. */
  choices: { label: string; value: string }[];
  /** Each list's title in plain words, built from the choices. */
  titles: Record<ReportList, string>;
  homes: HomesSection;
  records: ReportRecords;
  students: StudentSection;
  landlords: LandlordSection;
  properties: PropertySection;
  activity: ActivitySection;
  /** Plain sentences worked out from the figures above. */
  findings: string[];
  /** Suggested next steps, also worked out from the figures. */
  recommendations: string[];
  sectors: { code: string; name: string }[];
}

export interface StudentRegisterRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  school: School | null;
  programme: string | null;
  registeredAt: string;
  status: 'ACTIVE' | 'SUSPENDED';
  google: boolean;
  inquiries: number;
  viewings: number;
  saved: number;
}

export interface LandlordRegisterRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  registeredAt: string;
  status: 'ACTIVE' | 'SUSPENDED';
  verification: string;
  listings: number;
  approved: number;
  available: number;
}

export type StudentRegister = Paginated<StudentRegisterRow>;
export type LandlordRegister = Paginated<LandlordRegisterRow>;

export interface HistoryEntry {
  at: string;
  text: string;
}

export interface StudentRecord extends StudentRegisterRow {
  roommateProfile: boolean;
  homes: {
    academicYear: string;
    studyYear: StudyYear;
    place: string;
    arrangement: LivingArrangement;
    rentRwf: number | null;
    foundOnPlatform: boolean;
  }[];
  inquiryList: { id: string; property: string; status: string; at: string }[];
  viewingList: { id: string; property: string; status: string; startsAt: string }[];
  history: HistoryEntry[];
}

export interface LandlordRecord extends LandlordRegisterRow {
  listingList: {
    id: string;
    title: string;
    reviewStatus: string;
    availability: string;
    sector: string | null;
    rentRwf: number;
  }[];
  inquiries: number;
  viewings: number;
  history: HistoryEntry[];
}
