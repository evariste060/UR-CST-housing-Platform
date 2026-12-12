import { z } from 'zod';
import { paginationSchema, roomTypeSchema, type RoomType } from './properties';
import { dateOnlySchema } from './time';

export const ROOM_SHARING = ['SHARE_ROOM', 'OWN_ROOM', 'EITHER'] as const;
export const SLEEP_HABITS = ['EARLY', 'FLEXIBLE', 'LATE'] as const;
export const TIDINESS = ['VERY_TIDY', 'TIDY', 'RELAXED'] as const;
export const NOISE_LEVELS = ['QUIET', 'MODERATE', 'LIVELY'] as const;
export const GUEST_HABITS = ['RARELY', 'SOMETIMES', 'OFTEN'] as const;
export const SMOKING = ['NON_SMOKER', 'OUTSIDE_ONLY', 'SMOKER'] as const;

export type RoomSharing = (typeof ROOM_SHARING)[number];
export type SleepHabit = (typeof SLEEP_HABITS)[number];
export type Tidiness = (typeof TIDINESS)[number];
export type NoiseLevel = (typeof NOISE_LEVELS)[number];
export type GuestHabit = (typeof GUEST_HABITS)[number];
export type Smoking = (typeof SMOKING)[number];

export const ROOMMATE_LABELS = {
  sharing: {
    SHARE_ROOM: 'Share a bedroom',
    OWN_ROOM: 'Own bedroom in a shared house',
    EITHER: 'Either is fine',
  } satisfies Record<RoomSharing, string>,
  sleep: {
    EARLY: 'Early to bed',
    FLEXIBLE: 'Flexible',
    LATE: 'Late nights',
  } satisfies Record<SleepHabit, string>,
  tidiness: {
    VERY_TIDY: 'Very tidy',
    TIDY: 'Tidy',
    RELAXED: 'Relaxed',
  } satisfies Record<Tidiness, string>,
  noise: {
    QUIET: 'Quiet home',
    MODERATE: 'Some noise is fine',
    LIVELY: 'Lively home',
  } satisfies Record<NoiseLevel, string>,
  guests: {
    RARELY: 'Guests rarely',
    SOMETIMES: 'Guests sometimes',
    OFTEN: 'Guests often',
  } satisfies Record<GuestHabit, string>,
  smoking: {
    NON_SMOKER: 'Non-smoker',
    OUTSIDE_ONLY: 'Smokes outside only',
    SMOKER: 'Smoker',
  } satisfies Record<Smoking, string>,
};

export const ROOMMATE_BUDGET = { min: 10_000, max: 1_000_000 };

const rwf = (message: string) =>
  z
    .number({ error: message })
    .int(message)
    .min(ROOMMATE_BUDGET.min, 'Enter an amount between 10,000 and 1,000,000 RWF.')
    .max(ROOMMATE_BUDGET.max, 'Enter an amount between 10,000 and 1,000,000 RWF.');

export const roommateProfileSchema = z
  .object({
    intro: z
      .string({ error: 'Please write a short introduction.' })
      .trim()
      .min(30, 'Please write at least 30 characters about yourself and what you are looking for.')
      .max(600, 'Use 600 characters or fewer.')
      .refine(
        (value) => !/@|\+?\d[\d\s-]{7,}\d/.test(value),
        'Please do not put an email address or phone number here. You can share them after you connect.',
      ),
    budgetMin: rwf('Enter your lowest monthly budget in RWF.'),
    budgetMax: rwf('Enter your highest monthly budget in RWF.'),
    /** A sector code, or null for anywhere near campus. */
    areaCode: z
      .string()
      .regex(/^\d{4}$/, 'Choose an area from the list.')
      .nullable(),
    roomType: roomTypeSchema.nullable(),
    moveInDate: dateOnlySchema,
    sharing: z.enum(ROOM_SHARING, { error: 'Choose how you want to share.' }),
    sleep: z.enum(SLEEP_HABITS, { error: 'Choose one.' }),
    tidiness: z.enum(TIDINESS, { error: 'Choose one.' }),
    noise: z.enum(NOISE_LEVELS, { error: 'Choose one.' }),
    guests: z.enum(GUEST_HABITS, { error: 'Choose one.' }),
    smoking: z.enum(SMOKING, { error: 'Choose one.' }),
  })
  .refine((value) => value.budgetMax >= value.budgetMin, {
    path: ['budgetMax'],
    error: 'The highest budget must be the same as or more than the lowest.',
  });
export type RoommateProfileInput = z.infer<typeof roommateProfileSchema>;

export const roommateStatusSchema = z.object({ status: z.enum(['ACTIVE', 'PAUSED']) });

export const roommateBrowseQuerySchema = paginationSchema.extend({
  maxBudget: z.coerce.number().int().min(0).optional(),
  areaCode: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  roomType: roomTypeSchema.optional(),
  sharing: z.enum(ROOM_SHARING).optional(),
  /** Hide matches below this score. */
  minScore: z.coerce.number().int().min(0).max(100).default(0),
});
export type RoommateBrowseQuery = z.infer<typeof roommateBrowseQuerySchema>;

export const roommateRequestSchema = z.object({
  message: z.string().trim().max(300, 'Use 300 characters or fewer.').optional(),
});

export const roommateRespondSchema = z.object({ accept: z.boolean() });

export const roommateMessageSchema = z.object({
  body: z
    .string({ error: 'Please write a message.' })
    .trim()
    .min(1, 'Please write a message.')
    .max(2000, 'Use 2,000 characters or fewer.'),
});
export type RoommateMessageInput = z.infer<typeof roommateMessageSchema>;

// ----- Matching -----

export interface MatchablePreferences {
  budgetMin: number;
  budgetMax: number;
  areaCode: string | null;
  roomType: RoomType | null;
  moveInDate: string;
  sharing: RoomSharing;
  sleep: SleepHabit;
  tidiness: Tidiness;
  noise: NoiseLevel;
  guests: GuestHabit;
  smoking: Smoking;
}

export type MatchKey = 'budget' | 'location' | 'roomType' | 'moveIn' | 'sharing' | 'lifestyle';

export const MATCH_LABELS: Record<MatchKey, string> = {
  budget: 'Budget',
  location: 'Preferred area',
  roomType: 'Accommodation type',
  moveIn: 'Move-in date',
  sharing: 'Room sharing',
  lifestyle: 'Lifestyle',
};

export interface MatchPart {
  key: MatchKey;
  points: number;
  max: number;
  level: 'good' | 'partial' | 'none';
}

export interface Compatibility {
  /** 0 to 100. */
  score: number;
  parts: MatchPart[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** 1 for the same answer, 0.5 for the next one along the scale, 0 otherwise. */
function scale<T extends string>(order: readonly T[], a: T, b: T) {
  const gap = Math.abs(order.indexOf(a) - order.indexOf(b));
  return gap === 0 ? 1 : gap === 1 ? 0.5 : 0;
}

function budgetFit(a: MatchablePreferences, b: MatchablePreferences) {
  const overlap = Math.min(a.budgetMax, b.budgetMax) - Math.max(a.budgetMin, b.budgetMin);
  if (overlap < 0) return overlap >= -10_000 ? 0.2 : 0;
  const narrower = Math.min(a.budgetMax - a.budgetMin, b.budgetMax - b.budgetMin);
  return narrower === 0 ? 1 : Math.min(1, overlap / narrower);
}

function locationFit(a: MatchablePreferences, b: MatchablePreferences) {
  if (a.areaCode === null || b.areaCode === null) return 0.7;
  return a.areaCode === b.areaCode ? 1 : 0;
}

function typeFit(a: MatchablePreferences, b: MatchablePreferences) {
  if (a.roomType === null || b.roomType === null) return 0.7;
  return a.roomType === b.roomType ? 1 : 0;
}

function moveInFit(a: MatchablePreferences, b: MatchablePreferences) {
  const days =
    Math.abs(new Date(a.moveInDate).getTime() - new Date(b.moveInDate).getTime()) / DAY_MS;
  return days <= 14 ? 1 : days <= 30 ? 0.67 : days <= 60 ? 0.33 : 0;
}

function sharingFit(a: MatchablePreferences, b: MatchablePreferences) {
  if (a.sharing === b.sharing) return 1;
  return a.sharing === 'EITHER' || b.sharing === 'EITHER' ? 0.8 : 0;
}

function lifestyleFit(a: MatchablePreferences, b: MatchablePreferences) {
  const parts = [
    scale(SLEEP_HABITS, a.sleep, b.sleep),
    scale(TIDINESS, a.tidiness, b.tidiness),
    scale(NOISE_LEVELS, a.noise, b.noise),
    scale(GUEST_HABITS, a.guests, b.guests),
    scale(SMOKING, a.smoking, b.smoking),
  ];
  return parts.reduce((sum, part) => sum + part, 0) / parts.length;
}

const WEIGHTS: [MatchKey, number, (a: MatchablePreferences, b: MatchablePreferences) => number][] =
  [
    ['budget', 25, budgetFit],
    ['location', 20, locationFit],
    ['roomType', 10, typeFit],
    ['moveIn', 15, moveInFit],
    ['sharing', 10, sharingFit],
    ['lifestyle', 20, lifestyleFit],
  ];

/**
 * How well two students' housing preferences fit, out of 100. Only the answers on the roommate
 * profile count: never age, gender, religion, origin or anything else about the person.
 */
export function compatibility(a: MatchablePreferences, b: MatchablePreferences): Compatibility {
  const parts = WEIGHTS.map(([key, max, fit]): MatchPart => {
    const share = fit(a, b);
    const points = Math.round(share * max);
    return { key, points, max, level: share >= 0.8 ? 'good' : share > 0 ? 'partial' : 'none' };
  });
  return { score: parts.reduce((sum, part) => sum + part.points, 0), parts };
}

export interface RoommateProfileDto extends MatchablePreferences {
  userId: string;
  /** First name and the first letter of the last name. */
  name: string;
  intro: string;
  areaName: string | null;
  photoUrl: string | null;
  updatedAt: string;
}

export interface MyRoommateProfile extends RoommateProfileDto {
  status: 'ACTIVE' | 'PAUSED';
  hidden: boolean;
  hiddenReason: string | null;
}

export type ConnectionState =
  { status: 'none' } | { status: 'sent' | 'received' | 'connected'; requestId: string };

export interface RoommateMatch extends RoommateProfileDto {
  compatibility: Compatibility;
  connection: ConnectionState;
}

export interface RoommateMatchList {
  items: RoommateMatch[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RoommateRequestItem {
  id: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'ENDED';
  direction: 'sent' | 'received';
  message: string | null;
  createdAt: string;
  respondedAt: string | null;
  other: { userId: string; name: string; photoUrl: string | null };
  /** Shown only once both have accepted. */
  lastMessage: { body: string; mine: boolean; createdAt: string } | null;
}

export interface RoommateRequests {
  received: RoommateRequestItem[];
  sent: RoommateRequestItem[];
  connections: RoommateRequestItem[];
}

export interface RoommateThread {
  request: RoommateRequestItem;
  messages: { id: string; body: string; mine: boolean; createdAt: string }[];
}
