import type { Prisma } from '@prisma/client';
import {
  APPLICATION_STATUS_LABELS,
  auditLogQuerySchema,
  OPEN_APPLICATION_STATUSES,
  REPORT_REASON_LABELS,
  VERIFICATION_STATUS_LABELS,
  VIEWING_STATUS_LABELS,
  type AuditLogList,
  type CountRow,
  type HousingAnalytics,
  type LandlordAnalytics,
} from '@urcst/shared';
import { Router } from 'express';
import { prisma } from '../db';
import { PUBLIC_LISTING } from '../lib/propertyDto';
import { requireAuth, requireRole } from '../middleware/auth';
import { parseQuery } from '../middleware/validate';

const LISTING_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending review',
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  REMOVED: 'Removed by admin',
};

const round1 = (value: number | null | undefined) =>
  value === null || value === undefined ? null : Math.round(value * 10) / 10;

function rows(
  groups: { key: string; count: number }[],
  labels: Record<string, string>,
): CountRow[] {
  return groups
    .map(({ key, count }) => ({ key, label: labels[key] ?? key, count }))
    .sort((a, b) => b.count - a.count);
}

/** The first day of each of the last `count` months, oldest first, in UTC. */
function lastMonths(count: number, now = new Date()) {
  return Array.from({ length: count }, (_, index) => {
    const back = count - 1 - index;
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
  });
}

export function adminAnalyticsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/analytics', async (_req, res) => {
    const months = lastMonths(6);
    const since = months[0]!;
    const [
      approved,
      available,
      students,
      landlords,
      checked,
      rent,
      rating,
      byStatus,
      bySector,
      applications,
      viewings,
      reports,
      verifications,
      newStudents,
      newApplications,
      newViewings,
    ] = await Promise.all([
      prisma.property.count({ where: PUBLIC_LISTING }),
      prisma.property.count({ where: { ...PUBLIC_LISTING, availability: 'AVAILABLE' } }),
      prisma.user.count({ where: { role: 'STUDENT' } }),
      prisma.user.count({ where: { role: 'LANDLORD' } }),
      prisma.landlordProfile.count({ where: { verificationStatus: 'VERIFIED' } }),
      prisma.property.aggregate({ where: PUBLIC_LISTING, _avg: { rentRwf: true } }),
      prisma.propertyReview.aggregate({
        where: { status: 'PUBLISHED' },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      prisma.property.groupBy({
        by: ['reviewStatus'],
        where: { deletedAt: null, reviewStatus: { not: 'DRAFT' } },
        _count: { _all: true },
      }),
      prisma.property.groupBy({
        by: ['sectorCode'],
        where: PUBLIC_LISTING,
        _count: { _all: true },
      }),
      prisma.housingApplication.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.viewingAppointment.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.report.groupBy({ by: ['reason'], _count: { _all: true } }),
      prisma.landlordProfile.groupBy({ by: ['verificationStatus'], _count: { _all: true } }),
      prisma.user.findMany({
        where: { role: 'STUDENT', createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      prisma.housingApplication.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      prisma.viewingAppointment.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
    ]);

    const sectors = await prisma.area.findMany({
      where: {
        code: { in: bySector.flatMap(({ sectorCode }) => (sectorCode ? [sectorCode] : [])) },
      },
      select: { code: true, name: true },
    });
    const sectorNames = Object.fromEntries(sectors.map(({ code, name }) => [code, name]));
    const monthKey = (date: Date) => date.toISOString().slice(0, 7);
    const tally = (dates: { createdAt: Date }[]) => {
      const counts = new Map<string, number>();
      for (const { createdAt } of dates) {
        counts.set(monthKey(createdAt), (counts.get(monthKey(createdAt)) ?? 0) + 1);
      }
      return counts;
    };
    const [studentMonths, applicationMonths, viewingMonths] = [
      tally(newStudents),
      tally(newApplications),
      tally(newViewings),
    ];

    const body: HousingAnalytics = {
      totals: {
        approvedListings: approved,
        availableListings: available,
        students,
        landlords,
        landlordsChecked: checked,
        averageRentRwf: rent._avg.rentRwf === null ? null : Math.round(rent._avg.rentRwf),
        averageRating: round1(rating._avg.rating),
        reviews: rating._count._all,
      },
      listingsByStatus: rows(
        byStatus.map((group) => ({ key: group.reviewStatus, count: group._count._all })),
        LISTING_STATUS_LABELS,
      ),
      listingsByArea: rows(
        bySector.map((group) => ({ key: group.sectorCode ?? '-', count: group._count._all })),
        sectorNames,
      ),
      applicationsByStatus: rows(
        applications.map((group) => ({ key: group.status, count: group._count._all })),
        APPLICATION_STATUS_LABELS,
      ),
      viewingsByStatus: rows(
        viewings.map((group) => ({ key: group.status, count: group._count._all })),
        VIEWING_STATUS_LABELS,
      ),
      reportsByReason: rows(
        reports.map((group) => ({ key: group.reason, count: group._count._all })),
        REPORT_REASON_LABELS,
      ),
      verificationsByStatus: rows(
        verifications.map((group) => ({ key: group.verificationStatus, count: group._count._all })),
        VERIFICATION_STATUS_LABELS,
      ),
      monthly: months.map((month) => ({
        month: monthKey(month),
        students: studentMonths.get(monthKey(month)) ?? 0,
        applications: applicationMonths.get(monthKey(month)) ?? 0,
        viewings: viewingMonths.get(monthKey(month)) ?? 0,
      })),
    };
    res.json(body);
  });

  router.get('/audit-log', async (req, res) => {
    const { target, q, page, pageSize } = parseQuery(auditLogQuerySchema, req.query);
    const where: Prisma.ActivityLogWhereInput = {
      ...(target !== 'all' && { targetType: target }),
      ...(q && {
        OR: [
          { text: { contains: q, mode: 'insensitive' } },
          { action: { contains: q, mode: 'insensitive' } },
        ],
      }),
    };
    const [items, total, targets] = await Promise.all([
      prisma.activityLog.findMany({
        where,
        include: { actor: { select: { fullName: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.activityLog.count({ where }),
      prisma.activityLog.findMany({
        distinct: ['targetType'],
        select: { targetType: true },
        orderBy: { targetType: 'asc' },
      }),
    ]);
    const body: AuditLogList = {
      items: items.map((row) => ({
        id: row.id,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        text: row.text,
        actor: row.actor?.fullName ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
      targets: targets.map(({ targetType }) => targetType),
    };
    res.json(body);
  });

  return router;
}

export function landlordAnalyticsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('LANDLORD'));

  router.get('/', async (req, res) => {
    const landlordId = req.user!.id;
    const now = new Date();
    const properties = await prisma.property.findMany({
      where: { landlordId, deletedAt: null, reviewStatus: { not: 'DRAFT' } },
      select: {
        id: true,
        title: true,
        _count: {
          select: { views: true, saves: true, inquiries: true, viewings: true, applications: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
    const ids = properties.map(({ id }) => id);
    const [ratings, upcoming, open] = await Promise.all([
      prisma.propertyReview.groupBy({
        by: ['propertyId'],
        where: { propertyId: { in: ids }, status: 'PUBLISHED' },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      prisma.viewingAppointment.count({
        where: { landlordId, status: 'CONFIRMED', startsAt: { gte: now } },
      }),
      prisma.housingApplication.count({
        where: { property: { landlordId }, status: { in: OPEN_APPLICATION_STATUSES } },
      }),
    ]);
    const byProperty = new Map(ratings.map((row) => [row.propertyId, row]));
    const stats = properties.map(({ id, title, _count }) => ({
      id,
      title,
      views: _count.views,
      saves: _count.saves,
      inquiries: _count.inquiries,
      viewings: _count.viewings,
      applications: _count.applications,
      averageRating: round1(byProperty.get(id)?._avg.rating),
      reviews: byProperty.get(id)?._count._all ?? 0,
    }));
    const sum = (key: 'views' | 'saves' | 'inquiries' | 'viewings' | 'applications') =>
      stats.reduce((total, row) => total + row[key], 0);
    const reviewCount = stats.reduce((total, row) => total + row.reviews, 0);
    const weighted = stats.reduce(
      (total, row) => total + (row.averageRating ?? 0) * row.reviews,
      0,
    );
    const body: LandlordAnalytics = {
      totals: {
        views: sum('views'),
        saves: sum('saves'),
        inquiries: sum('inquiries'),
        viewings: sum('viewings'),
        upcomingViewings: upcoming,
        applications: sum('applications'),
        openApplications: open,
        averageRating: reviewCount ? round1(weighted / reviewCount) : null,
      },
      properties: stats,
    };
    res.json(body);
  });

  return router;
}
