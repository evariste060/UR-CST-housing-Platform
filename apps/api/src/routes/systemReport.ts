import type { Prisma } from '@prisma/client';
import {
  registerQuerySchema,
  systemReportQuerySchema,
  VERIFICATION_STATUS_LABELS,
  VIEWING_STATUS_LABELS,
  type LandlordRecord,
  type LandlordRegister,
  type StudentRecord,
  type StudentRegister,
} from '@urcst/shared';
import { Router, type Request } from 'express';
import { prisma } from '../db';
import { placeLines } from '../lib/places';
import { AppError } from '../lib/errors';
import { logAction } from '../lib/audit';
import { listPdf } from '../lib/reportListExport';
import { reportPdf } from '../lib/reportExport';
import { buildSystemReport, LISTING_STATUS_LABELS } from '../lib/systemReport';
import { requireAuth, requireRole } from '../middleware/auth';
import { parseQuery } from '../middleware/validate';

const verificationLabel = (status: string | undefined) =>
  VERIFICATION_STATUS_LABELS[(status ?? 'UNVERIFIED') as keyof typeof VERIFICATION_STATUS_LABELS];

const notFound = () => new AppError(404, 'NOT_FOUND', 'This account no longer exists.');

/** Who the register search finds: name or email, and the account status chosen. */
function registerWhere(role: 'STUDENT' | 'LANDLORD', q: string, status: string) {
  return {
    role,
    ...(status !== 'all' && { status: status as 'ACTIVE' | 'SUSPENDED' }),
    ...(q && {
      OR: [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ],
    }),
  } satisfies Prisma.UserWhereInput;
}

/** The status changes and other logged events about one account, newest first. */
async function historyOf(userId: string, propertyIds: string[] = []) {
  const rows = await prisma.activityLog.findMany({
    where: {
      OR: [
        { targetType: 'User', targetId: userId },
        ...(propertyIds.length ? [{ targetType: 'Property', targetId: { in: propertyIds } }] : []),
      ],
    },
    select: { text: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return rows.map(({ text, createdAt }) => ({ at: createdAt.toISOString(), text }));
}

/** A reference printed on the export and kept in the audit log, such as URCST-HR-20261215-4F2A. */
function referenceNumber(now = new Date()) {
  const day = now.toISOString().slice(0, 10).replace(/-/g, '');
  const code = Math.random().toString(16).slice(2, 6).toUpperCase().padEnd(4, '0');
  return `URCST-HR-${day}-${code}`;
}

export function systemReportRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/', async (req, res) => {
    res.json(await buildSystemReport(parseQuery(systemReportQuerySchema, req.query)));
  });

  async function exportReport(req: Request, kind: 'PDF') {
    const query = parseQuery(systemReportQuerySchema, req.query);
    const report = await buildSystemReport(query);
    const reference = referenceNumber();
    await logAction(
      prisma,
      req.user!,
      'REPORT_EXPORTED',
      'Report',
      reference,
      `exported the platform report ${reference} (${kind}${query.list ? `, ${query.list} list` : ''}, ${query.from} to ${query.to})`,
    );
    return { report, reference, list: query.list };
  }

  router.get('/export.pdf', async (req, res) => {
    const { report, reference, list } = await exportReport(req, 'PDF');
    // A list download holds the logo, the title with the choices, and the table only.
    const user = req.user!;
    const file = list
      ? await listPdf(report, list, reference, {
          name: user.fullName,
          email: user.email,
          role: 'Administrator',
        })
      : await reportPdf(report, reference);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${reference}.pdf"`);
    res.send(file);
  });

  // ----- Registers -----

  router.get('/students', async (req, res) => {
    const { q, status, page, pageSize } = parseQuery(registerQuerySchema, req.query);
    const where = registerWhere('STUDENT', q, status);
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          school: true,
          programme: true,
          createdAt: true,
          status: true,
          googleId: true,
          _count: { select: { inquiries: true, studentViewings: true, saved: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.user.count({ where }),
    ]);
    const body: StudentRegister = {
      items: rows.map((row) => ({
        id: row.id,
        name: row.fullName,
        email: row.email,
        phone: row.phone,
        school: row.school,
        programme: row.programme,
        registeredAt: row.createdAt.toISOString(),
        status: row.status,
        google: row.googleId !== null,
        inquiries: row._count.inquiries,
        viewings: row._count.studentViewings,
        saved: row._count.saved,
      })),
      total,
      page,
      pageSize,
    };
    res.json(body);
  });

  async function landlordCounts(ids: string[]) {
    const groups = await prisma.property.groupBy({
      by: ['landlordId', 'reviewStatus', 'availability'],
      where: { landlordId: { in: ids }, deletedAt: null, reviewStatus: { not: 'DRAFT' } },
      _count: { _all: true },
    });
    const counts = new Map<string, { listings: number; approved: number; available: number }>();
    for (const group of groups) {
      const entry = counts.get(group.landlordId) ?? { listings: 0, approved: 0, available: 0 };
      entry.listings += group._count._all;
      if (group.reviewStatus === 'APPROVED') {
        entry.approved += group._count._all;
        if (group.availability === 'AVAILABLE') entry.available += group._count._all;
      }
      counts.set(group.landlordId, entry);
    }
    return (id: string) => counts.get(id) ?? { listings: 0, approved: 0, available: 0 };
  }

  const landlordSelect = {
    id: true,
    fullName: true,
    email: true,
    phone: true,
    createdAt: true,
    status: true,
    landlordProfile: { select: { verificationStatus: true } },
  } satisfies Prisma.UserSelect;

  router.get('/landlords', async (req, res) => {
    const { q, status, page, pageSize } = parseQuery(registerQuerySchema, req.query);
    const where = registerWhere('LANDLORD', q, status);
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: landlordSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.user.count({ where }),
    ]);
    const countsOf = await landlordCounts(rows.map(({ id }) => id));
    const body: LandlordRegister = {
      items: rows.map((row) => ({
        id: row.id,
        name: row.fullName,
        email: row.email,
        phone: row.phone,
        registeredAt: row.createdAt.toISOString(),
        status: row.status,
        verification: verificationLabel(row.landlordProfile?.verificationStatus),
        ...countsOf(row.id),
      })),
      total,
      page,
      pageSize,
    };
    res.json(body);
  });

  // ----- Individual records -----

  router.get('/students/:id', async (req, res) => {
    const row = await prisma.user.findFirst({
      where: { id: String(req.params.id), role: 'STUDENT' },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        createdAt: true,
        status: true,
        googleId: true,
        school: true,
        programme: true,
        homes: { orderBy: { academicYear: 'desc' } },
        roommateProfile: { select: { userId: true } },
        _count: { select: { saved: true } },
        inquiries: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            property: { select: { title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
        studentViewings: {
          select: { id: true, status: true, startsAt: true, property: { select: { title: true } } },
          orderBy: { startsAt: 'desc' },
          take: 50,
        },
      },
    });
    if (!row) throw notFound();
    const [inquiries, viewings, places] = await Promise.all([
      prisma.inquiry.count({ where: { studentId: row.id } }),
      prisma.viewingAppointment.count({ where: { studentId: row.id } }),
      placeLines(row.homes.map(({ areaCode }) => areaCode)),
    ]);
    const body: StudentRecord = {
      id: row.id,
      name: row.fullName,
      email: row.email,
      phone: row.phone,
      school: row.school,
      programme: row.programme,
      registeredAt: row.createdAt.toISOString(),
      status: row.status,
      google: row.googleId !== null,
      inquiries,
      viewings,
      saved: row._count.saved,
      roommateProfile: row.roommateProfile !== null,
      homes: row.homes.map((home) => ({
        academicYear: home.academicYear,
        studyYear: home.studyYear,
        place: places.get(home.areaCode) ?? home.areaCode,
        arrangement: home.arrangement,
        rentRwf: home.rentRwf,
        foundOnPlatform: home.foundOnPlatform,
      })),
      inquiryList: row.inquiries.map((inquiry) => ({
        id: inquiry.id,
        property: inquiry.property.title,
        status: inquiry.status === 'HANDLED' ? 'Answered' : 'Waiting for a reply',
        at: inquiry.createdAt.toISOString(),
      })),
      viewingList: row.studentViewings.map((viewing) => ({
        id: viewing.id,
        property: viewing.property.title,
        status: VIEWING_STATUS_LABELS[viewing.status],
        startsAt: viewing.startsAt.toISOString(),
      })),
      history: await historyOf(row.id),
    };
    res.json(body);
  });

  router.get('/landlords/:id', async (req, res) => {
    const row = await prisma.user.findFirst({
      where: { id: String(req.params.id), role: 'LANDLORD' },
      select: {
        ...landlordSelect,
        properties: {
          where: { deletedAt: null, reviewStatus: { not: 'DRAFT' } },
          select: {
            id: true,
            title: true,
            reviewStatus: true,
            availability: true,
            rentRwf: true,
            sector: { select: { name: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!row) throw notFound();
    const ids = row.properties.map(({ id }) => id);
    const [inquiries, viewings, checks, countsOf] = await Promise.all([
      prisma.inquiry.count({ where: { property: { landlordId: row.id } } }),
      prisma.viewingAppointment.count({ where: { landlordId: row.id } }),
      prisma.verificationEvent.findMany({
        where: { verification: { landlordId: row.id } },
        select: { status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      landlordCounts([row.id]),
    ]);
    const history = [
      ...(await historyOf(row.id, ids)),
      ...checks.map(({ status, createdAt }) => ({
        at: createdAt.toISOString(),
        text: `Identity check: ${verificationLabel(status)}`,
      })),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 50);
    const body: LandlordRecord = {
      id: row.id,
      name: row.fullName,
      email: row.email,
      phone: row.phone,
      registeredAt: row.createdAt.toISOString(),
      status: row.status,
      verification: verificationLabel(row.landlordProfile?.verificationStatus),
      ...countsOf(row.id),
      listingList: row.properties.map((property) => ({
        id: property.id,
        title: property.title,
        reviewStatus: LISTING_STATUS_LABELS[property.reviewStatus] ?? property.reviewStatus,
        availability: property.availability === 'AVAILABLE' ? 'Available' : 'Occupied',
        sector: property.sector?.name ?? null,
        rentRwf: property.rentRwf,
      })),
      inquiries,
      viewings,
      history,
    };
    res.json(body);
  });

  return router;
}
