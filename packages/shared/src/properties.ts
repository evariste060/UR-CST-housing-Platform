import { z } from 'zod';
import type { LatLng, PlaceNames } from './geo';

export const roomTypeSchema = z.enum(['SINGLE', 'SHARED', 'STUDIO', 'APARTMENT']);
export type RoomType = z.infer<typeof roomTypeSchema>;

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  SINGLE: 'Single room',
  SHARED: 'Shared room',
  STUDIO: 'Studio',
  APARTMENT: 'Apartment',
};

export const availabilitySchema = z.enum(['AVAILABLE', 'OCCUPIED']);
export type Availability = z.infer<typeof availabilitySchema>;

export type ReviewStatus =
  'DRAFT' | 'PENDING' | 'APPROVED' | 'CHANGES_REQUESTED' | 'REJECTED' | 'REMOVED';

export const layoutSchema = z.enum(['any', 'self', 'shared']);
export type Layout = z.infer<typeof layoutSchema>;

export const roomsSchema = z.enum(['any', '1', '2']);
export type RoomsFilter = z.infer<typeof roomsSchema>;

/** Furnished is optional for landlords, so "yes" and "no" only match listings that say so. */
export const furnishedSchema = z.enum(['any', 'yes', 'no']);
export type FurnishedFilter = z.infer<typeof furnishedSchema>;

export const sortSchema = z.enum(['recommended', 'price-asc', 'price-desc', 'distance']);
export type PropertySort = z.infer<typeof sortSchema>;

/** The ends of the search sliders. A filter at its end means "no limit", so it is never sent. */
export const RENT_SLIDER = { min: 30_000, max: 250_000, step: 5_000 };
export const DISTANCE_SLIDER = { min: 0.5, max: 5, step: 0.5 };

/** The set budgets and distances offered in the filters, in RWF and km. */
export const FILTER_BUDGETS = [50_000, 75_000, 100_000, 150_000];
export const FILTER_DISTANCES = [1, 2, 3];

/** How many listings each filter option would show, keyed by the option's value. */
export interface FilterCounts {
  areas: Record<string, number>;
  budgets: Record<string, number>;
  distances: Record<string, number>;
  types: Record<string, number>;
  layouts: Record<string, number>;
  facilities: Record<string, number>;
  rooms: Record<string, number>;
  availability: Record<string, number>;
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

// Works for query strings, where everything is text, and for JSON bodies.
const flag = z.preprocess((value) => value === 'true' || value === true, z.boolean());

const wholeRwf = (message: string) =>
  z.coerce.number({ error: message }).int(message).min(0, message);

const roomTypes = z.preprocess(
  (value) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value),
  z.array(roomTypeSchema, { error: 'Choose room types from the list.' }).default([]),
);

export const searchFiltersSchema = z.object({
  q: z.string().trim().max(100, 'Use 100 characters or fewer.').default(''),
  minRent: wholeRwf('Enter the minimum rent as a whole number.').optional(),
  maxRent: wholeRwf('Enter the maximum rent as a whole number.').optional(),
  maxDistance: z.coerce
    .number({ error: 'Enter the distance in kilometres.' })
    .positive('Enter the distance in kilometres.')
    .optional(),
  types: roomTypes,
  layout: layoutSchema.default('any'),
  water: flag,
  electricity: flag,
  privateBath: flag,
  security: flag,
  rooms: roomsSchema.default('any'),
  furnished: furnishedSchema.default('any'),
  availableOnly: flag,
});
export type SearchFilters = z.infer<typeof searchFiltersSchema>;

export const EMPTY_FILTERS: SearchFilters = searchFiltersSchema.parse({});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export const propertyQuerySchema = searchFiltersSchema.extend({
  ...paginationSchema.shape,
  /** A sector code, from GET /locations. */
  locationId: z.string().min(1).optional(),
  sort: sortSchema.default('recommended'),
  /** Fetches named listings, for Compare and a guest's Saved list. */
  ids: z
    .preprocess(
      (value) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value),
      z.array(z.string().min(1)).max(MAX_PAGE_SIZE),
    )
    .optional(),
});
export type PropertyQuery = z.infer<typeof propertyQuerySchema>;

export const searchParseSchema = z.object({
  text: z.string().trim().max(200, 'Use 200 characters or fewer.'),
});
export type SearchParseInput = z.infer<typeof searchParseSchema>;

export const REPORT_REASONS = [
  'FAKE_PROPERTY',
  'INCORRECT_PRICE',
  'MISLEADING_IMAGES',
  'ALREADY_OCCUPIED',
  'SUSPICIOUS_LANDLORD',
  'DUPLICATE_LISTING',
  'INCORRECT_INFORMATION',
  'OTHER',
] as const;
export const reportReasonSchema = z.enum(REPORT_REASONS, {
  error: 'Please choose what is wrong.',
});
export type ReportReason = z.infer<typeof reportReasonSchema>;

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  FAKE_PROPERTY: 'Fake property',
  INCORRECT_PRICE: 'Incorrect rental price',
  MISLEADING_IMAGES: 'Misleading property images',
  ALREADY_OCCUPIED: 'Already occupied',
  SUSPICIOUS_LANDLORD: 'Suspicious landlord',
  DUPLICATE_LISTING: 'Duplicate listing',
  INCORRECT_INFORMATION: 'Incorrect property information',
  OTHER: 'Other',
};

export const reportSchema = z.object({
  reason: reportReasonSchema,
  details: z.string().trim().max(1000, 'Use 1,000 characters or fewer.').optional(),
});
export type ReportInput = z.infer<typeof reportSchema>;

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PropertySummary {
  id: string;
  title: string;
  type: RoomType;
  rooms: number;
  area: string;
  landmark: string;
  distanceKm: number;
  rentRwf: number;
  water: boolean;
  electricity: boolean;
  bathroom: 'PRIVATE' | 'SHARED';
  security: boolean;
  selfContained: boolean;
  availability: Availability;
  /** Null when the landlord has not said. */
  furnished: boolean | null;
  coverUrl: string | null;
  /** Every public photo, cover first, for the arrows on a card. */
  photoUrls: string[];
  /** The house's pin, for the map. Null if it has none. */
  coords: LatLng | null;
  /** An administrator checked the landlord's identity. Says nothing about the room itself. */
  landlordChecked: boolean;
}

export interface PropertyPhotoDto {
  id: string;
  url: string;
}

export interface PropertyDetail extends PropertySummary {
  description: string;
  address: string | null;
  reviewStatus: ReviewStatus;
  /** The village, cell, sector and district, all official names. */
  place: PlaceNames;
  /** The house, as the landlord placed it on the map. */
  coords: LatLng;
  photos: PropertyPhotoDto[];
  landlord: {
    name: string;
    /** Each is null when the landlord has turned that contact method off. */
    phone: string | null;
    /** Digits only, as WhatsApp links need them. */
    whatsapp: string | null;
    inApp: boolean;
  };
}

/** A sector that has listings, offered as an area in search. `id` is its official code. */
export interface LocationDto {
  id: string;
  name: string;
  /** From the middle of the sector to campus. */
  distanceKm: number;
}
