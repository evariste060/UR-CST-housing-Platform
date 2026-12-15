import type { Prisma } from '@prisma/client';
import {
  addDays,
  kigaliMoment,
  kigaliParts,
  ROOM_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
  VIEWING_STATUS_LABELS,
  type AccountFigures,
  type LandlordReportRow,
  type ReportRow,
  type SectorRow,
  type SystemReport,
  type SystemReportQuery,
} from '@urcst/shared';
import { prisma } from '../db';
import { PUBLIC_LISTING } from './propertyDto';

/**
 * Builds the platform report from the database. Nothing is estimated: each figure is a count or
 * an average of real records. Where the platform does not record something (such as where a
 * student lives), the report leaves it out rather than guessing.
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

export async function buildSystemReport(query: SystemReportQuery): Promise<SystemReport> {
  const { from, to } = query;
  const { start, end } = periodOf(query);
  const inPeriod = { gte: start, lt: end };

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
  const inSector: Prisma.PropertyWhereInput = sector ? { sectorCode: sector.code } : {};
  const aboutSector = sector ? { property: { sectorCode: sector.code } } : {};

  // ----- Students -----
  const students = await accounts('STUDENT', start, end);
  const studentIds = students.existing.map(({ id }) => id);
  const [google, withPhone, withRoommate, contacted, booked, saved, searched, roommateAreas] =
    await Promise.all([
      prisma.user.count({ where: { id: { in: studentIds }, googleId: { not: null } } }),
      prisma.user.count({ where: { id: { in: studentIds }, phone: { not: null } } }),
      prisma.roommateProfile.count({ where: { userId: { in: studentIds } } }),
      prisma.inquiry.findMany({
        where: { createdAt: inPeriod, ...aboutSector },
        distinct: ['studentId'],
        select: { studentId: true },
      }),
      prisma.viewingAppointment.findMany({
        where: { createdAt: inPeriod, ...aboutSector },
        distinct: ['studentId'],
        select: { studentId: true },
      }),
      prisma.savedProperty.findMany({
        where: { createdAt: inPeriod, ...aboutSector },
        distinct: ['userId'],
        select: { userId: true },
      }),
      prisma.searchHistory.findMany({
        where: { createdAt: inPeriod, user: { role: 'STUDENT' } },
        distinct: ['userId'],
        select: { userId: true },
      }),
      prisma.roommateProfile.findMany({
        where: { userId: { in: studentIds } },
        select: { area: { select: { code: true, name: true } } },
      }),
    ]);
  const studentTotal = students.figures.totalAtEnd;

  // ----- Landlords -----
  const landlords = await accounts(
    'LANDLORD',
    start,
    end,
    sector ? { properties: { some: { sectorCode: sector.code, deletedAt: null } } } : undefined,
  );
  const landlordIds = landlords.existing.map(({ id }) => id);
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
      where: { createdAt: inPeriod, property: { landlordId: { in: landlordIds }, ...inSector } },
      _count: { _all: true },
    }),
    prisma.viewingAppointment.groupBy({
      by: ['propertyId'],
      where: { createdAt: inPeriod, property: { landlordId: { in: landlordIds }, ...inSector } },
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
  const approvedInPeriod = sector
    ? await prisma.property.count({
        where: { id: { in: approvedLogs.map(({ targetId }) => targetId) }, ...inSector },
      })
    : approvedLogs.length;
  const rents = published.map(({ rentRwf }) => rentRwf).sort((a, b) => a - b);
  const middle = Math.floor(rents.length / 2);
  const median =
    rents.length === 0
      ? null
      : rents.length % 2
        ? rents[middle]!
        : Math.round((rents[middle - 1]! + rents[middle]!) / 2);
  const band = (rent: number) =>
    rent < 50000 ? 'A' : rent < 100000 ? 'B' : rent < 150000 ? 'C' : 'D';
  const bandLabels = {
    A: 'Under 50,000 RWF',
    B: '50,000 – 99,999 RWF',
    C: '100,000 – 149,999 RWF',
    D: '150,000 RWF or more',
  };
  const rentBands = (['A', 'B', 'C', 'D'] as const).map((key) => ({
    key,
    label: bandLabels[key],
    count: published.filter(({ rentRwf }) => band(rentRwf) === key).length,
  }));

  // Demand by area: messages and viewing requests about listings in each sector.
  const [inquiryAreas, viewingAreas] = await Promise.all([
    prisma.inquiry.findMany({
      where: { createdAt: inPeriod, ...aboutSector },
      select: { property: { select: { sectorCode: true } } },
    }),
    prisma.viewingAppointment.findMany({
      where: { createdAt: inPeriod, ...aboutSector },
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
    prisma.inquiry.count({ where: { createdAt: inPeriod, ...aboutSector } }),
    prisma.inquiry.count({ where: { createdAt: inPeriod, status: 'HANDLED', ...aboutSector } }),
    prisma.viewingAppointment.findMany({
      where: { createdAt: inPeriod, ...aboutSector },
      select: { status: true },
    }),
    prisma.savedProperty.count({ where: { createdAt: inPeriod, ...aboutSector } }),
    prisma.searchHistory.count({ where: { createdAt: inPeriod, user: { role: 'STUDENT' } } }),
  ]);
  const completed = viewings.filter(({ status }) => status === 'COMPLETED').length;
  const accepted = viewings.filter(({ status }) =>
    ['CONFIRMED', 'COMPLETED', 'NO_SHOW'].includes(status),
  ).length;

  const report: SystemReport = {
    from,
    to,
    sector,
    generatedAt: new Date().toISOString(),
    students: {
      accounts: students.figures,
      signUpMethod: [
        { key: 'GOOGLE', label: 'Signed up with Google', count: google },
        { key: 'EMAIL', label: 'Signed up with email and password', count: studentTotal - google },
      ],
      profile: [
        { key: 'PHONE', label: 'Gave a phone number', count: withPhone },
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
        average: rents.length
          ? Math.round(rents.reduce((sum, rent) => sum + rent, 0) / rents.length)
          : null,
        median,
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
  if (recommendations.length === 0) {
    recommendations.push('No follow-up is needed from these figures.');
  }
  return { findings, recommendations };
}
