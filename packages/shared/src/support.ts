import { z } from 'zod';
import { type SupportTopic } from './notifications';
import { paginationSchema, type Paginated } from './properties';

export const SUPPORT_STATUSES = ['NEW', 'IN_PROGRESS', 'RESOLVED'] as const;
export const supportStatusSchema = z.enum(SUPPORT_STATUSES, {
  error: 'Please choose a status.',
});
export type SupportStatus = z.infer<typeof supportStatusSchema>;

export const SUPPORT_STATUS_LABELS: Record<SupportStatus, string> = {
  NEW: 'New',
  IN_PROGRESS: 'In progress',
  RESOLVED: 'Resolved',
};

export const adminSupportQuerySchema = paginationSchema.extend({
  status: supportStatusSchema.default('NEW'),
  q: z.string().trim().max(100, 'Use 100 characters or fewer.').default(''),
});
export type AdminSupportQuery = z.infer<typeof adminSupportQuerySchema>;

export const supportReplySchema = z.object({
  message: z
    .string({ error: 'Please write your reply.' })
    .trim()
    .min(1, 'Please write your reply.')
    .max(2000, 'Use 2,000 characters or fewer.'),
});
export type SupportReplyInput = z.infer<typeof supportReplySchema>;

export const supportStatusInputSchema = z.object({ status: supportStatusSchema });
export type SupportStatusInput = z.infer<typeof supportStatusInputSchema>;

export interface SupportReplyDto {
  id: string;
  body: string;
  admin: string;
  createdAt: string;
}

export interface AdminSupportMessage {
  id: string;
  name: string;
  email: string;
  topic: SupportTopic;
  message: string;
  status: SupportStatus;
  /** Whether the sender was signed in, and as what. Guests can write too. */
  account: { id: string; role: 'STUDENT' | 'LANDLORD' | 'ADMIN' } | null;
  replyCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSupportDetail extends AdminSupportMessage {
  replies: SupportReplyDto[];
}

export interface AdminSupportList extends Paginated<AdminSupportMessage> {
  counts: Record<SupportStatus, number>;
}
