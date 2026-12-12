import { z } from 'zod';
import { paginationSchema, type Availability } from './properties';
import { dateOnlySchema } from './time';

export const APPLICATION_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'INFO_REQUESTED',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'MOVED_IN',
] as const;
export const applicationStatusSchema = z.enum(APPLICATION_STATUSES);
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  INFO_REQUESTED: 'Information requested',
  ACCEPTED: 'Accepted',
  REJECTED: 'Not accepted',
  WITHDRAWN: 'Withdrawn',
  MOVED_IN: 'Moved in',
};

/** Still open: a student can have one of these per room. */
export const OPEN_APPLICATION_STATUSES: ApplicationStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'INFO_REQUESTED',
  'ACCEPTED',
];

export const STAY_MONTHS = [3, 6, 9, 12] as const;

export const applySchema = z.object({
  message: z
    .string({ error: 'Please tell the landlord a little about yourself.' })
    .trim()
    .min(20, 'Please write at least 20 characters so the landlord knows who is applying.')
    .max(1000, 'Use 1,000 characters or fewer.'),
  moveInDate: dateOnlySchema.optional(),
  stayMonths: z
    .number()
    .int()
    .refine(
      (value) => (STAY_MONTHS as readonly number[]).includes(value),
      'Choose how long you plan to stay.',
    )
    .optional(),
  sharePhone: z.boolean().default(false),
  shareEmail: z.boolean().default(false),
});
export type ApplyInput = z.input<typeof applySchema>;

const requiredNote = (message: string) =>
  z.string({ error: message }).trim().min(1, message).max(1000, 'Use 1,000 characters or fewer.');

export const applicationDecisionSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('UNDER_REVIEW') }),
  z.object({
    decision: z.literal('INFO_REQUESTED'),
    note: requiredNote('Please say what information you need.'),
  }),
  z.object({
    decision: z.literal('ACCEPTED'),
    note: z.string().trim().max(1000, 'Use 1,000 characters or fewer.').optional(),
  }),
  z.object({
    decision: z.literal('REJECTED'),
    note: z.string().trim().max(1000, 'Use 1,000 characters or fewer.').optional(),
  }),
]);
export type ApplicationDecisionInput = z.infer<typeof applicationDecisionSchema>;

export const applicationReplySchema = z.object({
  message: requiredNote('Please write your answer for the landlord.'),
});
export type ApplicationReplyInput = z.infer<typeof applicationReplySchema>;

export const APPLICATION_SCOPES = ['open', 'action', 'closed', 'all'] as const;
export const applicationScopeSchema = z.enum(APPLICATION_SCOPES);
export type ApplicationScope = z.infer<typeof applicationScopeSchema>;

export const applicationQuerySchema = paginationSchema.extend({
  scope: applicationScopeSchema.default('all'),
});

export const adminApplicationQuerySchema = paginationSchema.extend({
  status: z.union([applicationStatusSchema, z.literal('all')]).default('all'),
});

export interface ApplicationHistoryItem {
  status: ApplicationStatus;
  note: string | null;
  by: 'STUDENT' | 'LANDLORD' | 'ADMIN' | 'SYSTEM';
  createdAt: string;
}

export interface ApplicationItem {
  id: string;
  status: ApplicationStatus;
  message: string;
  moveInDate: string | null;
  stayMonths: number | null;
  sharePhone: boolean;
  shareEmail: boolean;
  landlordNote: string | null;
  studentConfirmed: boolean;
  landlordConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
  property: {
    id: string;
    title: string;
    coverUrl: string | null;
    area: string;
    rentRwf: number;
    availability: Availability;
  };
  landlord: { name: string };
  /** Only what the student agreed to share. */
  applicant: { name: string; phone: string | null; email: string | null };
  history: ApplicationHistoryItem[];
  /** The person looking at it has something to do. */
  needsAction: boolean;
}

export interface ApplicationList {
  items: ApplicationItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<ApplicationScope, number>;
}

export type ApplicationAction =
  'withdraw' | 'reply' | 'confirm-move-in' | 'start-review' | 'request-info' | 'accept' | 'reject';

/** What each side may do next. The API checks every step with this. */
export function applicationActions(
  application: Pick<ApplicationItem, 'status' | 'studentConfirmed' | 'landlordConfirmed'>,
  side: 'STUDENT' | 'LANDLORD',
): ApplicationAction[] {
  const { status } = application;
  const actions: ApplicationAction[] = [];
  if (side === 'STUDENT') {
    if (status === 'INFO_REQUESTED') actions.push('reply');
    if (status === 'ACCEPTED' && !application.studentConfirmed) actions.push('confirm-move-in');
    if (OPEN_APPLICATION_STATUSES.includes(status)) actions.push('withdraw');
    return actions;
  }
  if (status === 'SUBMITTED') actions.push('start-review');
  if (status === 'SUBMITTED' || status === 'UNDER_REVIEW') actions.push('request-info');
  if (status === 'SUBMITTED' || status === 'UNDER_REVIEW' || status === 'INFO_REQUESTED') {
    actions.push('accept', 'reject');
  }
  if (status === 'ACCEPTED' && !application.landlordConfirmed) actions.push('confirm-move-in');
  return actions;
}

/** Whether the side looking at it has something to do. Withdrawing alone does not count. */
export function applicationNeedsAction(
  application: Pick<ApplicationItem, 'status' | 'studentConfirmed' | 'landlordConfirmed'>,
  side: 'STUDENT' | 'LANDLORD',
) {
  return applicationActions(application, side).some((action) => action !== 'withdraw');
}
