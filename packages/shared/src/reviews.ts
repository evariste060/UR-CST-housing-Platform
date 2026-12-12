import { z } from 'zod';
import { paginationSchema } from './properties';

export const REVIEW_CATEGORIES = [
  'condition',
  'cleanliness',
  'communication',
  'accuracy',
  'water',
  'electricity',
  'living',
] as const;
export type ReviewCategory = (typeof REVIEW_CATEGORIES)[number];

export const REVIEW_CATEGORY_LABELS: Record<ReviewCategory, string> = {
  condition: 'House condition',
  cleanliness: 'Cleanliness',
  communication: 'Landlord communication',
  accuracy: 'Listing was accurate',
  water: 'Water availability',
  electricity: 'Electricity reliability',
  living: 'Living experience',
};

export type ReviewBasis = 'TENANT' | 'VISITOR';

/** Why the student may review. Tenants lived there; visitors went to a completed viewing. */
export const REVIEW_BASIS_LABELS: Record<ReviewBasis, string> = {
  TENANT: 'Verified tenant',
  VISITOR: 'Visited the property',
};

export type PropertyReviewStatus = 'PUBLISHED' | 'HIDDEN' | 'REMOVED' | 'DELETED';

export const REVIEW_STATUS_LABELS: Record<PropertyReviewStatus, string> = {
  PUBLISHED: 'Published',
  HIDDEN: 'Hidden by admin',
  REMOVED: 'Removed by admin',
  DELETED: 'Deleted',
};

const stars = (message: string) =>
  z.number({ error: message }).int(message).min(1, message).max(5, message);

const optionalStars = stars('Choose from 1 to 5 stars.').nullable().optional();

export const reviewSchema = z.object({
  rating: stars('Please choose an overall rating from 1 to 5 stars.'),
  condition: optionalStars,
  cleanliness: optionalStars,
  communication: optionalStars,
  accuracy: optionalStars,
  water: optionalStars,
  electricity: optionalStars,
  living: optionalStars,
  body: z
    .string({ error: 'Please write your review.' })
    .trim()
    .min(20, 'Please write at least 20 characters so other students learn something useful.')
    .max(2000, 'Use 2,000 characters or fewer.'),
});
export type ReviewInput = z.infer<typeof reviewSchema>;

export const reviewModerationSchema = z.object({
  action: z.enum(['HIDE', 'RESTORE', 'REMOVE']),
  note: z
    .string({ error: 'Please add a short note.' })
    .trim()
    .min(1, 'Please add a short note.')
    .max(1000, 'Use 1,000 characters or fewer.'),
});
export type ReviewModerationInput = z.infer<typeof reviewModerationSchema>;

export const reviewListQuerySchema = paginationSchema.extend({
  sort: z.enum(['newest', 'highest', 'lowest']).default('newest'),
});

export const adminReviewQuerySchema = paginationSchema.extend({
  status: z.enum(['reported', 'PUBLISHED', 'HIDDEN', 'REMOVED']).default('reported'),
});

export interface ReviewItem {
  id: string;
  rating: number;
  categories: Partial<Record<ReviewCategory, number>>;
  body: string;
  basis: ReviewBasis;
  /** First name and initial only. */
  author: string;
  createdAt: string;
  editedAt: string | null;
  mine: boolean;
}

export interface ReviewSummary {
  average: number | null;
  count: number;
  /** How many reviews gave 1, 2, 3, 4 and 5 stars. */
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>;
  categories: Partial<Record<ReviewCategory, number>>;
}

/** Whether the signed-in student can review this property, and why not. */
export interface ReviewEligibility {
  canReview: boolean;
  basis: ReviewBasis | null;
  reason: string | null;
  /** Their own review, so they can edit it. */
  mine: (ReviewInput & { id: string; status: PropertyReviewStatus }) | null;
}

export interface PropertyReviewsResponse {
  summary: ReviewSummary;
  items: ReviewItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MyReview extends ReviewInput {
  id: string;
  basis: ReviewBasis;
  status: PropertyReviewStatus;
  moderationNote: string | null;
  createdAt: string;
  editedAt: string | null;
  property: { id: string; title: string; coverUrl: string | null; visible: boolean };
}

export interface LandlordReview extends ReviewItem {
  status: PropertyReviewStatus;
  property: { id: string; title: string };
}

export interface AdminReviewItem extends ReviewItem {
  status: PropertyReviewStatus;
  moderationNote: string | null;
  openReports: number;
  property: { id: string; title: string };
  history: { action: string; note: string | null; createdAt: string }[];
}

export interface AdminReviewList {
  items: AdminReviewItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<'reported' | 'PUBLISHED' | 'HIDDEN' | 'REMOVED', number>;
}
