import { z } from 'zod';
import { paginationSchema } from './properties';

export const auditLogQuerySchema = paginationSchema.extend({
  /** A target type such as Property, Report or LandlordVerification. */
  target: z.string().trim().max(40).default('all'),
  q: z.string().trim().max(100).default(''),
});

export interface AuditLogItem {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  text: string;
  actor: string | null;
  createdAt: string;
}

export interface AuditLogList {
  items: AuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
  targets: string[];
}

/** A label and a count, for the simple bar lists on the analytics pages. */
export interface CountRow {
  key: string;
  label: string;
  count: number;
}

export interface HousingAnalytics {
  totals: {
    approvedListings: number;
    availableListings: number;
    students: number;
    landlords: number;
    landlordsChecked: number;
    averageRentRwf: number | null;
    averageRating: number | null;
    reviews: number;
  };
  listingsByStatus: CountRow[];
  listingsByArea: CountRow[];
  viewingsByStatus: CountRow[];
  reportsByReason: CountRow[];
  verificationsByStatus: CountRow[];
  /** New accounts, messages to landlords and viewings in each of the last 6 months. */
  monthly: { month: string; students: number; inquiries: number; viewings: number }[];
}

export interface LandlordPropertyStats {
  id: string;
  title: string;
  views: number;
  saves: number;
  inquiries: number;
  viewings: number;
  averageRating: number | null;
  reviews: number;
}

export interface LandlordAnalytics {
  totals: {
    views: number;
    saves: number;
    inquiries: number;
    viewings: number;
    upcomingViewings: number;
    averageRating: number | null;
  };
  properties: LandlordPropertyStats[];
}
