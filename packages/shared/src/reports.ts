import { z } from 'zod';
import {
  paginationSchema,
  reportReasonSchema,
  type ReportReason,
  type ReviewStatus,
} from './properties';

export const REPORT_STATUSES = [
  'SUBMITTED',
  'UNDER_INVESTIGATION',
  'INFO_REQUIRED',
  'RESOLVED',
  'DISMISSED',
] as const;
export const reportStatusSchema = z.enum(REPORT_STATUSES);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  SUBMITTED: 'Submitted',
  UNDER_INVESTIGATION: 'Under investigation',
  INFO_REQUIRED: 'More information needed',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
};

export const OPEN_REPORT_STATUSES: ReportStatus[] = [
  'SUBMITTED',
  'UNDER_INVESTIGATION',
  'INFO_REQUIRED',
];

/** Evidence: JPG, PNG or PDF, up to 5 MB each and 3 per report. */
export const MAX_EVIDENCE_FILES = 3;

export const reportStatusFilterSchema = z.enum(['open', 'RESOLVED', 'DISMISSED']);
export type ReportStatusFilter = z.infer<typeof reportStatusFilterSchema>;

export const adminReportsQuerySchema = paginationSchema.extend({
  status: reportStatusFilterSchema.default('open'),
  reason: z.union([reportReasonSchema, z.literal('all')]).default('all'),
});

const note = (message: string) =>
  z.string({ error: message }).trim().min(1, message).max(1000, 'Use 1,000 characters or fewer.');

export const reportDecisionSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('UNDER_INVESTIGATION') }),
  z.object({
    decision: z.literal('INFO_REQUIRED'),
    note: note('Please write what you need to know. The person who made the claim will see this.'),
  }),
  z.object({ decision: z.literal('RESOLVED'), note: note('Please add a short note.') }),
  z.object({ decision: z.literal('DISMISSED'), note: note('Please add a short note.') }),
]);
export type ReportDecisionInput = z.infer<typeof reportDecisionSchema>;

/** Steps an administrator can take from each status. */
export const REPORT_DECISIONS: Record<ReportStatus, ReportStatus[]> = {
  SUBMITTED: ['UNDER_INVESTIGATION', 'INFO_REQUIRED', 'RESOLVED', 'DISMISSED'],
  UNDER_INVESTIGATION: ['INFO_REQUIRED', 'RESOLVED', 'DISMISSED'],
  INFO_REQUIRED: ['UNDER_INVESTIGATION', 'RESOLVED', 'DISMISSED'],
  RESOLVED: [],
  DISMISSED: [],
};

export const internalNoteSchema = z.object({ note: note('Please write the note.') });
export type InternalNoteInput = z.infer<typeof internalNoteSchema>;

export const hideListingSchema = z.object({
  note: note('Please give a reason. The landlord will see it.'),
  reportId: z.string().min(1).optional(),
});
export type HideListingInput = z.infer<typeof hideListingSchema>;

export const reportReplySchema = z.object({
  message: note('Please write your answer.'),
});
export type ReportReplyInput = z.infer<typeof reportReplySchema>;

export interface ReportHistoryItem {
  status: ReportStatus | null;
  note: string | null;
  internal: boolean;
  by: 'REPORTER' | 'ADMIN' | 'SYSTEM';
  createdAt: string;
}

export interface ReportAttachmentDto {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface AdminReport {
  id: string;
  property: {
    id: string;
    title: string;
    reviewStatus: ReviewStatus;
    hidden: boolean;
    rentRwf: number;
    photoCount: number;
    water: boolean;
    electricity: boolean;
  };
  landlord: { id: string; name: string; status: 'ACTIVE' | 'SUSPENDED' };
  reason: ReportReason;
  details: string | null;
  reporter: string;
  status: ReportStatus;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  attachments: ReportAttachmentDto[];
  history: ReportHistoryItem[];
}

export interface AdminReportList {
  items: AdminReport[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<ReportStatusFilter, number>;
}

/** What the reporter sees: no internal notes and nothing about the investigation itself. */
export interface MyReport {
  id: string;
  property: { id: string; title: string };
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
  updates: { status: ReportStatus | null; note: string | null; createdAt: string }[];
  attachments: number;
}

// ----- Reports on roommate profiles and reviews -----

export const CONTENT_REPORT_REASONS = [
  'INAPPROPRIATE',
  'FAKE',
  'HARASSMENT',
  'SPAM',
  'PRIVATE_INFORMATION',
  'OTHER',
] as const;
export const contentReportReasonSchema = z.enum(CONTENT_REPORT_REASONS, {
  error: 'Please choose what is wrong.',
});
export type ContentReportReason = z.infer<typeof contentReportReasonSchema>;

export const CONTENT_REPORT_REASON_LABELS: Record<ContentReportReason, string> = {
  INAPPROPRIATE: 'Offensive or inappropriate',
  FAKE: 'Fake or misleading',
  HARASSMENT: 'Harassment or threats',
  SPAM: 'Spam or advertising',
  PRIVATE_INFORMATION: 'Shares private information',
  OTHER: 'Other',
};

export const contentReportSchema = z.object({
  reason: contentReportReasonSchema,
  details: z.string().trim().max(1000, 'Use 1,000 characters or fewer.').optional(),
});
export type ContentReportInput = z.infer<typeof contentReportSchema>;

export const contentReportDecisionSchema = z.object({
  decision: z.enum(['RESOLVED', 'DISMISSED']),
  /** Hides the profile or review at the same time. */
  hide: z.boolean().default(false),
  note: note('Please add a short note.'),
});
export type ContentReportDecisionInput = z.input<typeof contentReportDecisionSchema>;

export const adminContentReportsQuerySchema = paginationSchema.extend({
  status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']).default('OPEN'),
  kind: z.enum(['all', 'profile', 'review']).default('all'),
});

export interface AdminContentReport {
  id: string;
  kind: 'profile' | 'review';
  reason: ContentReportReason;
  details: string | null;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  adminNote: string | null;
  reporter: string;
  createdAt: string;
  /** What was reported, or null if it has since been deleted. */
  target: {
    id: string;
    ownerName: string;
    text: string;
    hidden: boolean;
    propertyId?: string;
    propertyTitle?: string;
  } | null;
}
