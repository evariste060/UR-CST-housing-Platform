import { z } from 'zod';
import {
  paginationSchema,
  type Paginated,
  type Availability,
  type PropertyDetail,
  type ReviewStatus,
} from './properties';

/** The review tabs. Drafts are the landlord's own and never reach an administrator. */
export const REVIEW_TABS = [
  'PENDING',
  'CHANGES_REQUESTED',
  'APPROVED',
  'REJECTED',
  'REMOVED',
] as const;
export const reviewTabSchema = z.enum(REVIEW_TABS);
export type ReviewTab = z.infer<typeof reviewTabSchema>;

export const REVIEW_TAB_LABELS: Record<ReviewTab, string> = {
  PENDING: 'Pending',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  REMOVED: 'Removed',
};

export const adminListingsQuerySchema = paginationSchema.extend({
  status: reviewTabSchema.default('PENDING'),
});

/** A note the landlord or the record will read. Required for every action except approve. */
const note = (message: string) =>
  z.string({ error: message }).trim().min(1, message).max(1000, 'Use 1,000 characters or fewer.');

export const moderationNoteSchema = z.object({
  note: note('Please write a short note for the landlord.'),
});
export type ModerationNoteInput = z.infer<typeof moderationNoteSchema>;

export const removeListingSchema = z.object({
  note: note('Please add a reason.'),
  /** Resolves this report at the same time. */
  reportId: z.string().min(1).optional(),
});
export type RemoveListingInput = z.infer<typeof removeListingSchema>;

export const resolveReportSchema = z.object({
  note: note('Please add a short note.'),
});
export type ResolveReportInput = z.infer<typeof resolveReportSchema>;

export const userRoleFilterSchema = z.enum(['all', 'student', 'landlord']);
export type UserRoleFilter = z.infer<typeof userRoleFilterSchema>;

export const adminUsersQuerySchema = paginationSchema.extend({
  role: userRoleFilterSchema.default('all'),
  q: z.string().trim().max(100).default(''),
});

export const accountStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);
export type AccountStatus = z.infer<typeof accountStatusSchema>;

export const userStatusSchema = z.object({ status: accountStatusSchema });
export type UserStatusInput = z.infer<typeof userStatusSchema>;

export interface ActivityItem {
  id: string;
  action: string;
  text: string;
  createdAt: string;
}

export interface AdminSummary {
  counts: {
    students: number;
    landlords: number;
    listings: number;
    pending: number;
    openReports: number;
    /** Landlord identity checks waiting for an administrator. */
    openVerifications: number;
    newSupport: number;
  };
  pending: {
    id: string;
    title: string;
    landlord: string;
    submittedAt: string | null;
    coverUrl: string | null;
  }[];
  reports: { id: string; propertyId: string; title: string; reason: string; createdAt: string }[];
  /** The oldest new support messages. */
  support: { id: string; name: string; topic: string; createdAt: string }[];
  activity: ActivityItem[];
}

export interface AdminListing {
  id: string;
  title: string;
  landlord: string;
  rentRwf: number;
  area: string;
  submittedAt: string | null;
  photoCount: number;
  photoUrls: string[];
  reviewStatus: ReviewStatus;
  availability: Availability;
  reviewNote: string | null;
}

export interface AdminListingList extends Paginated<AdminListing> {
  counts: Record<ReviewTab, number>;
}

export interface ChecklistItem {
  key: 'rent' | 'photos' | 'area' | 'description';
  label: string;
  ok: boolean;
}

export interface AdminListingDetail {
  listing: PropertyDetail;
  landlord: { id: string; name: string; email: string; phone: string | null };
  reviewNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  checklist: ChecklistItem[];
}

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: 'STUDENT' | 'LANDLORD';
  status: AccountStatus;
  createdAt: string;
}

export interface AdminUserDetail extends AdminUser {
  phone: string | null;
  /** Listings for a landlord, inquiries sent for a student. */
  count: number;
}

// ----- Neighbourhoods -----

/** An official sector, and whether an administrator has added it as a UR-CST neighbourhood. */
export interface AdminNeighbourhood {
  /** The sector's official code. */
  code: string;
  name: string;
  districtName: string;
  /** From the middle of the sector to campus. */
  distanceKm: number;
  added: boolean;
  addedAt: string | null;
  /** Listings in this sector that are not deleted, drafts included. */
  listingCount: number;
}

export const neighbourhoodInputSchema = z.object({
  sectorCode: z
    .string({ error: 'Choose a sector from the list.' })
    .regex(/^\d{4}$/, 'Choose a sector from the list.'),
});
export type NeighbourhoodInput = z.infer<typeof neighbourhoodInputSchema>;
