import type { Prisma, VerificationStatus } from '@prisma/client';
import {
  adminVerificationQuerySchema,
  MAX_DOCUMENTS,
  toFieldErrors,
  VERIFICATION_DECISIONS,
  VERIFICATION_STATUS_LABELS,
  verificationDecisionSchema,
  verificationRequestSchema,
  type AdminVerificationFilter,
  type AdminVerificationItem,
  type AdminVerificationList,
  type LandlordVerificationState,
  type VerificationDecisionInput,
  type VerificationRequestDto,
} from '@urcst/shared';
import { Router, type Request } from 'express';
import { prisma } from '../db';
import { logAction } from '../lib/audit';
import { AppError } from '../lib/errors';
import { notifyAdmins, notifyUsers } from '../lib/notify';
import type { PrivateStorage } from '../lib/privateStorage';
import { requireAuth, requireRole } from '../middleware/auth';
import { DOCUMENT_TYPES, documentExtension, uploadDocuments } from '../middleware/upload';
import { parseQuery, validate } from '../middleware/validate';
import { sendPrivateFile } from './files';

const REQUEST_INCLUDE = {
  documents: { orderBy: { createdAt: 'asc' } },
  events: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { actor: { select: { role: true } } },
  },
} satisfies Prisma.LandlordVerificationInclude;

type RequestRow = Prisma.LandlordVerificationGetPayload<{ include: typeof REQUEST_INCLUDE }>;

const maskId = (idNumber: string) => `•••• ${idNumber.replace(/\s/g, '').slice(-4)}`;

function toRequest(row: RequestRow, forAdmin: boolean): VerificationRequestDto {
  return {
    id: row.id,
    status: row.status,
    legalName: row.legalName,
    idType: row.idType,
    idNumber: forAdmin ? row.idNumber : maskId(row.idNumber),
    propertyRole: row.propertyRole,
    notes: row.notes,
    adminNote: row.adminNote,
    submittedAt: row.submittedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    documents: row.documents.map(({ id, kind, fileName, mimeType, sizeBytes, createdAt }) => ({
      id,
      kind,
      fileName,
      mimeType,
      sizeBytes,
      createdAt: createdAt.toISOString(),
    })),
    history: row.events.map(({ status, note, actor, createdAt }) => ({
      status,
      note,
      by: actor?.role === 'ADMIN' ? 'ADMIN' : 'LANDLORD',
      createdAt: createdAt.toISOString(),
    })),
  };
}

/** A landlord can start a new request, or add to one an administrator sent back. */
const CAN_SUBMIT: VerificationStatus[] = ['UNVERIFIED', 'REJECTED', 'INFO_REQUIRED'];

const notFound = (what: string) =>
  new AppError(404, 'NOT_FOUND', `This ${what} could not be found.`);

function validationError(fields: Record<string, string>) {
  return new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', fields);
}

/** Multipart forms send text: the document kinds come as JSON. */
function readForm(body: Record<string, unknown>) {
  let kinds: unknown = [];
  try {
    kinds = JSON.parse(String(body.kinds ?? '[]'));
  } catch {
    throw validationError({ documents: 'Choose what each document is.' });
  }
  const result = verificationRequestSchema.safeParse({
    legalName: body.legalName,
    idType: body.idType,
    idNumber: body.idNumber,
    propertyRole: body.propertyRole,
    notes: typeof body.notes === 'string' && body.notes.trim() ? body.notes : undefined,
    kinds,
  });
  if (!result.success) throw validationError(toFieldErrors(result.error));
  return result.data;
}

export function landlordVerificationRouter(privateStorage: PrivateStorage) {
  const router = Router();
  router.use(requireAuth, requireRole('LANDLORD'));

  async function state(landlordId: string): Promise<LandlordVerificationState> {
    const [profile, requests] = await Promise.all([
      prisma.landlordProfile.findUnique({ where: { userId: landlordId } }),
      prisma.landlordVerification.findMany({
        where: { landlordId },
        include: REQUEST_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    ]);
    const status = profile?.verificationStatus ?? 'UNVERIFIED';
    const [current, ...previous] = requests;
    return {
      status,
      current: current ? toRequest(current, false) : null,
      previous: previous.map(({ id, status: past, submittedAt, adminNote }) => ({
        id,
        status: past,
        submittedAt: submittedAt.toISOString(),
        adminNote,
      })),
      canSubmit: CAN_SUBMIT.includes(status),
    };
  }

  router.get('/', async (req, res) => {
    res.json(await state(req.user!.id));
  });

  router.post('/', uploadDocuments('documents', MAX_DOCUMENTS), async (req, res) => {
    const landlord = req.user!;
    const profile = await prisma.landlordProfile.upsert({
      where: { userId: landlord.id },
      create: { userId: landlord.id },
      update: {},
    });
    if (!CAN_SUBMIT.includes(profile.verificationStatus)) {
      const message =
        profile.verificationStatus === 'VERIFIED'
          ? 'Your identity has already been checked.'
          : profile.verificationStatus === 'SUSPENDED'
            ? 'Your identity check is suspended. Contact the platform team through Help & support.'
            : 'Your request is already waiting for an administrator.';
      throw new AppError(409, 'WRONG_STATE', message);
    }

    const form = readForm(req.body as Record<string, unknown>);
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (form.kinds.length !== files.length) {
      throw validationError({ documents: 'Choose what each document is.' });
    }
    const typed = files.map((file) => ({ file, extension: documentExtension(file.buffer) }));
    if (typed.some(({ extension }) => extension === null)) {
      throw validationError({ documents: 'Use PDF, JPG or PNG files only.' });
    }

    // Sent back for more information: the same request continues, with the new files added.
    const resubmitting = profile.verificationStatus === 'INFO_REQUIRED';
    const existing = resubmitting
      ? await prisma.landlordVerification.findFirst({
          where: { landlordId: landlord.id, status: 'INFO_REQUIRED' },
          include: { documents: true },
          orderBy: { createdAt: 'desc' },
        })
      : null;
    const kindsSoFar = [...(existing?.documents.map(({ kind }) => kind) ?? []), ...form.kinds];
    if (!kindsSoFar.includes('IDENTITY')) {
      throw validationError({ documents: 'Please add a photo or scan of your identity document.' });
    }
    if ((existing?.documents.length ?? 0) + files.length > MAX_DOCUMENTS * 2) {
      throw validationError({ documents: 'Too many files. Contact the platform team for help.' });
    }

    const stored = await Promise.all(
      typed.map(async ({ file, extension }, index) => ({
        kind: form.kinds[index]!,
        fileName: file.originalname.slice(0, 120),
        storageKey: await privateStorage.save(file.buffer, extension!),
        mimeType: DOCUMENT_TYPES[extension!],
        sizeBytes: file.size,
      })),
    );

    const details = {
      legalName: form.legalName,
      idType: form.idType,
      idNumber: form.idNumber,
      propertyRole: form.propertyRole,
      notes: form.notes ?? null,
    };

    await prisma.$transaction(async (tx) => {
      const request = existing
        ? await tx.landlordVerification.update({
            where: { id: existing.id },
            data: { ...details, status: 'PENDING', submittedAt: new Date() },
          })
        : await tx.landlordVerification.create({
            data: { ...details, landlordId: landlord.id, status: 'PENDING' },
          });
      await tx.verificationDocument.createMany({
        data: stored.map((document) => ({ ...document, verificationId: request.id })),
      });
      await tx.verificationEvent.create({
        data: {
          verificationId: request.id,
          actorId: landlord.id,
          status: 'PENDING',
          note: existing ? 'Sent more information.' : null,
        },
      });
      await tx.landlordProfile.update({
        where: { userId: landlord.id },
        data: { verificationStatus: 'PENDING' },
      });
      await notifyAdmins(tx, {
        type: 'VERIFICATION_SUBMITTED',
        text: `Landlord identity check to review: ${landlord.fullName}.`,
        link: `/admin/verifications?open=${request.id}`,
      });
      await logAction(
        tx,
        landlord,
        existing ? 'VERIFICATION_RESUBMITTED' : 'VERIFICATION_SUBMITTED',
        'LandlordVerification',
        request.id,
        existing ? 'sent more information for an identity check' : 'asked for an identity check',
      );
    });
    res.status(201).json(await state(landlord.id));
  });

  router.get('/documents/:id', async (req, res) => {
    const document = await prisma.verificationDocument.findFirst({
      where: { id: req.params.id as string, verification: { landlordId: req.user!.id } },
    });
    if (!document) throw notFound('document');
    await sendPrivateFile(res, privateStorage, document);
  });

  return router;
}

// ----- Administrators -----

const ADMIN_INCLUDE = {
  ...REQUEST_INCLUDE,
  landlord: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      _count: { select: { properties: { where: { deletedAt: null } } } },
    },
  },
} satisfies Prisma.LandlordVerificationInclude;

type AdminRow = Prisma.LandlordVerificationGetPayload<{ include: typeof ADMIN_INCLUDE }>;

function toAdminItem(row: AdminRow): AdminVerificationItem {
  return {
    ...toRequest(row, true),
    landlord: {
      id: row.landlord.id,
      name: row.landlord.fullName,
      email: row.landlord.email,
      phone: row.landlord.phone,
      listings: row.landlord._count.properties,
    },
  };
}

const FILTER_WHERE: Record<AdminVerificationFilter, Prisma.LandlordVerificationWhereInput> = {
  open: { status: { in: ['PENDING', 'UNDER_REVIEW', 'INFO_REQUIRED'] } },
  VERIFIED: { status: 'VERIFIED' },
  REJECTED: { status: 'REJECTED' },
  SUSPENDED: { status: 'SUSPENDED' },
  all: {},
};

const LANDLORD_MESSAGES: Record<VerificationDecisionInput['decision'], string> = {
  UNDER_REVIEW: 'An administrator is checking your identity documents.',
  VERIFIED: 'Your identity has been checked. Your listings now show "Identity checked by admin".',
  REJECTED: 'Your identity check was not approved. Reason: {note}',
  INFO_REQUIRED: 'Your identity check needs more information: {note}',
  SUSPENDED: 'Your identity check was suspended. Reason: {note}',
};

export function adminVerificationRouter(privateStorage: PrivateStorage) {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));
  const idOf = (req: Request) => req.params.id as string;

  async function find(id: string) {
    const row = await prisma.landlordVerification.findUnique({
      where: { id },
      include: ADMIN_INCLUDE,
    });
    if (!row) throw notFound('request');
    return row;
  }

  router.get('/verifications', async (req, res) => {
    const { status, page, pageSize } = parseQuery(adminVerificationQuerySchema, req.query);
    const where = FILTER_WHERE[status];
    const keys = Object.keys(FILTER_WHERE) as AdminVerificationFilter[];
    const [rows, total, ...counts] = await Promise.all([
      prisma.landlordVerification.findMany({
        where,
        include: ADMIN_INCLUDE,
        orderBy: [{ submittedAt: status === 'open' ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.landlordVerification.count({ where }),
      ...keys.map((key) => prisma.landlordVerification.count({ where: FILTER_WHERE[key] })),
    ]);
    const body: AdminVerificationList = {
      items: rows.map(toAdminItem),
      total,
      page,
      pageSize,
      counts: Object.fromEntries(keys.map((key, index) => [key, counts[index]])) as Record<
        AdminVerificationFilter,
        number
      >,
    };
    res.json(body);
  });

  router.get('/verifications/:id', async (req, res) => {
    res.json(toAdminItem(await find(idOf(req))));
  });

  router.post(
    '/verifications/:id/decision',
    validate(verificationDecisionSchema),
    async (req, res) => {
      const input = req.body as VerificationDecisionInput;
      const row = await find(idOf(req));
      if (!VERIFICATION_DECISIONS[row.status].includes(input.decision)) {
        throw new AppError(
          409,
          'WRONG_STATE',
          `This request is "${VERIFICATION_STATUS_LABELS[row.status]}", so that is not possible now.`,
        );
      }
      // Only the newest request decides what the landlord's listings show.
      const latest = await prisma.landlordVerification.findFirst({
        where: { landlordId: row.landlordId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true },
      });
      if (latest?.id !== row.id) {
        throw new AppError(
          409,
          'WRONG_STATE',
          'The landlord has sent a newer request. Review that one.',
        );
      }
      const note = 'note' in input ? (input.note ?? null) : null;
      const admin = req.user!;

      const updated = await prisma.$transaction(async (tx) => {
        const { count } = await tx.landlordVerification.updateMany({
          where: { id: row.id, status: row.status },
          data: {
            status: input.decision,
            ...(note !== null && { adminNote: note }),
            reviewedAt: new Date(),
            reviewedById: admin.id,
          },
        });
        if (count === 0) {
          throw new AppError(
            409,
            'WRONG_STATE',
            'Someone else changed this request. Refresh and try again.',
          );
        }
        await tx.verificationEvent.create({
          data: { verificationId: row.id, actorId: admin.id, status: input.decision, note },
        });
        await tx.landlordProfile.update({
          where: { userId: row.landlordId },
          data: { verificationStatus: input.decision },
        });
        await notifyUsers(tx, [row.landlordId], {
          type: 'VERIFICATION_UPDATED',
          text: LANDLORD_MESSAGES[input.decision].replace('{note}', note ?? ''),
          link: '/landlord/verification',
        });
        await logAction(
          tx,
          admin,
          `VERIFICATION_${input.decision}`,
          'LandlordVerification',
          row.id,
          `marked the identity check of ${row.landlord.fullName} as "${VERIFICATION_STATUS_LABELS[input.decision]}"`,
        );
        return tx.landlordVerification.findUniqueOrThrow({
          where: { id: row.id },
          include: ADMIN_INCLUDE,
        });
      });
      res.json(toAdminItem(updated));
    },
  );

  router.get('/verifications/:id/documents/:documentId', async (req, res) => {
    const document = await prisma.verificationDocument.findFirst({
      where: { id: req.params.documentId as string, verificationId: idOf(req) },
    });
    if (!document) throw notFound('document');
    await prisma.$transaction(async (tx) => {
      // Opening someone's identity papers is itself recorded.
      await logAction(
        tx,
        req.user!,
        'VERIFICATION_DOCUMENT_OPENED',
        'LandlordVerification',
        idOf(req),
        `opened the document "${document.fileName}"`,
      );
    });
    await sendPrivateFile(res, privateStorage, document);
  });

  return router;
}
