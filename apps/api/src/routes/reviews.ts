import type { Prisma, ReviewBasis } from '@prisma/client';
import {
  adminReviewQuerySchema,
  contentReportSchema,
  paginationSchema,
  REVIEW_CATEGORIES,
  reviewListQuerySchema,
  reviewModerationSchema,
  reviewSchema,
  type AdminReviewItem,
  type AdminReviewList,
  type ContentReportInput,
  type LandlordReview,
  type MyReview,
  type Paginated,
  type PropertyReviewsResponse,
  type ReviewCategory,
  type ReviewEligibility,
  type ReviewInput,
  type ReviewItem,
  type ReviewModerationInput,
  type ReviewSummary,
} from '@urcst/shared';
import { Router, type Request } from 'express';
import { prisma } from '../db';
import { logAction } from '../lib/audit';
import { AppError, isUniqueViolation } from '../lib/errors';
import { notifyAdmins, notifyUsers } from '../lib/notify';
import { PUBLIC_LISTING } from '../lib/propertyDto';
import { currentUser, requireAuth, requireRole } from '../middleware/auth';
import { parseQuery, validate } from '../middleware/validate';

/** "Aline Kamanzi" becomes "Aline K.", so a review never shows a full name. */
export function shortName(fullName: string) {
  const [first = '', ...rest] = fullName
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0]!.toUpperCase()}.` : first;
}

const REVIEW_INCLUDE = {
  student: { select: { fullName: true } },
} satisfies Prisma.PropertyReviewInclude;

type ReviewRow = Prisma.PropertyReviewGetPayload<{ include: typeof REVIEW_INCLUDE }>;

function categoriesOf(row: Record<ReviewCategory, number | null>) {
  return Object.fromEntries(
    REVIEW_CATEGORIES.flatMap((key) => (row[key] === null ? [] : [[key, row[key]]])),
  ) as Partial<Record<ReviewCategory, number>>;
}

function toItem(row: ReviewRow, viewerId?: string): ReviewItem {
  return {
    id: row.id,
    rating: row.rating,
    categories: categoriesOf(row),
    body: row.body,
    basis: row.basis,
    author: shortName(row.student.fullName),
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    mine: row.studentId === viewerId,
  };
}

const round1 = (value: number | null | undefined) =>
  value === null || value === undefined ? null : Math.round(value * 10) / 10;

export async function reviewSummary(propertyId: string): Promise<ReviewSummary> {
  const where = { propertyId, status: 'PUBLISHED' } as const;
  const [aggregate, grouped] = await Promise.all([
    prisma.propertyReview.aggregate({
      where,
      _avg: {
        rating: true,
        condition: true,
        cleanliness: true,
        communication: true,
        accuracy: true,
        water: true,
        electricity: true,
        living: true,
      },
      _count: { _all: true },
    }),
    prisma.propertyReview.groupBy({ by: ['rating'], where, _count: { _all: true } }),
  ]);
  const distribution = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
  for (const group of grouped) {
    distribution[String(group.rating) as keyof typeof distribution] = group._count._all;
  }
  const categories: Partial<Record<ReviewCategory, number>> = {};
  for (const key of REVIEW_CATEGORIES) {
    const value = round1(aggregate._avg[key]);
    if (value !== null) categories[key] = value;
  }
  return {
    average: round1(aggregate._avg.rating),
    count: aggregate._count._all,
    distribution,
    categories,
  };
}

/** Tenants were accepted for the room; visitors went to a viewing the landlord marked completed. */
async function basisFor(studentId: string, propertyId: string): Promise<ReviewBasis | null> {
  const [tenancy, visit] = await Promise.all([
    prisma.housingApplication.findFirst({
      where: { studentId, propertyId, status: { in: ['ACCEPTED', 'MOVED_IN'] } },
      select: { id: true },
    }),
    prisma.viewingAppointment.findFirst({
      where: { studentId, propertyId, status: 'COMPLETED' },
      select: { id: true },
    }),
  ]);
  if (tenancy) return 'TENANT';
  return visit ? 'VISITOR' : null;
}

const NOT_ELIGIBLE =
  'Only students who rented this room, or went to a viewing the landlord marked as completed, can review it.';

const listingNotFound = () =>
  new AppError(404, 'LISTING_NOT_FOUND', 'This listing is not available.');
const reviewNotFound = () =>
  new AppError(404, 'REVIEW_NOT_FOUND', 'This review could not be found.');

function ratings(input: ReviewInput) {
  return {
    rating: input.rating,
    ...Object.fromEntries(REVIEW_CATEGORIES.map((key) => [key, input[key] ?? null])),
    body: input.body,
  } as { rating: number; body: string } & Record<ReviewCategory, number | null>;
}

// ----- On a listing -----

export function propertyReviewsRouter() {
  const router = Router();

  async function publicListing(id: string) {
    const listing = await prisma.property.findFirst({
      where: { id, ...PUBLIC_LISTING },
      select: { id: true, title: true, landlordId: true },
    });
    if (!listing) throw listingNotFound();
    return listing;
  }

  router.get('/:id/reviews', async (req, res) => {
    const { sort, page, pageSize } = parseQuery(reviewListQuerySchema, req.query);
    const listing = await publicListing(req.params.id as string);
    const viewer = await currentUser(req, res);
    const where = { propertyId: listing.id, status: 'PUBLISHED' } as const;
    const orderBy: Prisma.PropertyReviewOrderByWithRelationInput[] =
      sort === 'highest'
        ? [{ rating: 'desc' }, { createdAt: 'desc' }]
        : sort === 'lowest'
          ? [{ rating: 'asc' }, { createdAt: 'desc' }]
          : [{ createdAt: 'desc' }];
    const [rows, total, summary] = await Promise.all([
      prisma.propertyReview.findMany({
        where,
        include: REVIEW_INCLUDE,
        orderBy: [...orderBy, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.propertyReview.count({ where }),
      reviewSummary(listing.id),
    ]);
    const body: PropertyReviewsResponse = {
      summary,
      items: rows.map((row) => toItem(row, viewer?.id)),
      total,
      page,
      pageSize,
    };
    res.json(body);
  });

  router.get('/:id/reviews/eligibility', requireAuth, requireRole('STUDENT'), async (req, res) => {
    const listing = await publicListing(req.params.id as string);
    const studentId = req.user!.id;
    const [basis, mine] = await Promise.all([
      basisFor(studentId, listing.id),
      prisma.propertyReview.findUnique({
        where: { propertyId_studentId: { propertyId: listing.id, studentId } },
      }),
    ]);
    const existing = mine && mine.status !== 'DELETED' ? mine : null;
    const body: ReviewEligibility = {
      canReview: basis !== null && existing?.status !== 'REMOVED',
      basis,
      reason:
        basis === null
          ? NOT_ELIGIBLE
          : existing?.status === 'REMOVED'
            ? 'An administrator removed your review of this property.'
            : null,
      mine: existing
        ? {
            id: existing.id,
            status: existing.status,
            rating: existing.rating,
            body: existing.body,
            ...categoriesOf(existing),
          }
        : null,
    };
    res.json(body);
  });

  router.post(
    '/:id/reviews',
    requireAuth,
    requireRole('STUDENT'),
    validate(reviewSchema),
    async (req, res) => {
      const student = req.user!;
      const input = req.body as ReviewInput;
      const listing = await publicListing(req.params.id as string);
      const basis = await basisFor(student.id, listing.id);
      if (!basis) throw new AppError(403, 'NOT_ELIGIBLE', NOT_ELIGIBLE);

      const existing = await prisma.propertyReview.findUnique({
        where: { propertyId_studentId: { propertyId: listing.id, studentId: student.id } },
      });
      if (existing && existing.status !== 'DELETED') {
        throw new AppError(
          409,
          'REVIEW_EXISTS',
          'You have already reviewed this property. You can edit your review instead.',
        );
      }

      try {
        const saved = await prisma.$transaction(async (tx) => {
          // A student who deleted their review may write a new one in its place.
          const row = existing
            ? await tx.propertyReview.update({
                where: { id: existing.id },
                data: {
                  ...ratings(input),
                  basis,
                  status: 'PUBLISHED',
                  moderationNote: null,
                  editedAt: null,
                  createdAt: new Date(),
                },
              })
            : await tx.propertyReview.create({
                data: { ...ratings(input), basis, propertyId: listing.id, studentId: student.id },
              });
          await tx.reviewEvent.create({
            data: { reviewId: row.id, actorId: student.id, action: 'PUBLISHED' },
          });
          await notifyUsers(tx, [listing.landlordId], {
            type: 'REVIEW_RECEIVED',
            text: `New ${input.rating}-star review of ${listing.title}.`,
            link: '/landlord/reviews',
          });
          return row;
        });
        const row = await prisma.propertyReview.findUniqueOrThrow({
          where: { id: saved.id },
          include: REVIEW_INCLUDE,
        });
        res.status(201).json(toItem(row, student.id));
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new AppError(409, 'REVIEW_EXISTS', 'You have already reviewed this property.');
        }
        throw error;
      }
    },
  );

  return router;
}

// ----- Reporting a review -----

export function reviewReportsRouter() {
  const router = Router();

  router.post('/:id/report', requireAuth, validate(contentReportSchema), async (req, res) => {
    const { reason, details } = req.body as ContentReportInput;
    const review = await prisma.propertyReview.findFirst({
      where: { id: req.params.id as string, status: 'PUBLISHED' },
      include: { property: { select: { title: true } } },
    });
    if (!review) throw reviewNotFound();
    if (review.studentId === req.user!.id) {
      throw new AppError(400, 'VALIDATION_ERROR', 'You cannot report your own review.');
    }
    try {
      await prisma.$transaction(async (tx) => {
        await tx.contentReport.create({
          data: { reporterId: req.user!.id, reviewId: review.id, reason, details: details || null },
        });
        await notifyAdmins(tx, {
          type: 'CONTENT_REPORTED',
          text: `A review of ${review.property.title} was reported.`,
          link: '/admin/reviews',
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'ALREADY_REPORTED', 'You have already reported this review.');
      }
      throw error;
    }
    res.status(201).json({ ok: true });
  });

  return router;
}

// ----- A student's own reviews -----

const MY_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      reviewStatus: true,
      deletedAt: true,
      hiddenAt: true,
      photos: {
        where: { pendingAdd: false },
        orderBy: [{ isCover: 'desc' }, { position: 'asc' }],
        take: 1,
        select: { url: true },
      },
    },
  },
} satisfies Prisma.PropertyReviewInclude;

function toMine(row: Prisma.PropertyReviewGetPayload<{ include: typeof MY_INCLUDE }>): MyReview {
  const { property } = row;
  return {
    id: row.id,
    rating: row.rating,
    body: row.body,
    ...categoriesOf(row),
    basis: row.basis,
    status: row.status,
    moderationNote: row.moderationNote,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    property: {
      id: property.id,
      title: property.title,
      coverUrl: property.photos[0]?.url ?? null,
      visible:
        property.reviewStatus === 'APPROVED' &&
        property.deletedAt === null &&
        property.hiddenAt === null,
    },
  };
}

export function myReviewsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('STUDENT'));

  async function findMine(req: Request) {
    const row = await prisma.propertyReview.findFirst({
      where: { id: req.params.id as string, studentId: req.user!.id, status: { not: 'DELETED' } },
      include: MY_INCLUDE,
    });
    if (!row) throw reviewNotFound();
    return row;
  }

  router.get('/', async (req, res) => {
    const { page, pageSize } = parseQuery(paginationSchema, req.query);
    const where = { studentId: req.user!.id, status: { not: 'DELETED' as const } };
    const [rows, total] = await Promise.all([
      prisma.propertyReview.findMany({
        where,
        include: MY_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.propertyReview.count({ where }),
    ]);
    const body: Paginated<MyReview> = { items: rows.map(toMine), total, page, pageSize };
    res.json(body);
  });

  router.put('/:id', validate(reviewSchema), async (req, res) => {
    const row = await findMine(req);
    if (row.status === 'REMOVED') {
      throw new AppError(
        409,
        'WRONG_STATE',
        'An administrator removed this review, so it cannot be edited.',
      );
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.reviewEvent.create({
        data: { reviewId: row.id, actorId: req.user!.id, action: 'EDITED' },
      });
      return tx.propertyReview.update({
        where: { id: row.id },
        data: { ...ratings(req.body as ReviewInput), editedAt: new Date() },
        include: MY_INCLUDE,
      });
    });
    res.json(toMine(updated));
  });

  router.delete('/:id', async (req, res) => {
    const row = await findMine(req);
    if (row.status === 'REMOVED') {
      throw new AppError(409, 'WRONG_STATE', 'An administrator removed this review already.');
    }
    await prisma.$transaction([
      prisma.propertyReview.update({ where: { id: row.id }, data: { status: 'DELETED' } }),
      prisma.reviewEvent.create({
        data: { reviewId: row.id, actorId: req.user!.id, action: 'DELETED' },
      }),
    ]);
    res.json({ ok: true });
  });

  return router;
}

// ----- Landlords: read only -----

export function landlordReviewsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('LANDLORD'));

  router.get('/', async (req, res) => {
    const { page, pageSize } = parseQuery(paginationSchema, req.query);
    const where: Prisma.PropertyReviewWhereInput = {
      property: { landlordId: req.user!.id },
      status: 'PUBLISHED',
    };
    const [rows, total, aggregate] = await Promise.all([
      prisma.propertyReview.findMany({
        where,
        include: { ...REVIEW_INCLUDE, property: { select: { id: true, title: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.propertyReview.count({ where }),
      prisma.propertyReview.aggregate({ where, _avg: { rating: true } }),
    ]);
    const items: LandlordReview[] = rows.map((row) => ({
      ...toItem(row),
      status: row.status,
      property: row.property,
    }));
    res.json({ items, total, page, pageSize, average: round1(aggregate._avg.rating) });
  });

  return router;
}

// ----- Administrators -----

const ADMIN_INCLUDE = {
  ...REVIEW_INCLUDE,
  property: { select: { id: true, title: true } },
  events: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  _count: { select: { reports: { where: { status: 'OPEN' } } } },
} satisfies Prisma.PropertyReviewInclude;

function toAdminItem(
  row: Prisma.PropertyReviewGetPayload<{ include: typeof ADMIN_INCLUDE }>,
): AdminReviewItem {
  return {
    ...toItem(row),
    status: row.status,
    moderationNote: row.moderationNote,
    openReports: row._count.reports,
    property: row.property,
    history: row.events.map(({ action, note, createdAt }) => ({
      action,
      note,
      createdAt: createdAt.toISOString(),
    })),
  };
}

const ADMIN_FILTERS = {
  reported: { status: { not: 'DELETED' }, reports: { some: { status: 'OPEN' } } },
  PUBLISHED: { status: 'PUBLISHED' },
  HIDDEN: { status: 'HIDDEN' },
  REMOVED: { status: 'REMOVED' },
} satisfies Record<string, Prisma.PropertyReviewWhereInput>;

const MODERATION = {
  HIDE: { status: 'HIDDEN', from: ['PUBLISHED'], verb: 'hid' },
  RESTORE: { status: 'PUBLISHED', from: ['HIDDEN'], verb: 'restored' },
  REMOVE: { status: 'REMOVED', from: ['PUBLISHED', 'HIDDEN'], verb: 'removed' },
} as const;

export function adminReviewsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/reviews', async (req, res) => {
    const { status, page, pageSize } = parseQuery(adminReviewQuerySchema, req.query);
    const where = ADMIN_FILTERS[status];
    const keys = Object.keys(ADMIN_FILTERS) as (keyof typeof ADMIN_FILTERS)[];
    const [rows, total, ...counts] = await Promise.all([
      prisma.propertyReview.findMany({
        where,
        include: ADMIN_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.propertyReview.count({ where }),
      ...keys.map((key) => prisma.propertyReview.count({ where: ADMIN_FILTERS[key] })),
    ]);
    const body: AdminReviewList = {
      items: rows.map(toAdminItem),
      total,
      page,
      pageSize,
      counts: Object.fromEntries(
        keys.map((key, index) => [key, counts[index]]),
      ) as AdminReviewList['counts'],
    };
    res.json(body);
  });

  router.post('/reviews/:id/moderate', validate(reviewModerationSchema), async (req, res) => {
    const { action, note } = req.body as ReviewModerationInput;
    const row = await prisma.propertyReview.findUnique({
      where: { id: req.params.id as string },
      include: { property: { select: { title: true } } },
    });
    if (!row) throw reviewNotFound();
    const step = MODERATION[action];
    if (!(step.from as readonly string[]).includes(row.status)) {
      throw new AppError(
        409,
        'WRONG_STATE',
        'This review has changed, so that is not possible now.',
      );
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.reviewEvent.create({
        data: { reviewId: row.id, actorId: req.user!.id, action, note },
      });
      // Handling the review also closes the open reports about it.
      await tx.contentReport.updateMany({
        where: { reviewId: row.id, status: 'OPEN' },
        data: {
          status: 'RESOLVED',
          adminNote: note,
          resolvedById: req.user!.id,
          resolvedAt: new Date(),
        },
      });
      if (action !== 'RESTORE') {
        await notifyUsers(tx, [row.studentId], {
          type: 'REPORT_UPDATED',
          text: `An administrator ${step.verb} your review of ${row.property.title}. Note: ${note}`,
          link: '/student/reviews',
        });
      }
      await logAction(
        tx,
        req.user!,
        `REVIEW_${action}`,
        'PropertyReview',
        row.id,
        `${step.verb} a review of ${row.property.title}`,
      );
      return tx.propertyReview.update({
        where: { id: row.id },
        data: { status: step.status, moderationNote: note },
        include: ADMIN_INCLUDE,
      });
    });
    res.json(toAdminItem(updated));
  });

  return router;
}
