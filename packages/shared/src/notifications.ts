import { z } from 'zod';
import { emailSchema, fullNameSchema } from './auth';
import { paginationSchema } from './properties';

export const notificationQuerySchema = paginationSchema;

/** What a notification is about. The web picks its icon from this. */
export type NotificationType =
  | 'INQUIRY_RECEIVED'
  | 'INQUIRY_REPLIED'
  | 'LISTING_SUBMITTED'
  | 'LISTING_TO_REVIEW'
  | 'LISTING_APPROVED'
  | 'LISTING_CHANGES_REQUESTED'
  | 'LISTING_REJECTED'
  | 'LISTING_REMOVED'
  | 'LISTING_HIDDEN'
  | 'LISTING_RESTORED'
  | 'AVAILABILITY_CHANGED'
  | 'NEW_LISTING'
  | 'MATCHING_LISTING'
  | 'REPORT_RECEIVED'
  | 'REPORT_UPDATED'
  | 'CONTENT_REPORTED'
  | 'SUPPORT_RECEIVED'
  | 'SUPPORT_REPLIED'
  | 'VIEWING_REQUESTED'
  | 'VIEWING_CONFIRMED'
  | 'VIEWING_REJECTED'
  | 'VIEWING_RESCHEDULE'
  | 'VIEWING_CANCELLED'
  | 'VIEWING_REMINDER'
  | 'VIEWING_UPDATED'
  | 'APPLICATION_RECEIVED'
  | 'APPLICATION_UPDATED'
  | 'APPLICATION_DECISION'
  | 'ROOMMATE_REQUEST'
  | 'ROOMMATE_ACCEPTED'
  | 'ROOMMATE_MESSAGE'
  | 'VERIFICATION_SUBMITTED'
  | 'VERIFICATION_UPDATED'
  | 'REVIEW_RECEIVED';

/** Groups of notifications a person can turn on or off, in the app and by email. */
export const NOTIFICATION_CATEGORIES = [
  'MESSAGES',
  'VIEWINGS',
  'APPLICATIONS',
  'ROOMMATES',
  'SAVED',
  'LISTINGS',
  'VERIFICATION',
  'REPORTS',
  'REVIEWS',
  'SUPPORT',
  'GENERAL',
] as const;
export const notificationCategorySchema = z.enum(NOTIFICATION_CATEGORIES);
export type NotificationCategory = z.infer<typeof notificationCategorySchema>;

export const NOTIFICATION_CATEGORY_OF: Record<NotificationType, NotificationCategory> = {
  INQUIRY_RECEIVED: 'MESSAGES',
  INQUIRY_REPLIED: 'MESSAGES',
  LISTING_SUBMITTED: 'LISTINGS',
  LISTING_TO_REVIEW: 'LISTINGS',
  LISTING_APPROVED: 'LISTINGS',
  LISTING_CHANGES_REQUESTED: 'LISTINGS',
  LISTING_REJECTED: 'LISTINGS',
  LISTING_REMOVED: 'LISTINGS',
  LISTING_HIDDEN: 'LISTINGS',
  LISTING_RESTORED: 'LISTINGS',
  AVAILABILITY_CHANGED: 'SAVED',
  NEW_LISTING: 'SAVED',
  MATCHING_LISTING: 'SAVED',
  REPORT_RECEIVED: 'REPORTS',
  REPORT_UPDATED: 'REPORTS',
  CONTENT_REPORTED: 'REPORTS',
  SUPPORT_RECEIVED: 'SUPPORT',
  SUPPORT_REPLIED: 'SUPPORT',
  VIEWING_REQUESTED: 'VIEWINGS',
  VIEWING_CONFIRMED: 'VIEWINGS',
  VIEWING_REJECTED: 'VIEWINGS',
  VIEWING_RESCHEDULE: 'VIEWINGS',
  VIEWING_CANCELLED: 'VIEWINGS',
  VIEWING_REMINDER: 'VIEWINGS',
  VIEWING_UPDATED: 'VIEWINGS',
  APPLICATION_RECEIVED: 'APPLICATIONS',
  APPLICATION_UPDATED: 'APPLICATIONS',
  APPLICATION_DECISION: 'APPLICATIONS',
  ROOMMATE_REQUEST: 'ROOMMATES',
  ROOMMATE_ACCEPTED: 'ROOMMATES',
  ROOMMATE_MESSAGE: 'ROOMMATES',
  VERIFICATION_SUBMITTED: 'VERIFICATION',
  VERIFICATION_UPDATED: 'VERIFICATION',
  REVIEW_RECEIVED: 'REVIEWS',
};

export function categoryOf(type: string): NotificationCategory {
  return NOTIFICATION_CATEGORY_OF[type as NotificationType] ?? 'GENERAL';
}

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  MESSAGES: 'Messages about listings',
  VIEWINGS: 'House viewings',
  APPLICATIONS: 'Housing applications',
  ROOMMATES: 'Roommate requests and messages',
  SAVED: 'Saved properties and search alerts',
  LISTINGS: 'Listing review decisions',
  VERIFICATION: 'Landlord identity checks',
  REPORTS: 'Reports',
  REVIEWS: 'Reviews',
  SUPPORT: 'Help and support',
  GENERAL: 'Other updates',
};

/** The categories each role can receive, in the order the settings show them. */
export const ROLE_NOTIFICATION_CATEGORIES: Record<
  'STUDENT' | 'LANDLORD' | 'ADMIN',
  NotificationCategory[]
> = {
  STUDENT: ['VIEWINGS', 'APPLICATIONS', 'ROOMMATES', 'SAVED', 'MESSAGES', 'REPORTS', 'SUPPORT'],
  LANDLORD: [
    'VIEWINGS',
    'APPLICATIONS',
    'MESSAGES',
    'LISTINGS',
    'VERIFICATION',
    'REVIEWS',
    'SUPPORT',
  ],
  ADMIN: ['LISTINGS', 'VERIFICATION', 'REPORTS', 'SUPPORT'],
};

export interface NotificationPreferenceItem {
  category: NotificationCategory;
  inApp: boolean;
  email: boolean;
}

export interface NotificationPreferences {
  /** The account-wide email switch. When off, no category is emailed. */
  emailNotifications: boolean;
  items: NotificationPreferenceItem[];
}

export const notificationPreferenceSchema = z.object({
  category: notificationCategorySchema,
  inApp: z.boolean(),
  email: z.boolean(),
});
export type NotificationPreferenceInput = z.infer<typeof notificationPreferenceSchema>;

export interface NotificationItem {
  id: string;
  type: NotificationType | (string & {});
  category: NotificationCategory;
  text: string;
  /** A page in the web app, e.g. /properties/abc. */
  link: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationList {
  items: NotificationItem[];
  total: number;
  page: number;
  pageSize: number;
  unreadCount: number;
}

export interface UnreadCount {
  unreadCount: number;
}

export const SUPPORT_TOPICS = ['SEARCH', 'ACCOUNT', 'LISTING', 'PROBLEM'] as const;
export const supportTopicSchema = z.enum(SUPPORT_TOPICS, { error: 'Please choose a topic.' });
export type SupportTopic = z.infer<typeof supportTopicSchema>;

export const SUPPORT_TOPIC_LABELS: Record<SupportTopic, string> = {
  SEARCH: 'Searching for rooms',
  ACCOUNT: 'My account',
  LISTING: 'Publishing a property',
  PROBLEM: 'Report a problem',
};

export const supportMessageSchema = z.object({
  name: fullNameSchema.pipe(z.string().max(120, 'Use 120 characters or fewer.')),
  email: emailSchema,
  topic: supportTopicSchema,
  message: z
    .string({ error: 'Please write your message.' })
    .trim()
    .min(1, 'Please write your message.')
    .min(10, 'Please write at least 10 characters so we can understand the problem.')
    .max(2000, 'Use 2,000 characters or fewer.'),
});
export type SupportMessageInput = z.infer<typeof supportMessageSchema>;
