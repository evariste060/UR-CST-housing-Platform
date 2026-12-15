import { z } from 'zod';
import { paginationSchema, type Paginated } from './properties';
import { dateOnlySchema } from './time';

/**
 * The platform report administrators export to show how the system is being used. Every figure
 * comes from records in the database; nothing is estimated. Dates are Kigali calendar days.
 */
export const systemReportQuerySchema = z
  .object({
    from: dateOnlySchema,
    to: dateOnlySchema,
    /** A neighbourhood sector code, or "all". */
    sector: z.string().trim().max(20).default('all'),
  })
  .refine(({ from, to }) => from <= to, {
    message: 'The start date must be on or before the end date.',
    path: ['to'],
  });
export type SystemReportQuery = z.infer<typeof systemReportQuerySchema>;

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

export interface SystemReport {
  from: string;
  to: string;
  sector: { code: string; name: string } | null;
  generatedAt: string;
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
