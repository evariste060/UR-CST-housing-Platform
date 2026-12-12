import type { Prisma } from '@prisma/client';
import type { PlaceNames, PropertyDetail, PropertySummary, Role } from '@urcst/shared';

/** The only listings students and guests may ever see. */
export const PUBLIC_LISTING = {
  reviewStatus: 'APPROVED',
  deletedAt: null,
  // Hidden by an administrator while a report is investigated.
  hiddenAt: null,
} satisfies Prisma.PropertyWhereInput;

/** A photo added in the wizard stays hidden until the listing is submitted. */
const PUBLIC_PHOTOS = { pendingAdd: false };

/** Village, then cell, sector and district. */
const PLACE_INCLUDE = {
  include: { parent: { include: { parent: { include: { parent: true } } } } },
} satisfies Prisma.AreaDefaultArgs;

const LANDLORD_CHECK = {
  select: { landlordProfile: { select: { verificationStatus: true } } },
} satisfies Prisma.UserDefaultArgs;

export const SUMMARY_INCLUDE = {
  sector: true,
  photos: {
    where: PUBLIC_PHOTOS,
    orderBy: [{ isCover: 'desc' }, { position: 'asc' }],
  },
  landlord: LANDLORD_CHECK,
} satisfies Prisma.PropertyInclude;

export const DETAIL_INCLUDE = {
  sector: true,
  village: PLACE_INCLUDE,
  photos: { where: PUBLIC_PHOTOS, orderBy: [{ isCover: 'desc' }, { position: 'asc' }] },
  landlord: { include: { landlordProfile: true } },
} satisfies Prisma.PropertyInclude;

type SummaryRow = Prisma.PropertyGetPayload<{ include: typeof SUMMARY_INCLUDE }>;
type DetailRow = Prisma.PropertyGetPayload<{ include: typeof DETAIL_INCLUDE }>;

/** Only a draft that was never submitted lacks these, and such a draft is never shown. */
function submitted<T extends SummaryRow>(row: T) {
  const { type, sector, distanceKm } = row;
  if (!type || !sector || !distanceKm) throw new Error(`Listing ${row.id} is not complete.`);
  return { type, sector, distanceKm };
}

export function toSummary(row: SummaryRow): PropertySummary {
  const { type, sector, distanceKm } = submitted(row);

  return {
    id: row.id,
    title: row.title,
    type,
    rooms: row.rooms,
    area: sector.name,
    landmark: row.landmark,
    distanceKm: distanceKm.toNumber(),
    rentRwf: row.rentRwf,
    water: row.water,
    electricity: row.electricity,
    bathroom: row.bathroom,
    security: row.security,
    selfContained: row.selfContained,
    availability: row.availability,
    furnished: row.furnished,
    coverUrl: row.photos[0]?.url ?? null,
    photoUrls: row.photos.map(({ url }) => url),
    coords:
      row.latitude === null || row.longitude === null
        ? null
        : { lat: row.latitude, lng: row.longitude },
    landlordChecked: row.landlord.landlordProfile?.verificationStatus === 'VERIFIED',
  };
}

/** WhatsApp links need the country code and digits only. */
function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('0') ? `250${digits.slice(1)}` : digits;
}

function place(row: DetailRow): PlaceNames {
  const village = row.village;
  const cell = village?.parent;
  const sector = cell?.parent;
  const district = sector?.parent;
  if (
    !village ||
    !cell ||
    !sector ||
    !district ||
    row.latitude === null ||
    row.longitude === null
  ) {
    throw new Error(`Listing ${row.id} has no place.`);
  }
  return { village: village.name, cell: cell.name, sector: sector.name, district: district.name };
}

export function toDetail(row: DetailRow): PropertyDetail {
  const { landlord } = row;
  const profile = landlord.landlordProfile;

  return {
    ...toSummary(row),
    description: row.description,
    address: row.address,
    reviewStatus: row.reviewStatus,
    place: place(row),
    coords: { lat: row.latitude as number, lng: row.longitude as number },
    photos: row.photos.map(({ id, url }) => ({ id, url })),
    landlord: {
      name: landlord.fullName,
      phone: profile?.allowPhone ? landlord.phone : null,
      whatsapp: profile?.allowWhatsapp && landlord.phone ? whatsappNumber(landlord.phone) : null,
      inApp: profile?.allowInApp ?? false,
    },
  };
}

interface Viewer {
  id: string;
  role: Role;
}

/** The public see approved listings. An owner or administrator can see any of theirs. */
export function canView(
  row: {
    reviewStatus: string;
    deletedAt: Date | null;
    hiddenAt: Date | null;
    landlordId: string;
    villageCode: string | null;
  },
  viewer: Viewer | null,
) {
  // The wizard shows a draft to its owner. It has nothing to show here yet.
  if (row.villageCode === null) return false;
  if (row.reviewStatus === 'APPROVED' && row.deletedAt === null && row.hiddenAt === null) {
    return true;
  }
  if (viewer?.role === 'ADMIN') return true;
  return row.deletedAt === null && viewer?.role === 'LANDLORD' && viewer.id === row.landlordId;
}
