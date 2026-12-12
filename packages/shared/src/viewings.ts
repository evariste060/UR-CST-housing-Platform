import { z } from 'zod';
import { paginationSchema } from './properties';
import { dateOnlySchema, viewingTimeSchema } from './time';

export const VIEWING_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'REJECTED',
  'RESCHEDULE_REQUESTED',
  'CANCELLED',
  'COMPLETED',
  'NO_SHOW',
] as const;
export const viewingStatusSchema = z.enum(VIEWING_STATUSES);
export type ViewingStatus = z.infer<typeof viewingStatusSchema>;

export const VIEWING_STATUS_LABELS: Record<ViewingStatus, string> = {
  PENDING: 'Waiting for landlord',
  CONFIRMED: 'Confirmed',
  REJECTED: 'Declined',
  RESCHEDULE_REQUESTED: 'New time suggested',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
  NO_SHOW: 'Did not attend',
};

/** Still to happen: these hold a place in the calendar. */
export const ACTIVE_VIEWING_STATUSES: ViewingStatus[] = [
  'PENDING',
  'CONFIRMED',
  'RESCHEDULE_REQUESTED',
];

export type Party = 'STUDENT' | 'LANDLORD';

const optionalNote = z.string().trim().max(500, 'Use 500 characters or fewer.').optional();

export const bookViewingSchema = z.object({
  date: dateOnlySchema,
  time: viewingTimeSchema,
  message: optionalNote,
});
export type BookViewingInput = z.infer<typeof bookViewingSchema>;

export const proposeViewingSchema = z.object({
  date: dateOnlySchema,
  time: viewingTimeSchema,
  note: optionalNote,
});
export type ProposeViewingInput = z.infer<typeof proposeViewingSchema>;

export const viewingNoteSchema = z.object({ note: optionalNote });
export type ViewingNoteInput = z.infer<typeof viewingNoteSchema>;

export const viewingOutcomeSchema = z.object({
  outcome: z.enum(['COMPLETED', 'NO_SHOW'], { error: 'Choose what happened.' }),
});
export type ViewingOutcomeInput = z.infer<typeof viewingOutcomeSchema>;

export const viewingSlotsSchema = z.object({
  date: dateOnlySchema,
  times: z
    .array(viewingTimeSchema, { error: 'Choose at least one time.' })
    .min(1, 'Choose at least one time.')
    .max(20),
});
export type ViewingSlotsInput = z.infer<typeof viewingSlotsSchema>;

export const VIEWING_SCOPES = ['upcoming', 'requests', 'past', 'all'] as const;
export const viewingScopeSchema = z.enum(VIEWING_SCOPES);
export type ViewingScope = z.infer<typeof viewingScopeSchema>;

export const viewingQuerySchema = paginationSchema.extend({
  scope: viewingScopeSchema.default('upcoming'),
});

/** The landlord's calendar: one week, from a Kigali date. */
export const viewingCalendarQuerySchema = z.object({ from: dateOnlySchema });

export const adminViewingQuerySchema = paginationSchema.extend({
  status: z.union([viewingStatusSchema, z.literal('all')]).default('all'),
});

export interface ViewingHistoryItem {
  status: ViewingStatus;
  note: string | null;
  startsAt: string | null;
  by: 'STUDENT' | 'LANDLORD' | 'ADMIN' | 'SYSTEM';
  createdAt: string;
}

export interface ViewingItem {
  id: string;
  status: ViewingStatus;
  startsAt: string;
  endsAt: string;
  proposedStartsAt: string | null;
  proposedBy: Party | null;
  message: string | null;
  landlordNote: string | null;
  createdAt: string;
  property: { id: string; title: string; coverUrl: string | null; area: string; landmark: string };
  student: { name: string };
  /** The phone is shared once the viewing is confirmed, if the landlord allows phone calls. */
  landlord: { name: string; phone: string | null };
  history: ViewingHistoryItem[];
}

export interface ViewingSlot {
  id: string;
  startsAt: string;
}

export interface ViewingCounts {
  upcoming: number;
  requests: number;
  past: number;
  all: number;
}

export interface ViewingList {
  items: ViewingItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: ViewingCounts;
}

export type ViewingAction =
  | 'cancel'
  | 'reschedule'
  | 'accept-proposal'
  | 'confirm'
  | 'reject'
  | 'propose'
  | 'landlord-cancel'
  | 'outcome';

/**
 * What each side may do next. The API checks every action with this, and the web shows only
 * these buttons, so the two always agree.
 */
export function viewingActions(
  viewing: Pick<ViewingItem, 'status' | 'startsAt' | 'proposedBy' | 'proposedStartsAt'>,
  side: Party,
  now = new Date(),
): ViewingAction[] {
  const { status, proposedBy } = viewing;
  const upcoming = new Date(viewing.startsAt).getTime() > now.getTime();
  const proposalAhead =
    viewing.proposedStartsAt !== null &&
    new Date(viewing.proposedStartsAt).getTime() > now.getTime();
  const actions: ViewingAction[] = [];

  if (side === 'STUDENT') {
    if (ACTIVE_VIEWING_STATUSES.includes(status) && (upcoming || proposalAhead)) {
      actions.push('cancel');
    }
    if ((status === 'PENDING' || status === 'CONFIRMED') && upcoming) actions.push('reschedule');
    if (status === 'RESCHEDULE_REQUESTED' && proposedBy === 'LANDLORD' && proposalAhead) {
      actions.push('accept-proposal');
    }
    return actions;
  }

  const studentAsked = status === 'RESCHEDULE_REQUESTED' && proposedBy === 'STUDENT';
  if ((status === 'PENDING' && upcoming) || (studentAsked && proposalAhead))
    actions.push('confirm');
  if (status === 'PENDING' || studentAsked) actions.push('reject');
  if (
    (status === 'PENDING' || status === 'CONFIRMED' || studentAsked) &&
    (upcoming || proposalAhead)
  ) {
    actions.push('propose');
  }
  if (status === 'CONFIRMED' && upcoming) actions.push('landlord-cancel');
  if (status === 'CONFIRMED' && !upcoming) actions.push('outcome');
  return actions;
}
