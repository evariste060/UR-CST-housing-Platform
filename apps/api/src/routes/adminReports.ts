import type { Prisma } from '@prisma/client';
import {
  adminContentReportsQuerySchema,
  adminReportsQuerySchema,
  contentReportDecisionSchema,
  hideListingSchema,
  internalNoteSchema,
  OPEN_REPORT_STATUSES,
  REPORT_DECISIONS,
  REPORT_STATUS_LABELS,
  reportDecisionSchema,
  type AdminContentReport,
  type AdminReport,
  type AdminReportList,
  type ContentReportDecisionInput,
  type HideListingInput,
  type InternalNoteInput,
  type Paginated,
  type ReportDecisionInput,
  type ReportStatusFilter,
} from '@urcst/shared';
import { Router, type Request } from 'express';
import { prisma } from '../db';
import { logAction } from '../lib/audit';
import { AppError } from '../lib/errors';
import { notifyUsers } from '../lib/notify';
import type { PrivateStorage } from '../lib/privateStorage';
import { requireAuth, requireRole } from '../middleware/auth';
import { parseQuery, validate } from '../middleware/validate';
import { sendPrivateFile } from './files';

const notFound = (what: string) =>
  new AppError(404, 'NOT_FOUND', `This ${what} could not be found.`);
const wrongState = (message: string) => new AppError(409, 'WRONG_STATE', message);

export const REPORT_INCLUDE = {
  reporter: { select: { fullName: true, role: true } },
  property: {
    select: {
      id: true,
      title: true,
      reviewStatus: true,
      hiddenAt: true,
      rentRwf: true,
      water: true,
      electricity: true,
      landlord: { select: { id: true, fullName: true, status: true } },
      _count: { select: { photos: { where: { pendingAdd: false } } } },
    },
  },
  attachments: { orderBy: { createdAt: 'asc' } },
  events: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { actor: { select: { role: true } } },
  },
} satisfies Prisma.ReportInclude;

type ReportRow = Prisma.ReportGetPayload<{ include: typeof REPORT_INCLUDE }>;

export function toAdminReport(row: ReportRow): AdminReport {
  const { property } = row;
  return {
    id: row.id,
    property: {
      id: property.id,
      title: property.title,
      reviewStatus: property.reviewStatus,
      hidden: property.hiddenAt !== null,
      rentRwf: property.rentRwf,
      photoCount: property._count.photos,
      water: property.water,
      electricity: property.electricity,
    },
    landlord: {
      id: property.landlord.id,
      name: property.landlord.fullName,
      status: property.landlord.status,
    },
    reason: row.reason,
    details: row.details,
    reporter: row.reporter?.fullName ?? 'A guest',
    status: row.status,
    resolutionNote: row.resolutionNote,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    attachments: row.attachments.map(({ id, fileName, mimeType, sizeBytes }) => ({
      id,
      fileName,
      mimeType,
      sizeBytes,
    })),
    history: row.events.map((event) => ({
      status: event.status,
      note: event.note,
      internal: event.internal,
      by:
        event.actorId === null
          ? 'SYSTEM'
          : event.actorId === row.reporterId
            ? 'REPORTER'
            : event.actor?.role === 'ADMIN'
              ? 'ADMIN'
              : 'SYSTEM',
      createdAt: event.createdAt.toISOString(),
    })),
  };
}

const STATUS_WHERE: Record<ReportStatusFilter, Prisma.ReportWhereInput> = {
  open: { status: { in: OPEN_REPORT_STATUSES } },
  RESOLVED: { status: 'RESOLVED' },
  DISMISSED: { status: 'DISMISSED' },
};

/** What the reporter is told. Investigation details and internal notes stay private. */
const REPORTER_MESSAGES: Partial<Record<ReportDecisionInput['decision'], string>> = {
  UNDER_INVESTIGATION: 'An administrator is now looking into your claim about {title}.',
  INFO_REQUIRED: 'An administrator needs more information about your claim about {title}.',
  RESOLVED:
    'Your claim about {title} has been resolved. Thank you for helping keep listings honest.',
  DISMISSED: 'Your claim about {title} was reviewed. No change was needed to the listing.',
};

const idOf = (req: Request) => req.params.id as string;

export function adminReportsRouter(privateStorage: PrivateStorage) {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  async function findReport(id: string) {
    const row = await prisma.report.findUnique({ where: { id }, include: REPORT_INCLUDE });
    if (!row) throw notFound('report');
    return row;
  }

  router.get('/reports', async (req, res) => {
    const { status, reason, page, pageSize } = parseQuery(adminReportsQuerySchema, req.query);
    const reasonWhere = reason === 'all' ? {} : { reason };
    const where = { ...STATUS_WHERE[status], ...reasonWhere };
    const count = (key: ReportStatusFilter) =>
      prisma.report.count({ where: { ...STATUS_WHERE[key], ...reasonWhere } });

    const [rows, total, open, resolved, dismissed] = await Promise.all([
      prisma.report.findMany({
        where,
        include: REPORT_INCLUDE,
        // Open reports oldest first, so nothing waits too long; closed ones newest first.
        orderBy: [{ createdAt: status === 'open' ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.report.count({ where }),
      count('open'),
      count('RESOLVED'),
      count('DISMISSED'),
    ]);
    const body: AdminReportList = {
      items: rows.map(toAdminReport),
      total,
      page,
      pageSize,
      counts: { open, RESOLVED: resolved, DISMISSED: dismissed },
    };
    res.json(body);
  });

  router.get('/reports/:id', async (req, res) => {
    res.json(toAdminReport(await findReport(idOf(req))));
  });

  router.post('/reports/:id/decision', validate(reportDecisionSchema), async (req, res) => {
    const input = req.body as ReportDecisionInput;
    const report = await findReport(idOf(req));
    if (!REPORT_DECISIONS[report.status].includes(input.decision)) {
      throw wrongState(
        `This claim is ${REPORT_STATUS_LABELS[report.status].toLowerCase()}, so it cannot be changed that way.`,
      );
    }
    const note = 'note' in input ? input.note : undefined;
    const closing = input.decision === 'RESOLVED' || input.decision === 'DISMISSED';
    const admin = req.user!;

    const updated = await prisma.$transaction(async (tx) => {
      // Changing only from the status we read stops two administrators deciding at once.
      const { count } = await tx.report.updateMany({
        where: { id: report.id, status: report.status },
        data: {
          status: input.decision,
          ...(closing && { resolutionNote: note, resolvedAt: new Date(), resolvedById: admin.id }),
        },
      });
      if (count === 0) throw wrongState('Someone else changed this claim. Refresh and try again.');

      // The question to the reporter is shared with them; closing notes stay internal.
      await tx.reportEvent.create({
        data: {
          reportId: report.id,
          actorId: admin.id,
          status: input.decision,
          note: note ?? null,
          internal: closing,
        },
      });
      const message = REPORTER_MESSAGES[input.decision];
      if (report.reporterId && message) {
        await notifyUsers(tx, [report.reporterId], {
          type: 'REPORT_UPDATED',
          text: message.replace('{title}', report.property.title),
          link: `/my-reports?open=${report.id}`,
        });
      }
      await logAction(
        tx,
        admin,
        `REPORT_${input.decision}`,
        'Report',
        report.id,
        `marked a claim about ${report.property.title} as ${REPORT_STATUS_LABELS[input.decision].toLowerCase()}`,
      );
      return tx.report.findUniqueOrThrow({ where: { id: report.id }, include: REPORT_INCLUDE });
    });
    res.json(toAdminReport(updated));
  });

  router.post('/reports/:id/notes', validate(internalNoteSchema), async (req, res) => {
    const { note } = req.body as InternalNoteInput;
    const report = await findReport(idOf(req));
    const updated = await prisma.$transaction(async (tx) => {
      await tx.reportEvent.create({
        data: { reportId: report.id, actorId: req.user!.id, note, internal: true },
      });
      await logAction(
        tx,
        req.user!,
        'REPORT_NOTE_ADDED',
        'Report',
        report.id,
        `added an internal note to a claim about ${report.property.title}`,
      );
      return tx.report.findUniqueOrThrow({ where: { id: report.id }, include: REPORT_INCLUDE });
    });
    res.status(201).json(toAdminReport(updated));
  });

  router.get('/reports/:id/attachments/:attachmentId', async (req, res) => {
    const attachment = await prisma.reportAttachment.findFirst({
      where: { id: req.params.attachmentId as string, reportId: idOf(req) },
    });
    if (!attachment) throw notFound('file');
    await sendPrivateFile(res, privateStorage, attachment);
  });

  // ----- Hiding a listing while a report is checked -----

  router.post('/listings/:id/hide', validate(hideListingSchema), async (req, res) => {
    const { note, reportId } = req.body as HideListingInput;
    const listing = await prisma.property.findFirst({
      where: { id: idOf(req), deletedAt: null, reviewStatus: 'APPROVED' },
    });
    if (!listing) throw notFound('listing');
    if (listing.hiddenAt) throw wrongState('This listing is already hidden from students.');

    await prisma.$transaction(async (tx) => {
      await tx.property.update({
        where: { id: listing.id },
        data: { hiddenAt: new Date(), hiddenReason: note },
      });
      if (reportId) {
        await tx.reportEvent.create({
          data: {
            reportId,
            actorId: req.user!.id,
            note: `Listing hidden from students: ${note}`,
            internal: true,
          },
        });
      }
      await notifyUsers(tx, [listing.landlordId], {
        type: 'LISTING_HIDDEN',
        text: `Listing hidden while an administrator checks a claim: ${listing.title}. Reason: ${note}`,
        link: '/landlord/properties',
      });
      await logAction(
        tx,
        req.user!,
        'LISTING_HIDDEN',
        'Property',
        listing.id,
        `hid ${listing.title}`,
      );
    });
    res.json({ ok: true });
  });

  router.post('/listings/:id/unhide', async (req, res) => {
    const listing = await prisma.property.findFirst({ where: { id: idOf(req), deletedAt: null } });
    if (!listing) throw notFound('listing');
    if (!listing.hiddenAt) throw wrongState('This listing is not hidden.');

    await prisma.$transaction(async (tx) => {
      await tx.property.update({
        where: { id: listing.id },
        data: { hiddenAt: null, hiddenReason: null },
      });
      await notifyUsers(tx, [listing.landlordId], {
        type: 'LISTING_RESTORED',
        text: `Listing visible again: ${listing.title}. The administrator finished checking it.`,
        link: '/landlord/properties',
      });
      await logAction(
        tx,
        req.user!,
        'LISTING_RESTORED',
        'Property',
        listing.id,
        `made ${listing.title} visible again`,
      );
    });
    res.json({ ok: true });
  });

  // ----- Reports on roommate profiles and reviews -----

  const CONTENT_INCLUDE = {
    reporter: { select: { fullName: true } },
    roommateProfile: { include: { user: { select: { fullName: true } } } },
    review: {
      include: {
        student: { select: { fullName: true } },
        property: { select: { id: true, title: true } },
      },
    },
  } satisfies Prisma.ContentReportInclude;

  function toContentReport(
    row: Prisma.ContentReportGetPayload<{ include: typeof CONTENT_INCLUDE }>,
  ): AdminContentReport {
    const profile = row.roommateProfile;
    const review = row.review;
    return {
      id: row.id,
      kind: row.reviewId || review ? 'review' : 'profile',
      reason: row.reason,
      details: row.details,
      status: row.status,
      adminNote: row.adminNote,
      reporter: row.reporter.fullName,
      createdAt: row.createdAt.toISOString(),
      target: profile
        ? {
            id: profile.userId,
            ownerName: profile.user.fullName,
            text: profile.intro,
            hidden: profile.hiddenAt !== null,
          }
        : review
          ? {
              id: review.id,
              ownerName: review.student.fullName,
              text: review.body,
              hidden: review.status !== 'PUBLISHED',
              propertyId: review.property.id,
              propertyTitle: review.property.title,
            }
          : null,
    };
  }

  router.get('/content-reports', async (req, res) => {
    const { status, kind, page, pageSize } = parseQuery(adminContentReportsQuerySchema, req.query);
    const where: Prisma.ContentReportWhereInput = {
      status,
      ...(kind === 'profile' && { reviewId: null }),
      ...(kind === 'review' && { roommateProfileId: null }),
    };
    const [rows, total] = await Promise.all([
      prisma.contentReport.findMany({
        where,
        include: CONTENT_INCLUDE,
        orderBy: [{ createdAt: status === 'OPEN' ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.contentReport.count({ where }),
    ]);
    const body: Paginated<AdminContentReport> = {
      items: rows.map(toContentReport),
      total,
      page,
      pageSize,
    };
    res.json(body);
  });

  router.post(
    '/content-reports/:id/decision',
    validate(contentReportDecisionSchema),
    async (req, res) => {
      const { decision, hide, note } = req.body as Required<ContentReportDecisionInput>;
      const report = await prisma.contentReport.findUnique({
        where: { id: idOf(req) },
        include: CONTENT_INCLUDE,
      });
      if (!report) throw notFound('report');
      if (report.status !== 'OPEN') throw wrongState('This claim has already been handled.');
      const admin = req.user!;

      const updated = await prisma.$transaction(async (tx) => {
        if (hide && report.roommateProfileId) {
          await tx.roommateProfile.update({
            where: { userId: report.roommateProfileId },
            data: { hiddenAt: new Date(), hiddenReason: note },
          });
          await logAction(
            tx,
            admin,
            'ROOMMATE_PROFILE_HIDDEN',
            'RoommateProfile',
            report.roommateProfileId,
            `hid the roommate profile of ${report.roommateProfile?.user.fullName ?? 'a student'}`,
          );
        }
        if (hide && report.reviewId) {
          await tx.propertyReview.update({
            where: { id: report.reviewId },
            data: { status: 'HIDDEN', moderationNote: note },
          });
          await tx.reviewEvent.create({
            data: { reviewId: report.reviewId, actorId: admin.id, action: 'HIDE', note },
          });
          await logAction(
            tx,
            admin,
            'REVIEW_HIDDEN',
            'PropertyReview',
            report.reviewId,
            'hid a review',
          );
        }
        await logAction(
          tx,
          admin,
          `CONTENT_REPORT_${decision}`,
          'ContentReport',
          report.id,
          `${decision === 'RESOLVED' ? 'resolved' : 'dismissed'} a claim about a ${report.reviewId ? 'review' : 'roommate profile'}`,
        );
        return tx.contentReport.update({
          where: { id: report.id },
          data: {
            status: decision,
            adminNote: note,
            resolvedById: admin.id,
            resolvedAt: new Date(),
          },
          include: CONTENT_INCLUDE,
        });
      });
      res.json(toContentReport(updated));
    },
  );

  return router;
}
