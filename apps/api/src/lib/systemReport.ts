import type { Prisma } from '@prisma/client';
import {
  academicYearLabel,
  addDays,
  kigaliMoment,
  kigaliParts,
  LIVING_ARRANGEMENT_LABELS,
  RENT_BAND_LABELS,
  RENT_BAND_LIMITS,
  RENTED_ARRANGEMENTS,
  REPORT_LIST_LIMIT,
  REPORT_SECTION_LABELS,
  REPORT_SECTIONS,
  ROOM_TYPE_LABELS,
  SCHOOL_LABELS,
  STUDY_YEAR_LABELS,
  STUDY_YEARS,
  VERIFICATION_STATUS_LABELS,
  VIEWING_STATUS_LABELS,
  type AccountFigures,
  type ContactListRow,
  type HomesSection,
  type LandlordReportRow,
  type ReportRecords,
  type ReportRow,
  type SectorRow,
  type StudyYear,
  type SystemReport,
  type SystemReportQuery,
} from '@urcst/shared';
import { prisma } from '../db';
import { placeLines } from './places';
import { reportTitles } from './reportTitles';
import { PUBLIC_LISTING } from './propertyDto';

/**
 * Builds the platform report from the database. Nothing is estimated: each figure is a count or
 * an average of real records. Where the platform does not record something, the report leaves it
 * out rather than guessing. Where students live and what they study come from what students
 * themselves recorded on their Studies and home page.
 */

export const LISTING_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Waiting for review',
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  REMOVED: 'Removed by admin',
};

type Status = 'ACTIVE' | 'SUSPENDED';

/** The period as moments: from the start of the first Kigali day to the end of the last. */
export function periodOf({ from, to }: { from: string; to: string }) {
  return { start: kigaliMoment(from, '00:00'), end: kigaliMoment(addDays(to, 1), '00:00') };
}

const percent = (part: number, whole: number) =>
  whole === 0 ? null : Math.round((part / whole) * 100);

const sorted = (rows: ReportRow[]) => [...rows].sort((a, b) => b.count - a.count);

function countBy<T>(items: T[], keyOf: (item: T) => string, labels: Record<string, string>) {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1);
  return sorted([...counts].map(([key, count]) => ({ key, label: labels[key] ?? key, count })));
}

/** Each month the period touches (the last 24 at most), as YYYY-MM, with how many dates fall in it. */
function monthly(dates: Date[], from: string, to: string) {
  const months: string[] = [];
  let [year, month] = from.slice(0, 7).split('-').map(Number) as [number, number];
  for (;;) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (key > to.slice(0, 7)) break;
    months.push(key);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  const counts = new Map<string, number>();
  for (const date of dates) {
    const key = kigaliParts(date).date.slice(0, 7);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return months.slice(-24).map((key) => ({ month: key, count: counts.get(key) ?? 0 }));
}

/**
 * Account status at a moment, from the suspend and reactivate entries in the audit log. With no
 * entry before the moment, the account was in the opposite state of the first later change, or
 * (with no changes at all) in the state it is in now.
 */
async function statusesAt(users: { id: string; status: Status }[], moment: Date) {
  const changes = await prisma.activityLog.findMany({
    where: {
      targetType: 'User',
      targetId: { in: users.map(({ id }) => id) },
      action: { in: ['USER_SUSPENDED', 'USER_ACTIVE'] },
    },
    select: { targetId: true, action: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  const byUser = new Map<string, typeof changes>();
  for (const change of changes) {
    byUser.set(change.targetId, [...(byUser.get(change.targetId) ?? []), change]);
  }
  const statusOf = (action: string): Status =>
    action === 'USER_SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
  return new Map(
    users.map(({ id, status }) => {
      const list = byUser.get(id) ?? [];
      const before = list.filter(({ createdAt }) => createdAt < moment).at(-1);
      if (before) return [id, statusOf(before.action)];
      const after = list.find(({ createdAt }) => createdAt >= moment);
      if (after) return [id, statusOf(after.action) === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'];
      return [id, status];
    }),
  );
}

async function accounts(
  role: 'STUDENT' | 'LANDLORD',
  start: Date,
  end: Date,
  only?: Prisma.UserWhereInput,
): Promise<{
  figures: AccountFigures;
  existing: { id: string; status: Status; createdAt: Date }[];
}> {
  const existing = await prisma.user.findMany({
    where: { role, createdAt: { lt: end }, ...only },
    select: { id: true, status: true, createdAt: true },
  });
  const atEnd = await statusesAt(existing, end);
  const suspendedAtEnd = [...atEnd.values()].filter((status) => status === 'SUSPENDED').length;
  const suspendedNow = existing.filter(({ status }) => status === 'SUSPENDED').length;
  return {
    existing,
    figures: {
      registeredInPeriod: existing.filter(({ createdAt }) => createdAt >= start).length,
      totalAtEnd: existing.length,
      activeAtEnd: existing.length - suspendedAtEnd,
      suspendedAtEnd,
      activeNow: existing.length - suspendedNow,
      suspendedNow,
    },
  };
}

/** The academic years (September to August) that overlap the period. */
function academicYearsIn(from: string, to: string) {
  const years: string[] = [];
  for (let year = Number(from.slice(0, 4)) - 1; year <= Number(to.slice(0, 4)); year += 1) {
    if (`${year}-09-01` <= to && `${year + 1}-08-31` >= from) years.push(`${year}-${year + 1}`);
  }
  return years;
}

const median = (sortedValues: number[]) => {
  if (sortedValues.length === 0) return null;
  const middle = Math.floor(sortedValues.length / 2);
  return sortedValues.length % 2
    ? sortedValues[middle]!
    : Math.round((sortedValues[middle - 1]! + sortedValues[middle]!) / 2);
};

const average = (values: number[]) =>
  values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;

export async function buildSystemReport(query: SystemReportQuery): Promise<SystemReport> {
  const { from, to } = query;
  const { start, end } = periodOf(query);
  const inPeriod = { gte: start, lt: end };
  const q = query;

  const neighbourhoods = await prisma.neighbourhood.findMany({
    select: { sector: { select: { code: true, name: true } } },
    orderBy: { sector: { name: 'asc' } },
  });
  const sectors = neighbourhoods.map(({ sector }) => sector);
  const sector =
    query.sector === 'all'
      ? null
      : ((await prisma.area.findFirst({
          where: { code: query.sector, level: 'SECTOR' },
          select: { code: true, name: true },
        })) ?? null);
  // ----- The administrator's choices, as database filters -----
  const homeCode = q.home === 'all' ? null : q.home;
  const homeWhere: Prisma.StudentHomeWhereInput = {
    ...(q.academicYear !== 'all' && { academicYear: q.academicYear }),
    ...(q.studyYear !== 'all' && { studyYear: q.studyYear }),
    ...(q.arrangement === 'RENTED'
      ? { arrangement: { in: RENTED_ARRANGEMENTS } }
      : q.arrangement !== 'all' && { arrangement: q.arrangement }),
    ...(homeCode && { areaCode: { startsWith: homeCode } }),
  };
  const homeFiltered =
    q.academicYear !== 'all' || q.studyYear !== 'all' || q.arrangement !== 'all' || !!homeCode;
  const text = q.q ? { contains: q.q, mode: 'insensitive' as const } : null;
  // A typed place name (sector, cell or village) finds the students who live there and the
  // listings there.
  const placeCodes = text
    ? (
        await prisma.area.findMany({
          where: { level: { in: ['SECTOR', 'CELL', 'VILLAGE'] }, name: text },
          select: { code: true },
          take: 50,
        })
      ).map(({ code }) => code)
    : [];
  const inPlaces = placeCodes.map((code) => ({ areaCode: { startsWith: code } }));
  const listingInPlaces = placeCodes.map((code) => ({ villageCode: { startsWith: code } }));
  const studentWhere: Prisma.UserWhereInput = {
    ...(text && {
      OR: [
        { fullName: text },
        { email: text },
        { programme: text },
        ...(inPlaces.length ? [{ homes: { some: { OR: inPlaces } } }] : []),
      ],
    }),
    ...(q.school !== 'all' && { school: q.school }),
    ...(q.signUp === 'GOOGLE' && { googleId: { not: null } }),
    ...(q.signUp === 'EMAIL' && { googleId: null }),
    ...(q.studentStatus !== 'all' && { status: q.studentStatus }),
    ...(homeFiltered && { homes: { some: homeWhere } }),
  };
  const studentFiltered = Object.keys(studentWhere).length > 0;

  const [low, high] = q.rentBand === 'all' ? [0, 0] : RENT_BAND_LIMITS[q.rentBand];
  const propertyOnly: Prisma.PropertyWhereInput = {
    ...(sector && { sectorCode: sector.code }),
    ...(q.roomType !== 'all' && { type: q.roomType }),
    ...(q.availability !== 'all' && { availability: q.availability }),
    ...(q.rentBand !== 'all' && { rentRwf: { gte: low, lt: high } }),
    ...(q.furnished !== 'all' && { furnished: q.furnished === 'YES' }),
  };
  const propertyFiltered = Object.keys(propertyOnly).length > 0;
  // The landlord's own details chosen (account, identity check), without the typed search.
  const landlordChoices: Prisma.UserWhereInput = {
    ...(q.landlordStatus !== 'all' && { status: q.landlordStatus }),
    ...(q.verification === 'UNVERIFIED'
      ? {
          OR: [
            { landlordProfile: { is: null } },
            { landlordProfile: { verificationStatus: 'UNVERIFIED' } },
          ],
        }
      : q.verification !== 'all' && {
          landlordProfile: { verificationStatus: q.verification },
        }),
  };
  const landlordWhere: Prisma.UserWhereInput = {
    ...(text && {
      AND: [
        {
          OR: [
            { fullName: text },
            { email: text },
            {
              properties: { some: { deletedAt: null, OR: [{ title: text }, ...listingInPlaces] } },
            },
          ],
        },
      ],
    }),
    ...landlordChoices,
  };
  const landlordFiltered = Object.keys(landlordWhere).length > 0;

  // ----- Students -----
  const students = await accounts('STUDENT', start, end, studentWhere);
  const studentIds = students.existing.map(({ id }) => id);
  const byStudent = studentFiltered ? { studentId: { in: studentIds } } : {};
  const byUser = studentFiltered ? { userId: { in: studentIds } } : {};
  // Landlords come first: listings can be narrowed to the chosen landlords.
  const landlords = await accounts('LANDLORD', start, end, {
    ...landlordWhere,
    ...(propertyFiltered && { properties: { some: { ...propertyOnly, deletedAt: null } } }),
  });
  const landlordIds = landlords.existing.map(({ id }) => id);
  const inSector: Prisma.PropertyWhereInput = {
    ...propertyOnly,
    ...(landlordFiltered && { landlordId: { in: landlordIds } }),
  };
  const aboutSector =
    propertyFiltered || landlordFiltered ? { property: inSector } : ({} as Record<string, never>);

  const [
    google,
    withPhone,
    withRoommate,
    contacted,
    booked,
    saved,
    searched,
    roommateAreas,
    withStudies,
    withHome,
  ] = await Promise.all([
    prisma.user.count({ where: { id: { in: studentIds }, googleId: { not: null } } }),
    prisma.user.count({ where: { id: { in: studentIds }, phone: { not: null } } }),
    prisma.roommateProfile.count({ where: { userId: { in: studentIds } } }),
    prisma.inquiry.findMany({
      where: { createdAt: inPeriod, ...aboutSector, ...byStudent },
      distinct: ['studentId'],
      select: { studentId: true },
    }),
    prisma.viewingAppointment.findMany({
      where: { createdAt: inPeriod, ...aboutSector, ...byStudent },
      distinct: ['studentId'],
      select: { studentId: true },
    }),
    prisma.savedProperty.findMany({
      where: { createdAt: inPeriod, ...aboutSector, ...byUser },
      distinct: ['userId'],
      select: { userId: true },
    }),
    prisma.searchHistory.findMany({
      where: { createdAt: inPeriod, user: { role: 'STUDENT' }, ...byUser },
      distinct: ['userId'],
      select: { userId: true },
    }),
    prisma.roommateProfile.findMany({
      where: { userId: { in: studentIds } },
      select: { area: { select: { code: true, name: true } } },
    }),
    prisma.user.count({ where: { id: { in: studentIds }, school: { not: null } } }),
    prisma.user.count({ where: { id: { in: studentIds }, homes: { some: {} } } }),
  ]);
  const studentTotal = students.figures.totalAtEnd;

  // ----- Landlords -----
  const [landlordRows, profiles, verificationEvents] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: landlordIds } },
      select: {
        id: true,
        fullName: true,
        createdAt: true,
        status: true,
        properties: {
          where: { deletedAt: null, reviewStatus: { not: 'DRAFT' }, ...inSector },
          select: {
            id: true,
            reviewStatus: true,
            availability: true,
            hiddenAt: true,
            sector: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.landlordProfile.findMany({
      where: { userId: { in: landlordIds } },
      select: { userId: true, verificationStatus: true },
    }),
    prisma.verificationEvent.findMany({
      where: { verification: { landlordId: { in: landlordIds } }, createdAt: { lt: end } },
      select: { status: true, createdAt: true, verification: { select: { landlordId: true } } },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  const verificationNow = new Map(profiles.map((p) => [p.userId, p.verificationStatus as string]));
  const verificationAtEnd = new Map<string, string>();
  for (const event of verificationEvents) {
    verificationAtEnd.set(event.verification.landlordId, event.status);
  }
  const [inquiriesByProperty, viewingsByProperty] = await Promise.all([
    prisma.inquiry.groupBy({
      by: ['propertyId'],
      where: {
        createdAt: inPeriod,
        property: { landlordId: { in: landlordIds }, ...inSector },
        ...byStudent,
      },
      _count: { _all: true },
    }),
    prisma.viewingAppointment.groupBy({
      by: ['propertyId'],
      where: {
        createdAt: inPeriod,
        property: { landlordId: { in: landlordIds }, ...inSector },
        ...byStudent,
      },
      _count: { _all: true },
    }),
  ]);
  const inquiriesOf = new Map(inquiriesByProperty.map((g) => [g.propertyId, g._count._all]));
  const viewingsOf = new Map(viewingsByProperty.map((g) => [g.propertyId, g._count._all]));

  const landlordTable: LandlordReportRow[] = landlordRows.map((row) => {
    const live = row.properties;
    const approved = live.filter((p) => p.reviewStatus === 'APPROVED' && !p.hiddenAt);
    const sum = (counts: Map<string, number>) =>
      live.reduce((total, { id }) => total + (counts.get(id) ?? 0), 0);
    return {
      id: row.id,
      name: row.fullName,
      registeredAt: row.createdAt.toISOString(),
      status: row.status,
      verification:
        VERIFICATION_STATUS_LABELS[
          (verificationNow.get(row.id) ?? 'UNVERIFIED') as keyof typeof VERIFICATION_STATUS_LABELS
        ],
      sectors: [...new Set(live.flatMap(({ sector: s }) => (s ? [s.name] : [])))].sort(),
      listings: live.length,
      approved: approved.length,
      pending: live.filter((p) => p.reviewStatus === 'PENDING').length,
      notApproved: live.filter((p) =>
        ['CHANGES_REQUESTED', 'REJECTED', 'REMOVED'].includes(p.reviewStatus),
      ).length,
      available: approved.filter((p) => p.availability === 'AVAILABLE').length,
      occupied: approved.filter((p) => p.availability === 'OCCUPIED').length,
      inquiries: sum(inquiriesOf),
      viewings: sum(viewingsOf),
    };
  });

  // ----- Properties -----
  const listed: Prisma.PropertyWhereInput = { reviewStatus: { not: 'DRAFT' }, ...inSector };
  const [submitted, approvedLogs, totalAtEnd, current, published] = await Promise.all([
    prisma.property.count({ where: { ...listed, createdAt: inPeriod } }),
    prisma.activityLog.findMany({
      where: { action: 'LISTING_APPROVED', targetType: 'Property', createdAt: inPeriod },
      distinct: ['targetId'],
      select: { targetId: true },
    }),
    prisma.property.count({
      where: {
        ...listed,
        createdAt: { lt: end },
        OR: [{ deletedAt: null }, { deletedAt: { gte: end } }],
      },
    }),
    prisma.property.findMany({
      where: { ...listed, deletedAt: null },
      select: { reviewStatus: true, hiddenAt: true },
    }),
    prisma.property.findMany({
      where: { ...PUBLIC_LISTING, ...inSector },
      select: {
        availability: true,
        type: true,
        furnished: true,
        rentRwf: true,
        sectorCode: true,
      },
    }),
  ]);
  const approvedInPeriod =
    propertyFiltered || landlordFiltered
      ? await prisma.property.count({
          where: { id: { in: approvedLogs.map(({ targetId }) => targetId) }, ...inSector },
        })
      : approvedLogs.length;
  const rents = published.map(({ rentRwf }) => rentRwf).sort((a, b) => a - b);
  const band = (rent: number) =>
    rent < 50000 ? 'A' : rent < 100000 ? 'B' : rent < 150000 ? 'C' : 'D';
  const rentBands = (['A', 'B', 'C', 'D'] as const).map((key) => ({
    key,
    label: RENT_BAND_LABELS[key],
    count: published.filter(({ rentRwf }) => band(rentRwf) === key).length,
  }));

  // Demand by area: messages and viewing requests about listings in each sector.
  const [inquiryAreas, viewingAreas] = await Promise.all([
    prisma.inquiry.findMany({
      where: { createdAt: inPeriod, ...aboutSector, ...byStudent },
      select: { property: { select: { sectorCode: true } } },
    }),
    prisma.viewingAppointment.findMany({
      where: { createdAt: inPeriod, ...aboutSector, ...byStudent },
      select: { property: { select: { sectorCode: true } } },
    }),
  ]);
  const demand = new Map<string, number>();
  for (const { property } of [...inquiryAreas, ...viewingAreas]) {
    if (property.sectorCode) {
      demand.set(property.sectorCode, (demand.get(property.sectorCode) ?? 0) + 1);
    }
  }
  const sectorCodes = new Set([
    ...(sector ? [sector.code] : sectors.map(({ code }) => code)),
    ...published.flatMap(({ sectorCode }) => (sectorCode ? [sectorCode] : [])),
    ...demand.keys(),
  ]);
  const sectorNames = new Map(
    (
      await prisma.area.findMany({
        where: { code: { in: [...sectorCodes] } },
        select: { code: true, name: true },
      })
    ).map(({ code, name }) => [code, name]),
  );
  const bySector: SectorRow[] = [...sectorCodes]
    .map((code) => {
      const here = published.filter(({ sectorCode }) => sectorCode === code);
      const total = here.reduce((sum, { rentRwf }) => sum + rentRwf, 0);
      return {
        code,
        name: sectorNames.get(code) ?? code,
        approved: here.length,
        available: here.filter(({ availability }) => availability === 'AVAILABLE').length,
        occupied: here.filter(({ availability }) => availability === 'OCCUPIED').length,
        averageRentRwf: here.length ? Math.round(total / here.length) : null,
        demand: demand.get(code) ?? 0,
      };
    })
    .sort((a, b) => b.demand - a.demand || b.approved - a.approved || a.name.localeCompare(b.name));

  // ----- Contacts and viewings -----
  const [inquiries, answered, viewings, saves, searches] = await Promise.all([
    prisma.inquiry.count({ where: { createdAt: inPeriod, ...aboutSector, ...byStudent } }),
    prisma.inquiry.count({
      where: { createdAt: inPeriod, status: 'HANDLED', ...aboutSector, ...byStudent },
    }),
    prisma.viewingAppointment.findMany({
      where: { createdAt: inPeriod, ...aboutSector, ...byStudent },
      select: { status: true },
    }),
    prisma.savedProperty.count({ where: { createdAt: inPeriod, ...aboutSector, ...byUser } }),
    prisma.searchHistory.count({
      where: { createdAt: inPeriod, user: { role: 'STUDENT' }, ...byUser },
    }),
  ]);

  // ----- Where students live -----
  const homes = await buildHomes(q, homeWhere, studentWhere, sector?.code ?? null, studentIds);

  // ----- The records behind the figures -----
  const records = await buildRecords({
    studentIds,
    homeWhere,
    years: q.academicYear === 'all' ? academicYearsIn(from, to) : [q.academicYear],
    sectorCode: sector?.code ?? null,
    inPeriod,
    // Listings are matched on their own details, not on when their landlord joined.
    listed: {
      reviewStatus: { not: 'DRAFT' },
      deletedAt: null,
      ...propertyOnly,
      ...(Object.keys(landlordChoices).length > 0 && { landlord: landlordChoices }),
    },
    // A typed title or place narrows the listings themselves too.
    listingText: text
      ? [{ title: text }, ...listingInPlaces, { landlord: { fullName: text } }]
      : null,
    aboutSector,
    byStudent,
  });

  // ----- The choices, in words -----
  const choices = await describeChoices(q, sector);
  const homeName =
    q.home === 'all'
      ? null
      : ((await prisma.area.findUnique({ where: { code: q.home }, select: { name: true } }))
          ?.name ?? null);
  const titles = reportTitles(q, sector?.name ?? null, homeName);
  const completed = viewings.filter(({ status }) => status === 'COMPLETED').length;
  const accepted = viewings.filter(({ status }) =>
    ['CONFIRMED', 'COMPLETED', 'NO_SHOW'].includes(status),
  ).length;

  const report: SystemReport = {
    from,
    to,
    sector,
    generatedAt: new Date().toISOString(),
    sections: q.sections,
    choices,
    titles,
    homes,
    records,
    students: {
      accounts: students.figures,
      signUpMethod: [
        { key: 'GOOGLE', label: 'Signed up with Google', count: google },
        { key: 'EMAIL', label: 'Signed up with email and password', count: studentTotal - google },
      ],
      profile: [
        { key: 'PHONE', label: 'Gave a phone number', count: withPhone },
        { key: 'STUDIES', label: 'Said what they study', count: withStudies },
        { key: 'HOME', label: 'Recorded where they live', count: withHome },
        { key: 'ROOMMATE', label: 'Made a roommate profile', count: withRoommate },
      ],
      activity: [
        { key: 'CONTACTED', label: 'Sent a message to a landlord', count: contacted.length },
        { key: 'VIEWING', label: 'Booked a viewing', count: booked.length },
        { key: 'SAVED', label: 'Saved a property', count: saved.length },
        { key: 'SEARCHED', label: 'Saved a search', count: searched.length },
      ],
      preferredAreas: countBy(
        roommateAreas,
        ({ area }) => area?.name ?? 'Anywhere near campus',
        {},
      ),
      monthly: monthly(
        students.existing.filter(({ createdAt }) => createdAt >= start).map((s) => s.createdAt),
        from,
        to,
      ),
    },
    landlords: {
      accounts: landlords.figures,
      verificationNow: countBy(
        landlordIds,
        (id) => verificationNow.get(id) ?? 'UNVERIFIED',
        VERIFICATION_STATUS_LABELS,
      ),
      verificationAtEnd: countBy(
        landlordIds,
        (id) => verificationAtEnd.get(id) ?? 'UNVERIFIED',
        VERIFICATION_STATUS_LABELS,
      ),
      withListings: landlordTable.filter(({ listings }) => listings > 0).length,
      landlords: landlordTable,
      monthly: monthly(
        landlords.existing.filter(({ createdAt }) => createdAt >= start).map((l) => l.createdAt),
        from,
        to,
      ),
    },
    properties: {
      submittedInPeriod: submitted,
      approvedInPeriod,
      totalAtEnd,
      byStatus: countBy(current, ({ reviewStatus }) => reviewStatus, LISTING_STATUS_LABELS),
      published: published.length,
      available: published.filter(({ availability }) => availability === 'AVAILABLE').length,
      occupied: published.filter(({ availability }) => availability === 'OCCUPIED').length,
      hidden: current.filter(
        ({ reviewStatus, hiddenAt }) => reviewStatus === 'APPROVED' && hiddenAt,
      ).length,
      byType: countBy(published, ({ type }) => type ?? 'NONE', {
        ...ROOM_TYPE_LABELS,
        NONE: 'Not given',
      }),
      furnished: countBy(
        published,
        ({ furnished }) => (furnished === null ? 'UNKNOWN' : furnished ? 'YES' : 'NO'),
        { YES: 'Furnished', NO: 'Not furnished', UNKNOWN: 'Landlord did not say' },
      ),
      rent: {
        minimum: rents[0] ?? null,
        average: average(rents),
        median: median(rents),
        maximum: rents.at(-1) ?? null,
      },
      rentBands,
      bySector,
    },
    activity: {
      inquiries,
      inquiriesAnswered: answered,
      studentsWhoContacted: contacted.length,
      viewings: viewings.length,
      viewingsByStatus: countBy(viewings, ({ status }) => status, VIEWING_STATUS_LABELS),
      completionRate: percent(completed, viewings.length),
      acceptanceRate: percent(accepted, viewings.length),
      saves,
      searches,
    },
    findings: [],
    recommendations: [],
    sectors,
  };
  return { ...report, ...conclusions(report) };
}

/** The students, listings and contacts that match the choices, newest or A to Z, 500 at most. */
async function buildRecords({
  studentIds,
  homeWhere,
  years,
  sectorCode,
  inPeriod,
  listed,
  listingText,
  aboutSector,
  byStudent,
}: {
  studentIds: string[];
  homeWhere: Prisma.StudentHomeWhereInput;
  years: string[];
  sectorCode: string | null;
  inPeriod: { gte: Date; lt: Date };
  listed: Prisma.PropertyWhereInput;
  listingText: Prisma.PropertyWhereInput[] | null;
  aboutSector: { property?: Prisma.PropertyWhereInput };
  byStudent: { studentId?: { in: string[] } };
}): Promise<ReportRecords> {
  const limit = REPORT_LIST_LIMIT;
  const listingWhere: Prisma.PropertyWhereInput = {
    ...listed,
    ...(listingText && { AND: [{ OR: listingText }] }),
  };
  const contactWhere = { createdAt: inPeriod, ...aboutSector, ...byStudent };
  const [students, listings, listingTotal, inquiries, viewings, inquiryTotal, viewingTotal] =
    await Promise.all([
      prisma.user.findMany({
        where: { id: { in: studentIds } },
        select: {
          id: true,
          fullName: true,
          email: true,
          status: true,
          createdAt: true,
          school: true,
          programme: true,
          homes: {
            where: {
              ...homeWhere,
              academicYear: { in: years },
              ...(sectorCode && { AND: [{ areaCode: { startsWith: sectorCode } }] }),
            },
            orderBy: { academicYear: 'desc' },
            take: 1,
          },
          _count: {
            select: {
              inquiries: { where: { createdAt: inPeriod } },
              studentViewings: { where: { createdAt: inPeriod } },
            },
          },
        },
        orderBy: { fullName: 'asc' },
        take: limit,
      }),
      prisma.property.findMany({
        where: listingWhere,
        select: {
          id: true,
          title: true,
          type: true,
          rentRwf: true,
          availability: true,
          reviewStatus: true,
          hiddenAt: true,
          villageCode: true,
          landlord: { select: { fullName: true } },
          _count: {
            select: {
              inquiries: { where: { createdAt: inPeriod, ...byStudent } },
              viewings: { where: { createdAt: inPeriod, ...byStudent } },
            },
          },
        },
        orderBy: { title: 'asc' },
        take: limit,
      }),
      prisma.property.count({ where: listingWhere }),
      prisma.inquiry.findMany({
        where: contactWhere,
        select: {
          createdAt: true,
          status: true,
          student: { select: { fullName: true } },
          property: { select: { title: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      prisma.viewingAppointment.findMany({
        where: contactWhere,
        select: {
          createdAt: true,
          status: true,
          student: { select: { fullName: true } },
          property: { select: { title: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      prisma.inquiry.count({ where: contactWhere }),
      prisma.viewingAppointment.count({ where: contactWhere }),
    ]);
  const places = await placeLines([
    ...students.flatMap(({ homes }) => homes.map(({ areaCode }) => areaCode)),
    ...listings.flatMap(({ villageCode }) => (villageCode ? [villageCode] : [])),
  ]);
  const contacts: ContactListRow[] = [
    ...inquiries.map((row) => ({
      at: row.createdAt.toISOString(),
      kind: 'Message' as const,
      student: row.student.fullName,
      listing: row.property.title,
      status: row.status === 'HANDLED' ? 'Answered' : 'Waiting for a reply',
    })),
    ...viewings.map((row) => ({
      at: row.createdAt.toISOString(),
      kind: 'Viewing' as const,
      student: row.student.fullName,
      listing: row.property.title,
      status: VIEWING_STATUS_LABELS[row.status],
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
  return {
    students: students.map((row) => {
      const home = row.homes[0];
      return {
        id: row.id,
        name: row.fullName,
        email: row.email,
        status: row.status,
        registeredAt: row.createdAt.toISOString(),
        school: row.school ? SCHOOL_LABELS[row.school] : 'Not given',
        programme: row.programme,
        studyYear: home ? STUDY_YEAR_LABELS[home.studyYear] : null,
        academicYear: home ? academicYearLabel(home.academicYear) : null,
        place: home ? (places.get(home.areaCode) ?? home.areaCode) : null,
        arrangement: home ? LIVING_ARRANGEMENT_LABELS[home.arrangement] : null,
        rentRwf: home?.rentRwf ?? null,
        inquiries: row._count.inquiries,
        viewings: row._count.studentViewings,
      };
    }),
    studentTotal: studentIds.length,
    listings: listings.map((row) => ({
      id: row.id,
      title: row.title,
      landlord: row.landlord.fullName,
      place: row.villageCode ? (places.get(row.villageCode) ?? null) : null,
      roomType: row.type ? ROOM_TYPE_LABELS[row.type] : 'Not given',
      rentRwf: row.rentRwf,
      availability: row.availability === 'AVAILABLE' ? 'Available' : 'Occupied',
      reviewStatus:
        row.reviewStatus === 'APPROVED' && row.hiddenAt
          ? 'Hidden while a claim is checked'
          : (LISTING_STATUS_LABELS[row.reviewStatus] ?? row.reviewStatus),
      inquiries: row._count.inquiries,
      viewings: row._count.viewings,
    })),
    listingTotal,
    contacts,
    contactTotal: inquiryTotal + viewingTotal,
  };
}

/** What students recorded about where they live, narrowed by the administrator's choices. */
async function buildHomes(
  q: SystemReportQuery,
  homeWhere: Prisma.StudentHomeWhereInput,
  studentWhere: Prisma.UserWhereInput,
  sectorCode: string | null,
  studentIds: string[],
): Promise<HomesSection> {
  // Without a chosen academic year, the homes of every academic year that overlaps the period.
  const years = q.academicYear === 'all' ? academicYearsIn(q.from, q.to) : [q.academicYear];
  // The student's own filters, without the home ones (those are applied to the homes directly).
  const userWhere: Prisma.UserWhereInput = { ...studentWhere };
  delete userWhere.homes;
  const rows = await prisma.studentHome.findMany({
    where: {
      ...homeWhere,
      academicYear: { in: years },
      ...(sectorCode && { AND: [{ areaCode: { startsWith: sectorCode } }] }),
      user: { role: 'STUDENT', ...userWhere },
    },
    select: {
      academicYear: true,
      studyYear: true,
      areaCode: true,
      arrangement: true,
      rentRwf: true,
      foundOnPlatform: true,
      userId: true,
      user: { select: { fullName: true, school: true, programme: true } },
    },
  });
  const places = await placeLines(rows.map(({ areaCode }) => areaCode));
  const partCodes = [
    ...new Set(rows.flatMap(({ areaCode }) => [areaCode.slice(0, 4), areaCode.slice(0, 6)])),
  ];
  const partNames = new Map(
    (
      await prisma.area.findMany({
        where: { code: { in: partCodes } },
        select: { code: true, name: true },
      })
    ).map(({ code, name }) => [code, name]),
  );
  const nameOf = (code: string) => partNames.get(code) ?? code;
  const cellLabel = (code: string) => `${nameOf(code)} (${nameOf(code.slice(0, 4))})`;

  const cells = new Map<string, Record<StudyYear, number>>();
  for (const row of rows) {
    const cell = row.areaCode.slice(0, 6);
    const counts =
      cells.get(cell) ??
      (Object.fromEntries(STUDY_YEARS.map((year) => [year, 0])) as Record<StudyYear, number>);
    counts[row.studyYear] += 1;
    cells.set(cell, counts);
  }
  const rents = rows.flatMap(({ rentRwf }) => (rentRwf === null ? [] : [rentRwf]));
  rents.sort((a, b) => a - b);

  const list = rows
    .map((row) => ({
      name: row.user.fullName,
      school: row.user.school ? SCHOOL_LABELS[row.user.school] : 'Not given',
      programme: row.user.programme,
      academicYear: academicYearLabel(row.academicYear),
      studyYear: STUDY_YEAR_LABELS[row.studyYear],
      place: places.get(row.areaCode) ?? row.areaCode,
      arrangement: LIVING_ARRANGEMENT_LABELS[row.arrangement],
      rentRwf: row.rentRwf,
      foundOnPlatform: row.foundOnPlatform,
    }))
    .sort((a, b) => a.place.localeCompare(b.place) || a.name.localeCompare(b.name))
    .slice(0, 500);

  return {
    records: rows.length,
    students: new Set(rows.map(({ userId }) => userId)).size,
    byStudyYear: STUDY_YEARS.map((year) => ({
      key: year,
      label: STUDY_YEAR_LABELS[year],
      count: rows.filter(({ studyYear }) => studyYear === year).length,
    })).filter(({ count }) => count > 0),
    bySchool: countBy(rows, ({ user }) => user.school ?? 'NONE', {
      ...SCHOOL_LABELS,
      NONE: 'Not given',
    }),
    byArrangement: countBy(rows, ({ arrangement }) => arrangement, LIVING_ARRANGEMENT_LABELS),
    bySector: countBy(rows, ({ areaCode }) => areaCode.slice(0, 4), {}).map((row) => ({
      ...row,
      label: nameOf(row.key),
    })),
    byCell: countBy(rows, ({ areaCode }) => areaCode.slice(0, 6), {})
      .slice(0, 15)
      .map((row) => ({ ...row, label: cellLabel(row.key) })),
    cellByYear: [...cells]
      .map(([cell, counts]) => ({
        cell: nameOf(cell),
        sector: nameOf(cell.slice(0, 4)),
        counts,
        total: Object.values(counts).reduce((sum, count) => sum + count, 0),
      }))
      .sort((a, b) => b.total - a.total || a.cell.localeCompare(b.cell)),
    foundOnPlatform: rows.filter(({ foundOnPlatform }) => foundOnPlatform).length,
    rent: { average: average(rents), median: median(rents), given: rents.length },
    withStudies: await prisma.user.count({
      where: { id: { in: studentIds }, school: { not: null } },
    }),
    list,
  };
}

/** Every choice that narrows the report, in words. */
async function describeChoices(
  q: SystemReportQuery,
  sector: { code: string; name: string } | null,
): Promise<SystemReport['choices']> {
  const choices: SystemReport['choices'] = [];
  const add = (label: string, value: string) => choices.push({ label, value });
  if (q.sections.length < REPORT_SECTIONS.length) {
    add('Sections', q.sections.map((key) => REPORT_SECTION_LABELS[key]).join(', '));
  }
  if (q.q) add('Search', `“${q.q}”`);
  if (sector) add('Neighbourhood', sector.name);
  if (q.school !== 'all') add('School', SCHOOL_LABELS[q.school]);
  if (q.studyYear !== 'all') add('Year of study', STUDY_YEAR_LABELS[q.studyYear]);
  if (q.academicYear !== 'all') add('Academic year', academicYearLabel(q.academicYear));
  if (q.home !== 'all') {
    add('Where they live', (await placeLines([q.home])).get(q.home) ?? q.home);
  }
  if (q.arrangement !== 'all') {
    add(
      'How they live',
      q.arrangement === 'RENTED'
        ? 'Rented (alone or shared)'
        : LIVING_ARRANGEMENT_LABELS[q.arrangement],
    );
  }
  if (q.signUp !== 'all')
    add('Signed up with', q.signUp === 'GOOGLE' ? 'Google' : 'Email and password');
  if (q.studentStatus !== 'all') {
    add('Student accounts', q.studentStatus === 'ACTIVE' ? 'Active now' : 'Suspended now');
  }
  if (q.roomType !== 'all') add('Room type', ROOM_TYPE_LABELS[q.roomType]);
  if (q.availability !== 'all') {
    add('Availability', q.availability === 'AVAILABLE' ? 'Available' : 'Occupied');
  }
  if (q.rentBand !== 'all') add('Rent', RENT_BAND_LABELS[q.rentBand]);
  if (q.furnished !== 'all')
    add('Furnished', q.furnished === 'YES' ? 'Furnished' : 'Not furnished');
  if (q.verification !== 'all') add('Identity check', VERIFICATION_STATUS_LABELS[q.verification]);
  if (q.landlordStatus !== 'all') {
    add('Landlord accounts', q.landlordStatus === 'ACTIVE' ? 'Active now' : 'Suspended now');
  }
  return choices;
}

const n = (value: number) => value.toLocaleString('en-GB');
const plural = (count: number, one: string, many: string) =>
  `${n(count)} ${count === 1 ? one : many}`;

/** Plain sentences worked out from the figures, for the summary and the PDF. */
export function conclusions(report: SystemReport) {
  const { students, landlords, properties: p, activity: a } = report;
  const findings: string[] = [];
  const recommendations: string[] = [];

  findings.push(
    `${plural(students.accounts.registeredInPeriod, 'student', 'students')} and ${plural(landlords.accounts.registeredInPeriod, 'landlord', 'landlords')} joined during the period. By its end the platform had ${plural(students.accounts.totalAtEnd, 'student', 'students')} and ${plural(landlords.accounts.totalAtEnd, 'landlord', 'landlords')}.`,
  );
  if (p.published > 0) {
    findings.push(
      `${plural(p.published, 'listing is', 'listings are')} approved and visible to students; ${n(p.available)} of them (${percent(p.available, p.published)}%) are available now.`,
    );
  } else {
    findings.push('No listings are approved and visible to students yet.');
  }
  if (p.rent.average !== null) {
    findings.push(
      `Approved rooms cost from ${n(p.rent.minimum!)} to ${n(p.rent.maximum!)} RWF a month; the middle price is ${n(p.rent.median!)} RWF.`,
    );
  }
  if (a.inquiries > 0) {
    findings.push(
      `Students sent ${plural(a.inquiries, 'message', 'messages')} to landlords; ${n(a.inquiriesAnswered)} (${percent(a.inquiriesAnswered, a.inquiries)}%) were answered.`,
    );
  } else {
    findings.push('No messages to landlords were sent during the period.');
  }
  if (a.viewings > 0) {
    findings.push(
      `${plural(a.viewings, 'viewing was', 'viewings were')} booked; ${a.acceptanceRate}% were accepted by the landlord and ${a.completionRate}% took place.`,
    );
  } else {
    findings.push('No viewings were booked during the period.');
  }
  const busiest = p.bySector.find(({ demand }) => demand > 0);
  if (busiest) {
    findings.push(
      `Most student interest was in ${busiest.name}: ${plural(busiest.demand, 'message or viewing request', 'messages and viewing requests')}, with ${plural(busiest.available, 'listing', 'listings')} available there now.`,
    );
  }
  const { homes } = report;
  if (homes.records > 0) {
    const top = homes.byCell[0]!;
    findings.push(
      `${plural(homes.students, 'student', 'students')} recorded where they live; the most common place is ${top.label} with ${plural(top.count, 'student', 'students')}. ${n(homes.foundOnPlatform)} found their home through this platform.`,
    );
  }
  const verified = landlords.verificationNow.find(({ key }) => key === 'VERIFIED')?.count ?? 0;
  findings.push(
    `${n(verified)} of ${plural(landlords.accounts.totalAtEnd, 'landlord has', 'landlords have')} an identity checked by an administrator.`,
  );

  const pending = p.byStatus.find(({ key }) => key === 'PENDING')?.count ?? 0;
  if (pending > 0) {
    recommendations.push(
      `Review the ${plural(pending, 'listing', 'listings')} waiting for approval so students can see ${pending === 1 ? 'it' : 'them'}.`,
    );
  }
  for (const area of p.bySector.filter(({ demand, available }) => demand > 0 && available === 0)) {
    recommendations.push(
      `Encourage landlords to list rooms in ${area.name}: students asked about it ${plural(area.demand, 'time', 'times')} but no room there is available.`,
    );
  }
  const unanswered = a.inquiries - a.inquiriesAnswered;
  if (unanswered > 0) {
    recommendations.push(
      `Remind landlords to answer the ${plural(unanswered, 'message', 'messages')} still waiting for a reply.`,
    );
  }
  const unchecked = landlords.landlords.filter(
    ({ listings, verification }) =>
      listings > 0 && verification !== VERIFICATION_STATUS_LABELS.VERIFIED,
  ).length;
  if (unchecked > 0) {
    recommendations.push(
      `Ask the ${plural(unchecked, 'landlord', 'landlords')} with listings but no identity check to complete one.`,
    );
  }
  if (p.hidden > 0) {
    recommendations.push(
      `Finish investigating the ${plural(p.hidden, 'listing', 'listings')} hidden while a report is checked.`,
    );
  }
  if (students.accounts.registeredInPeriod === 0) {
    recommendations.push(
      'Promote the platform to UR-CST students: nobody new signed up in this period.',
    );
  }
  if (students.accounts.totalAtEnd > 0 && homes.withStudies * 2 < students.accounts.totalAtEnd) {
    recommendations.push(
      'Ask students to fill in their Studies and home page, so reports can show where each year group lives.',
    );
  }
  if (recommendations.length === 0) {
    recommendations.push('No follow-up is needed from these figures.');
  }
  return { findings, recommendations };
}
