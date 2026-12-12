import { z } from 'zod';
import { paginationSchema } from './properties';

export const VERIFICATION_STATUSES = [
  'UNVERIFIED',
  'PENDING',
  'UNDER_REVIEW',
  'VERIFIED',
  'REJECTED',
  'INFO_REQUIRED',
  'SUSPENDED',
] as const;
export const verificationStatusSchema = z.enum(VERIFICATION_STATUSES);
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;

/**
 * Never "verified" on its own: the check confirms who the landlord is, not the room or whether
 * it is free today.
 */
export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  UNVERIFIED: 'Not checked yet',
  PENDING: 'Waiting for an administrator',
  UNDER_REVIEW: 'Being checked',
  VERIFIED: 'Identity checked',
  REJECTED: 'Not approved',
  INFO_REQUIRED: 'More information needed',
  SUSPENDED: 'Check suspended',
};

export const LANDLORD_CHECKED_LABEL = 'Identity checked by admin';
export const LANDLORD_CHECKED_NOTE =
  "An administrator checked this landlord's identity documents. This does not confirm the condition of the room or that it is free today.";

export const ID_TYPES = ['NATIONAL_ID', 'PASSPORT', 'REFUGEE_ID'] as const;
export type IdDocumentType = (typeof ID_TYPES)[number];
export const ID_TYPE_LABELS: Record<IdDocumentType, string> = {
  NATIONAL_ID: 'National ID',
  PASSPORT: 'Passport',
  REFUGEE_ID: 'Refugee ID',
};

export const PROPERTY_ROLES = ['OWNER', 'MANAGER', 'AGENT'] as const;
export type PropertyRole = (typeof PROPERTY_ROLES)[number];
export const PROPERTY_ROLE_LABELS: Record<PropertyRole, string> = {
  OWNER: 'I own the property',
  MANAGER: 'I manage it for the owner',
  AGENT: 'I am an agent for the owner',
};

export const DOCUMENT_KINDS = ['IDENTITY', 'OWNERSHIP', 'AUTHORIZATION', 'OTHER'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  IDENTITY: 'Identity document',
  OWNERSHIP: 'Proof of ownership',
  AUTHORIZATION: "Owner's permission letter",
  OTHER: 'Other supporting document',
};

/** PDF, JPG or PNG, up to 5 MB each, up to 5 per submission. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENTS = 5;

export const verificationRequestSchema = z.object({
  legalName: z
    .string({ error: 'Please enter your full legal name.' })
    .trim()
    .min(3, 'Please enter your full legal name as it appears on your ID.')
    .max(120, 'Use 120 characters or fewer.'),
  idType: z.enum(ID_TYPES, { error: 'Please choose your ID type.' }),
  idNumber: z
    .string({ error: 'Please enter your ID number.' })
    .trim()
    .regex(/^[A-Za-z0-9 -]{5,30}$/, 'Enter the ID number using letters, numbers and spaces only.'),
  propertyRole: z.enum(PROPERTY_ROLES, {
    error: 'Please say how you are connected to the property.',
  }),
  notes: z.string().trim().max(1000, 'Use 1,000 characters or fewer.').optional(),
  /** One kind per uploaded file, in the same order. Sent as JSON text with the files. */
  kinds: z.array(z.enum(DOCUMENT_KINDS)).max(MAX_DOCUMENTS),
});
export type VerificationRequestInput = z.infer<typeof verificationRequestSchema>;

const decisionNote = (message: string) =>
  z.string({ error: message }).trim().min(1, message).max(1000, 'Use 1,000 characters or fewer.');

export const verificationDecisionSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('UNDER_REVIEW') }),
  z.object({
    decision: z.literal('VERIFIED'),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({ decision: z.literal('REJECTED'), note: decisionNote('Please give a reason.') }),
  z.object({
    decision: z.literal('INFO_REQUIRED'),
    note: decisionNote('Please say what the landlord should add.'),
  }),
  z.object({ decision: z.literal('SUSPENDED'), note: decisionNote('Please give a reason.') }),
]);
export type VerificationDecisionInput = z.infer<typeof verificationDecisionSchema>;

/** What an administrator may decide from each status. */
export const VERIFICATION_DECISIONS: Record<VerificationStatus, VerificationStatus[]> = {
  UNVERIFIED: [],
  PENDING: ['UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'INFO_REQUIRED'],
  UNDER_REVIEW: ['VERIFIED', 'REJECTED', 'INFO_REQUIRED'],
  INFO_REQUIRED: ['REJECTED'],
  VERIFIED: ['SUSPENDED'],
  REJECTED: [],
  SUSPENDED: ['VERIFIED'],
};

export const adminVerificationQuerySchema = paginationSchema.extend({
  status: z.enum(['open', 'VERIFIED', 'REJECTED', 'SUSPENDED', 'all']).default('open'),
});
export type AdminVerificationFilter = z.infer<typeof adminVerificationQuerySchema>['status'];

export interface VerificationDocumentDto {
  id: string;
  kind: DocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface VerificationHistoryItem {
  status: VerificationStatus;
  note: string | null;
  by: 'LANDLORD' | 'ADMIN';
  createdAt: string;
}

export interface VerificationRequestDto {
  id: string;
  status: VerificationStatus;
  legalName: string;
  idType: IdDocumentType;
  /** Shown in full to administrators only. The landlord sees the last 4 characters. */
  idNumber: string;
  propertyRole: PropertyRole;
  notes: string | null;
  adminNote: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  documents: VerificationDocumentDto[];
  history: VerificationHistoryItem[];
}

export interface LandlordVerificationState {
  /** The status shown on the landlord's listings. */
  status: VerificationStatus;
  current: VerificationRequestDto | null;
  /** Earlier submissions, newest first. */
  previous: {
    id: string;
    status: VerificationStatus;
    submittedAt: string;
    adminNote: string | null;
  }[];
  /** The landlord can send a new request or add documents now. */
  canSubmit: boolean;
}

export interface AdminVerificationItem extends VerificationRequestDto {
  landlord: { id: string; name: string; email: string; phone: string | null; listings: number };
}

export interface AdminVerificationList {
  items: AdminVerificationItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<AdminVerificationFilter, number>;
}
