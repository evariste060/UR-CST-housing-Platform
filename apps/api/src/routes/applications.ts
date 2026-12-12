import type { ApplicationStatus, Prisma, User } from '@prisma/client';
import {
  adminApplicationQuerySchema,
  APPLICATION_STATUS_LABELS,
  applicationActions,
  applicationDecisionSchema,
  applicationNeedsAction,
  applicationQuerySchema,
  applicationReplySchema,
  applySchema,
  OPEN_APPLICATION_STATUSES,
  type ApplicationAction,
  type ApplicationDecisionInput,
  type ApplicationItem,
  type ApplicationList,
  type ApplicationReplyInput,
  type ApplicationScope,
  type NotificationType,
} from '@urcst/shared';
import type { z } from 'zod';
import { Router, type Request } from 'express';
import { prisma } from '../db';
import { logAction, partyOf } from '../lib/audit';
import { AppError, isUniqueViolation } from '../lib/errors';
import { notifyUsers } from '../lib/notify';
import { PUBLIC_LISTING } from '../lib/propertyDto';
import { requireAuth, requireRole } from '../middleware/auth';
import { parseQuery, validate } from '../middleware/validate';

const APPLICATION_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      rentRwf: true,
      availability: true,
      landlordId: true,
      sector: { select: { name: true } },
      landlord: { select: { fullName: true } },
      photos: {
        where: { pendingAdd: false },
        orderBy: [{ isCover: 'desc' }, { position: 'asc' }],
        take: 1,
        select: { url: true },
      },
    },
  },
  student: { select: { fullName: true, phone: true, email: true } },
  events: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { actor: { select: { role: true } } },
  },
} satisfies Prisma.HousingApplicationInclude;

type ApplicationRow = Prisma.HousingApplicationGetPayload<{ include: typeof APPLICATION_INCLUDE }>;
type Side = 'STUDENT' | 'LANDLORD';

const flags = (row: ApplicationRow) => ({
  status: row.status,
  studentConfirmed: row.studentConfirmedAt !== null,
  landlordConfirmed: row.landlordConfirmedAt !== null,
});

function toApplication(row: ApplicationRow, side: Side): ApplicationItem {
  const { property, student } = row;
  return {
    id: row.id,
    message: row.message,
    moveInDate: row.moveInDate?.toISOString().slice(0, 10) ?? null,
    stayMonths: row.stayMonths,
    sharePhone: row.sharePhone,
    shareEmail: row.shareEmail,
    landlordNote: row.landlordNote,
    ...flags(row),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    property: {
      id: property.id,
      title: property.title,
      coverUrl: property.photos[0]?.url ?? null,
      area: property.sector?.name ?? '',
      rentRwf: property.rentRwf,
      availability: property.availability,
    },
    landlord: { name: property.landlord.fullName },
    applicant: {
      name: student.fullName,
      phone: row.sharePhone ? student.phone : null,
      email: row.shareEmail ? student.email : null,
    },
    history: row.events.map((event) => ({
      status: event.status,
      note: event.note,
      by: partyOf(event.actor),
      createdAt: event.createdAt.toISOString(),
    })),
    needsAction: applicationNeedsAction(flags(row), side),
  };
}

const notFound = () =>
  new AppError(404, 'APPLICATION_NOT_FOUND', 'This application could not be found.');
const notAllowed = () =>
  new AppError(
    409,
    'WRONG_STATE',
    'This application has changed, so that is no longer possible. Refresh the page.',
  );

function check(row: ApplicationRow, side: Side, action: ApplicationAction) {
  if (!applicationActions(flags(row), side).includes(action)) throw notAllowed();
}

const CLOSED: ApplicationStatus[] = ['REJECTED', 'WITHDRAWN', 'MOVED_IN'];

function scopeWhere(scope: ApplicationScope, side: Side): Prisma.HousingApplicationWhereInput {
  switch (scope) {
    case 'open':
      return { status: { in: OPEN_APPLICATION_STATUSES } };
    case 'closed':
      return { status: { in: CLOSED } };
    case 'action':
      return side === 'STUDENT'
        ? {
            OR: [{ status: 'INFO_REQUESTED' }, { status: 'ACCEPTED', studentConfirmedAt: null }],
          }
        : {
            OR: [
              { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
              { status: 'ACCEPTED', landlordConfirmedAt: null },
            ],
          };
    default:
      return {};
  }
}

async function listFor(owner: Prisma.HousingApplicationWhereInput, side: Side, query: unknown) {
  const { scope, page, pageSize } = parseQuery(applicationQuerySchema, query);
  const where = { ...owner, ...scopeWhere(scope, side) };
  const count = (key: ApplicationScope) =>
    prisma.housingApplication.count({ where: { ...owner, ...scopeWhere(key, side) } });
  const [rows, total, open, action, closed, all] = await Promise.all([
    prisma.housingApplication.findMany({
      where,
      include: APPLICATION_INCLUDE,
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.housingApplication.count({ where }),
    count('open'),
    count('action'),
    count('closed'),
    count('all'),
  ]);
  const body: ApplicationList = {
    items: rows.map((row) => toApplication(row, side)),
    total,
    page,
    pageSize,
    counts: { open, action, closed, all },
  };
  return body;
}

interface Step {
  data: Prisma.HousingApplicationUpdateManyMutationInput;
  status: ApplicationStatus;
  note?: string | null;
  notify: { userId: string; type: NotificationType; text: string; link: string };
}

/** Changes the status only from the one that was checked, records it and tells the other side. */
async function applyStep(row: ApplicationRow, actor: User, step: Step, side: Side) {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.housingApplication.updateMany({
      where: { id: row.id, status: row.status, updatedAt: row.updatedAt },
      data: step.data,
    });
    if (count === 0) throw notAllowed();
    await tx.applicationEvent.create({
      data: {
        applicationId: row.id,
        actorId: actor.id,
        status: step.status,
        note: step.note ?? null,
      },
    });
    await notifyUsers(tx, [step.notify.userId], step.notify);
    await logAction(
      tx,
      actor,
      `APPLICATION_${step.status}`,
      'HousingApplication',
      row.id,
      `set an application for ${row.property.title} to "${APPLICATION_STATUS_LABELS[step.status]}"`,
    );
  });
  const updated = await prisma.housingApplication.findUniqueOrThrow({
    where: { id: row.id },
    include: APPLICATION_INCLUDE,
  });
  return toApplication(updated, side);
}

/** One side confirms the move. When both have, the application becomes Moved in. */
function moveInStep(row: ApplicationRow, side: Side, actor: User): Step {
  const otherConfirmed = side === 'STUDENT' ? row.landlordConfirmedAt : row.studentConfirmedAt;
  const both = otherConfirmed !== null;
  const now = new Date();
  const data: Prisma.HousingApplicationUpdateManyMutationInput = {
    ...(side === 'STUDENT' ? { studentConfirmedAt: now } : { landlordConfirmedAt: now }),
    ...(both && { status: 'MOVED_IN', activeKey: null }),
  };
  const title = row.property.title;
  if (side === 'STUDENT') {
    return {
      data,
      status: both ? 'MOVED_IN' : 'ACCEPTED',
      note: 'The student confirmed moving in.',
      notify: {
        userId: row.property.landlordId,
        type: 'APPLICATION_UPDATED',
        text: both
          ? `${actor.fullName} moved in to ${title}. If the room is now taken, mark it as occupied.`
          : `${actor.fullName} confirmed moving in to ${title}. Please confirm it too.`,
        link: `/landlord/applications?open=${row.id}`,
      },
    };
  }
  return {
    data,
    status: both ? 'MOVED_IN' : 'ACCEPTED',
    note: 'The landlord confirmed the move.',
    notify: {
      userId: row.studentId,
      type: 'APPLICATION_UPDATED',
      text: both
        ? `Moving in confirmed for ${title}. You can now leave a review as a verified tenant.`
        : `The landlord confirmed you are moving in to ${title}. Please confirm it too.`,
      link: `/student/applications?open=${row.id}`,
    },
  };
}

// ----- Applying, on a listing -----

export function propertyApplicationsRouter() {
  const router = Router();

  router.post(
    '/:id/applications',
    requireAuth,
    requireRole('STUDENT'),
    validate(applySchema),
    async (req, res) => {
      const student = req.user!;
      const input = req.body as z.output<typeof applySchema>;
      const listing = await prisma.property.findFirst({
        where: { id: req.params.id as string, ...PUBLIC_LISTING },
      });
      if (!listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'This listing is not available.');
      if (listing.availability !== 'AVAILABLE') {
        throw new AppError(
          409,
          'LISTING_OCCUPIED',
          'This room is occupied, so it is not taking applications. Ask the landlord about future availability.',
        );
      }
      if (input.sharePhone && !student.phone) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', {
          sharePhone: 'Add a phone number on your Profile page first, or leave this off.',
        });
      }

      try {
        const created = await prisma.$transaction(async (tx) => {
          const row = await tx.housingApplication.create({
            data: {
              propertyId: listing.id,
              studentId: student.id,
              message: input.message,
              moveInDate: input.moveInDate ? new Date(`${input.moveInDate}T00:00:00Z`) : null,
              stayMonths: input.stayMonths ?? null,
              sharePhone: input.sharePhone,
              shareEmail: input.shareEmail,
              activeKey: `${student.id}:${listing.id}`,
            },
          });
          await tx.applicationEvent.create({
            data: { applicationId: row.id, actorId: student.id, status: 'SUBMITTED' },
          });
          await notifyUsers(tx, [listing.landlordId], {
            type: 'APPLICATION_RECEIVED',
            text: `${student.fullName} applied for ${listing.title}.`,
            link: `/landlord/applications?open=${row.id}`,
          });
          return row;
        });
        const row = await prisma.housingApplication.findUniqueOrThrow({
          where: { id: created.id },
          include: APPLICATION_INCLUDE,
        });
        res.status(201).json(toApplication(row, 'STUDENT'));
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new AppError(
            409,
            'APPLICATION_EXISTS',
            'You already have an open application for this room. Find it under My applications.',
          );
        }
        throw error;
      }
    },
  );

  return router;
}

// ----- Students -----

export function studentApplicationsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('STUDENT'));

  async function findMine(req: Request) {
    const row = await prisma.housingApplication.findFirst({
      where: { id: req.params.id as string, studentId: req.user!.id },
      include: APPLICATION_INCLUDE,
    });
    if (!row) throw notFound();
    return row;
  }

  router.get('/', async (req, res) => {
    res.json(await listFor({ studentId: req.user!.id }, 'STUDENT', req.query));
  });

  router.get('/:id', async (req, res) => {
    res.json(toApplication(await findMine(req), 'STUDENT'));
  });

  router.post('/:id/withdraw', async (req, res) => {
    const row = await findMine(req);
    check(row, 'STUDENT', 'withdraw');
    res.json(
      await applyStep(
        row,
        req.user!,
        {
          data: { status: 'WITHDRAWN', activeKey: null },
          status: 'WITHDRAWN',
          notify: {
            userId: row.property.landlordId,
            type: 'APPLICATION_UPDATED',
            text: `${req.user!.fullName} withdrew their application for ${row.property.title}.`,
            link: `/landlord/applications?open=${row.id}`,
          },
        },
        'STUDENT',
      ),
    );
  });

  router.post('/:id/reply', validate(applicationReplySchema), async (req, res) => {
    const row = await findMine(req);
    check(row, 'STUDENT', 'reply');
    const { message } = req.body as ApplicationReplyInput;
    res.json(
      await applyStep(
        row,
        req.user!,
        {
          data: { status: 'UNDER_REVIEW' },
          status: 'UNDER_REVIEW',
          note: message,
          notify: {
            userId: row.property.landlordId,
            type: 'APPLICATION_UPDATED',
            text: `${req.user!.fullName} sent the information you asked for about ${row.property.title}.`,
            link: `/landlord/applications?open=${row.id}`,
          },
        },
        'STUDENT',
      ),
    );
  });

  router.post('/:id/confirm-move-in', async (req, res) => {
    const row = await findMine(req);
    check(row, 'STUDENT', 'confirm-move-in');
    res.json(await applyStep(row, req.user!, moveInStep(row, 'STUDENT', req.user!), 'STUDENT'));
  });

  return router;
}

// ----- Landlords -----

const DECISION_TEXT: Record<ApplicationDecisionInput['decision'], string> = {
  UNDER_REVIEW: 'The landlord is reviewing your application for {title}.',
  INFO_REQUESTED: 'The landlord needs more information about your application for {title}: {note}',
  ACCEPTED:
    'Good news: your application for {title} was accepted. Agree the next steps with the landlord.',
  REJECTED: 'Your application for {title} was not accepted.',
};

export function landlordApplicationsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('LANDLORD'));

  async function findOwned(req: Request) {
    const row = await prisma.housingApplication.findFirst({
      where: { id: req.params.id as string, property: { landlordId: req.user!.id } },
      include: APPLICATION_INCLUDE,
    });
    if (!row) throw notFound();
    return row;
  }

  router.get('/', async (req, res) => {
    res.json(await listFor({ property: { landlordId: req.user!.id } }, 'LANDLORD', req.query));
  });

  router.get('/:id', async (req, res) => {
    res.json(toApplication(await findOwned(req), 'LANDLORD'));
  });

  router.post('/:id/decision', validate(applicationDecisionSchema), async (req, res) => {
    const row = await findOwned(req);
    const input = req.body as ApplicationDecisionInput;
    const action: Record<ApplicationDecisionInput['decision'], ApplicationAction> = {
      UNDER_REVIEW: 'start-review',
      INFO_REQUESTED: 'request-info',
      ACCEPTED: 'accept',
      REJECTED: 'reject',
    };
    check(row, 'LANDLORD', action[input.decision]);
    const note = 'note' in input ? input.note || null : null;
    let text = DECISION_TEXT[input.decision]
      .replace('{title}', row.property.title)
      .replace('{note}', note ?? '');
    if (note && input.decision !== 'INFO_REQUESTED') text += ` Note: ${note}`;

    res.json(
      await applyStep(
        row,
        req.user!,
        {
          data: {
            status: input.decision,
            ...(note !== null && { landlordNote: note }),
            ...(input.decision === 'REJECTED' && { activeKey: null }),
          },
          status: input.decision,
          note,
          notify: {
            userId: row.studentId,
            type:
              input.decision === 'UNDER_REVIEW' ? 'APPLICATION_UPDATED' : 'APPLICATION_DECISION',
            text,
            link: `/student/applications?open=${row.id}`,
          },
        },
        'LANDLORD',
      ),
    );
  });

  router.post('/:id/confirm-move-in', async (req, res) => {
    const row = await findOwned(req);
    check(row, 'LANDLORD', 'confirm-move-in');
    res.json(await applyStep(row, req.user!, moveInStep(row, 'LANDLORD', req.user!), 'LANDLORD'));
  });

  return router;
}

// ----- Administrators: read only -----

export function adminApplicationsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/applications', async (req, res) => {
    const { status, page, pageSize } = parseQuery(adminApplicationQuerySchema, req.query);
    const where = status === 'all' ? {} : { status };
    const [rows, total, grouped] = await Promise.all([
      prisma.housingApplication.findMany({
        where,
        include: APPLICATION_INCLUDE,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.housingApplication.count({ where }),
      prisma.housingApplication.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    res.json({
      items: rows.map((row) => toApplication(row, 'LANDLORD')),
      total,
      page,
      pageSize,
      counts: Object.fromEntries(grouped.map((group) => [group.status, group._count._all])),
    });
  });

  return router;
}
