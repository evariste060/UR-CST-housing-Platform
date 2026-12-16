import type { Prisma } from '@prisma/client';
import {
  MAX_EVIDENCE_FILES,
  paginationSchema,
  reportReplySchema,
  type MyReport,
  type Paginated,
  type ReportReplyInput,
} from '@urcst/shared';
import { Router, type Request } from 'express';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import { notifyAdmins } from '../lib/notify';
import type { PrivateStorage } from '../lib/privateStorage';
import { requireAuth } from '../middleware/auth';
import { DOCUMENT_TYPES, documentExtension, uploadDocuments } from '../middleware/upload';
import { parseQuery, validate } from '../middleware/validate';

const MY_REPORT_INCLUDE = {
  property: { select: { id: true, title: true } },
  // The reporter never sees internal notes.
  events: { where: { internal: false }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  _count: { select: { attachments: true } },
} satisfies Prisma.ReportInclude;

function toMyReport(row: Prisma.ReportGetPayload<{ include: typeof MY_REPORT_INCLUDE }>): MyReport {
  return {
    id: row.id,
    property: row.property,
    reason: row.reason,
    details: row.details,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updates: row.events.map(({ status, note, createdAt }) => ({
      status,
      note,
      createdAt: createdAt.toISOString(),
    })),
    attachments: row._count.attachments,
  };
}

const reportNotFound = () =>
  new AppError(404, 'REPORT_NOT_FOUND', 'This claim could not be found.');

/** The reports a signed-in person sent, and what they can add to them. */
export function myReportsRouter(privateStorage: PrivateStorage) {
  const router = Router();
  router.use(requireAuth);

  async function findMine(req: Request) {
    const row = await prisma.report.findFirst({
      where: { id: req.params.id as string, reporterId: req.user!.id },
      include: MY_REPORT_INCLUDE,
    });
    if (!row) throw reportNotFound();
    return row;
  }

  router.get('/', async (req, res) => {
    const { page, pageSize } = parseQuery(paginationSchema, req.query);
    const where = { reporterId: req.user!.id };
    const [rows, total] = await Promise.all([
      prisma.report.findMany({
        where,
        include: MY_REPORT_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.report.count({ where }),
    ]);
    const body: Paginated<MyReport> = { items: rows.map(toMyReport), total, page, pageSize };
    res.json(body);
  });

  /** Answers an administrator's question. The report goes back to being investigated. */
  router.post('/:id/reply', validate(reportReplySchema), async (req, res) => {
    const { message } = req.body as ReportReplyInput;
    const report = await findMine(req);
    if (report.status !== 'INFO_REQUIRED') {
      throw new AppError(
        409,
        'WRONG_STATE',
        'An administrator has not asked for more information on this claim.',
      );
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.report.update({
        where: { id: report.id },
        data: { status: 'UNDER_INVESTIGATION' },
      });
      await tx.reportEvent.create({
        data: {
          reportId: report.id,
          actorId: req.user!.id,
          status: 'UNDER_INVESTIGATION',
          note: message,
        },
      });
      await notifyAdmins(tx, {
        type: 'REPORT_RECEIVED',
        text: `The person who made the claim answered your question about ${report.property.title}.`,
        link: '/admin/reports',
      });
      return tx.report.findUniqueOrThrow({ where: { id: report.id }, include: MY_REPORT_INCLUDE });
    });
    res.json(toMyReport(updated));
  });

  /** Screenshots or documents for an open report. Only administrators can open them. */
  router.post(
    '/:id/evidence',
    uploadDocuments('evidence', MAX_EVIDENCE_FILES),
    async (req, res) => {
      const report = await findMine(req);
      if (report.status === 'RESOLVED' || report.status === 'DISMISSED') {
        throw new AppError(409, 'WRONG_STATE', 'This claim is closed, so files cannot be added.');
      }
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Please choose a file.', {
          evidence: 'Please choose a file.',
        });
      }
      if (report._count.attachments + files.length > MAX_EVIDENCE_FILES) {
        const message = `A claim can have up to ${MAX_EVIDENCE_FILES} files.`;
        throw new AppError(400, 'VALIDATION_ERROR', message, { evidence: message });
      }
      const typed = files.map((file) => ({ file, extension: documentExtension(file.buffer) }));
      if (typed.some(({ extension }) => extension === null)) {
        const message = 'Use a JPG, PNG or PDF file.';
        throw new AppError(400, 'VALIDATION_ERROR', message, { evidence: message });
      }

      const saved = await Promise.all(
        typed.map(async ({ file, extension }) => ({
          reportId: report.id,
          fileName: file.originalname.slice(0, 120),
          storageKey: await privateStorage.save(file.buffer, extension!),
          mimeType: DOCUMENT_TYPES[extension!],
          sizeBytes: file.size,
        })),
      );
      await prisma.reportAttachment.createMany({ data: saved });
      res.status(201).json(toMyReport(await findMine(req)));
    },
  );

  return router;
}
