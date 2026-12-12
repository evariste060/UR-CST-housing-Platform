import type { Prisma, ViewingStatus } from '@prisma/client';
import {
  ACTIVE_VIEWING_STATUSES,
  addDays,
  adminViewingQuerySchema,
  bookViewingSchema,
  kigaliMoment,
  kigaliToday,
  proposeViewingSchema,
  VIEWING_DAYS_AHEAD,
  VIEWING_MINUTES,
  viewingActions,
  viewingCalendarQuerySchema,
  viewingNoteSchema,
  viewingOutcomeSchema,
  viewingQuerySchema,
  viewingSlotsSchema,
  viewingTimeProblem,
  type BookViewingInput,
  type Paginated,
  type Party,
  type ProposeViewingInput,
  type ViewingAction,
  type ViewingItem,
  type ViewingList,
  type ViewingNoteInput,
  type ViewingOutcomeInput,
  type ViewingScope,
  type ViewingSlot,
  type ViewingSlotsInput,
} from '@urcst/shared';
import type { User } from '@prisma/client';
import { Router, type Request } from 'express';
import { prisma } from '../db';
import { partyOf } from '../lib/audit';
import { AppError, isUniqueViolation } from '../lib/errors';
import { notifyUsers } from '../lib/notify';
import { PUBLIC_LISTING } from '../lib/propertyDto';
import { formatKigali } from '../lib/time';
import { requireAuth, requireRole } from '../middleware/auth';
import { parseQuery, validate } from '../middleware/validate';

type Tx = Prisma.TransactionClient;

const VIEWING_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      landmark: true,
      sector: { select: { name: true } },
      photos: {
        where: { pendingAdd: false },
        orderBy: [{ isCover: 'desc' }, { position: 'asc' }],
        take: 1,
        select: { url: true },
      },
    },
  },
  student: { select: { fullName: true } },
  landlord: {
    select: { fullName: true, phone: true, landlordProfile: { select: { allowPhone: true } } },
  },
  events: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { actor: { select: { role: true } } },
  },
} satisfies Prisma.ViewingAppointmentInclude;

type ViewingRow = Prisma.ViewingAppointmentGetPayload<{ include: typeof VIEWING_INCLUDE }>;

export function toViewing(row: ViewingRow): ViewingItem {
  const { property, landlord } = row;
  const sharePhone = row.status === 'CONFIRMED' && landlord.landlordProfile?.allowPhone !== false;
  return {
    id: row.id,
    status: row.status,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    proposedStartsAt: row.proposedStartsAt?.toISOString() ?? null,
    proposedBy: row.proposedBy,
    message: row.message,
    landlordNote: row.landlordNote,
    createdAt: row.createdAt.toISOString(),
    property: {
      id: property.id,
      title: property.title,
      coverUrl: property.photos[0]?.url ?? null,
      area: property.sector?.name ?? '',
      landmark: property.landmark,
    },
    student: { name: row.student.fullName },
    landlord: { name: landlord.fullName, phone: sharePhone ? landlord.phone : null },
    history: row.events.map((event) => ({
      status: event.status,
      note: event.note,
      startsAt: event.startsAt?.toISOString() ?? null,
      by: partyOf(event.actor),
      createdAt: event.createdAt.toISOString(),
    })),
  };
}

const notFound = () => new AppError(404, 'VIEWING_NOT_FOUND', 'This viewing could not be found.');
const conflict = (message: string) => new AppError(409, 'VIEWING_CONFLICT', message);
const notAllowed = () =>
  new AppError(
    409,
    'WRONG_STATE',
    'This viewing has changed, so that is no longer possible. Refresh the page.',
  );

const endOf = (startsAt: Date) => new Date(startsAt.getTime() + VIEWING_MINUTES * 60_000);
const activeKey = (studentId: string, propertyId: string) => `${studentId}:${propertyId}`;
const confirmedKey = (landlordId: string, startsAt: Date) =>
  `${landlordId}:${startsAt.toISOString()}`;

function momentOf({ date, time }: { date: string; time: string }) {
  const startsAt = kigaliMoment(date, time);
  const problem = viewingTimeProblem(startsAt);
  if (problem) throw new AppError(400, 'VALIDATION_ERROR', problem, { date: problem });
  return startsAt;
}

/** Whether the landlord already has a confirmed viewing then, apart from `except`. */
async function landlordBusy(landlordId: string, startsAt: Date, except?: string) {
  const found = await prisma.viewingAppointment.findFirst({
    where: { landlordId, status: 'CONFIRMED', startsAt, ...(except && { id: { not: except } }) },
    select: { id: true },
  });
  return found !== null;
}

function checkAction(row: ViewingRow, side: Party, action: ViewingAction) {
  if (!viewingActions(toViewing(row), side).includes(action)) throw notAllowed();
}

interface Change {
  data: Prisma.ViewingAppointmentUpdateManyMutationInput;
  event: { status: ViewingStatus; note?: string | null; startsAt?: Date | null };
  notify: {
    userId: string;
    type: Parameters<typeof notifyUsers>[2]['type'];
    text: string;
    link: string;
  };
}

/**
 * Applies a change only if the viewing still has the status that was checked, so two quick
 * clicks or two people cannot both act on it. A clash on a confirmed time answers 409.
 */
async function applyChange(row: ViewingRow, actor: User, change: Change) {
  try {
    await prisma.$transaction(async (tx: Tx) => {
      const { count } = await tx.viewingAppointment.updateMany({
        where: { id: row.id, status: row.status, updatedAt: row.updatedAt },
        data: change.data,
      });
      if (count === 0) throw notAllowed();
      await tx.viewingEvent.create({
        data: {
          appointmentId: row.id,
          actorId: actor.id,
          status: change.event.status,
          note: change.event.note ?? null,
          startsAt: change.event.startsAt ?? null,
        },
      });
      await notifyUsers(tx, [change.notify.userId], change.notify);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict('There is already a confirmed viewing at that time. Choose another time.');
    }
    throw error;
  }
  return toViewing(
    await prisma.viewingAppointment.findUniqueOrThrow({
      where: { id: row.id },
      include: VIEWING_INCLUDE,
    }),
  );
}

// ----- Lists -----

function scopeWhere(scope: ViewingScope, now = new Date()): Prisma.ViewingAppointmentWhereInput {
  const soon = new Date(now.getTime() - VIEWING_MINUTES * 60_000);
  const ahead: Prisma.ViewingAppointmentWhereInput = {
    status: { in: ACTIVE_VIEWING_STATUSES },
    OR: [{ startsAt: { gte: soon } }, { proposedStartsAt: { gte: now } }],
  };
  switch (scope) {
    case 'upcoming':
      return ahead;
    case 'requests':
      return { status: { in: ['PENDING', 'RESCHEDULE_REQUESTED'] } };
    case 'past':
      return { NOT: ahead };
    default:
      return {};
  }
}

const SCOPE_ORDER: Record<ViewingScope, Prisma.ViewingAppointmentOrderByWithRelationInput[]> = {
  upcoming: [{ startsAt: 'asc' }, { id: 'asc' }],
  requests: [{ startsAt: 'asc' }, { id: 'asc' }],
  past: [{ startsAt: 'desc' }, { id: 'asc' }],
  all: [{ createdAt: 'desc' }, { id: 'asc' }],
};

async function listFor(owner: Prisma.ViewingAppointmentWhereInput, query: unknown) {
  const { scope, page, pageSize } = parseQuery(viewingQuerySchema, query);
  const where = { ...owner, ...scopeWhere(scope) };
  const count = (key: ViewingScope) =>
    prisma.viewingAppointment.count({ where: { ...owner, ...scopeWhere(key) } });
  const [rows, total, upcoming, requests, past, all] = await Promise.all([
    prisma.viewingAppointment.findMany({
      where,
      include: VIEWING_INCLUDE,
      orderBy: SCOPE_ORDER[scope],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.viewingAppointment.count({ where }),
    count('upcoming'),
    count('requests'),
    count('past'),
    count('all'),
  ]);
  const body: ViewingList = {
    items: rows.map(toViewing),
    total,
    page,
    pageSize,
    counts: { upcoming, requests, past, all },
  };
  return body;
}

// ----- Booking, on a listing -----

/** Times the landlord offered, minus those already held by another viewing. */
async function openSlots(landlordId: string, now = new Date()): Promise<ViewingSlot[]> {
  const until = kigaliMoment(addDays(kigaliToday(now), VIEWING_DAYS_AHEAD), '23:59');
  const earliest = new Date(now.getTime() + 60 * 60 * 1000);
  const [slots, taken] = await Promise.all([
    prisma.viewingSlot.findMany({
      where: { landlordId, startsAt: { gt: earliest, lte: until } },
      orderBy: { startsAt: 'asc' },
    }),
    prisma.viewingAppointment.findMany({
      where: { landlordId, status: { in: ACTIVE_VIEWING_STATUSES }, startsAt: { gt: earliest } },
      select: { startsAt: true },
    }),
  ]);
  const held = new Set(taken.map(({ startsAt }) => startsAt.getTime()));
  return slots
    .filter(({ startsAt }) => !held.has(startsAt.getTime()))
    .map(({ id, startsAt }) => ({ id, startsAt: startsAt.toISOString() }));
}

export function propertyViewingsRouter() {
  const router = Router();

  router.get('/:id/viewing-slots', async (req, res) => {
    const listing = await prisma.property.findFirst({
      where: { id: req.params.id as string, ...PUBLIC_LISTING },
      select: { landlordId: true },
    });
    if (!listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'This listing is not available.');
    res.json({ items: await openSlots(listing.landlordId) });
  });

  router.post(
    '/:id/viewings',
    requireAuth,
    requireRole('STUDENT'),
    validate(bookViewingSchema),
    async (req, res) => {
      const student = req.user!;
      const input = req.body as BookViewingInput;
      const listing = await prisma.property.findFirst({
        where: { id: req.params.id as string, ...PUBLIC_LISTING },
      });
      if (!listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'This listing is not available.');
      if (listing.availability !== 'AVAILABLE') {
        throw conflict(
          'This room is occupied, so viewings are not open. Ask the landlord about future availability instead.',
        );
      }
      const startsAt = momentOf(input);

      const slots = await openSlots(listing.landlordId);
      const offersSlots = await prisma.viewingSlot.count({
        where: { landlordId: listing.landlordId, startsAt: { gt: new Date() } },
      });
      if (offersSlots > 0 && !slots.some((slot) => slot.startsAt === startsAt.toISOString())) {
        throw conflict('That time is no longer free. Choose one of the times the landlord offers.');
      }
      if (await landlordBusy(listing.landlordId, startsAt)) {
        throw conflict('The landlord is not free at that time. Choose another time.');
      }
      const clash = await prisma.viewingAppointment.findFirst({
        where: { studentId: student.id, startsAt, status: { in: ACTIVE_VIEWING_STATUSES } },
        select: { id: true },
      });
      if (clash) throw conflict('You already have a viewing at that time. Choose another time.');

      try {
        const created = await prisma.$transaction(async (tx) => {
          const row = await tx.viewingAppointment.create({
            data: {
              propertyId: listing.id,
              studentId: student.id,
              landlordId: listing.landlordId,
              startsAt,
              endsAt: endOf(startsAt),
              message: input.message || null,
              activeKey: activeKey(student.id, listing.id),
            },
          });
          await tx.viewingEvent.create({
            data: { appointmentId: row.id, actorId: student.id, status: 'PENDING', startsAt },
          });
          await notifyUsers(tx, [listing.landlordId], {
            type: 'VIEWING_REQUESTED',
            text: `${student.fullName} asked to view ${listing.title} on ${formatKigali(startsAt)}.`,
            link: `/landlord/viewings?open=${row.id}`,
          });
          return row;
        });
        const row = await prisma.viewingAppointment.findUniqueOrThrow({
          where: { id: created.id },
          include: VIEWING_INCLUDE,
        });
        res.status(201).json(toViewing(row));
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw conflict(
            'You already have a viewing booked for this room. Find it under My viewings.',
          );
        }
        throw error;
      }
    },
  );

  return router;
}

// ----- Students -----

export function studentViewingsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('STUDENT'));

  async function findMine(req: Request) {
    const row = await prisma.viewingAppointment.findFirst({
      where: { id: req.params.id as string, studentId: req.user!.id },
      include: VIEWING_INCLUDE,
    });
    if (!row) throw notFound();
    return row;
  }

  router.get('/', async (req, res) => {
    res.json(await listFor({ studentId: req.user!.id }, req.query));
  });

  router.get('/:id', async (req, res) => {
    res.json(toViewing(await findMine(req)));
  });

  router.post('/:id/cancel', validate(viewingNoteSchema), async (req, res) => {
    const row = await findMine(req);
    checkAction(row, 'STUDENT', 'cancel');
    const { note } = req.body as ViewingNoteInput;
    res.json(
      await applyChange(row, req.user!, {
        data: {
          status: 'CANCELLED',
          activeKey: null,
          confirmedKey: null,
          proposedStartsAt: null,
          proposedBy: null,
        },
        event: { status: 'CANCELLED', note },
        notify: {
          userId: row.landlordId,
          type: 'VIEWING_CANCELLED',
          text: `${req.user!.fullName} cancelled the viewing of ${row.property.title} on ${formatKigali(row.startsAt)}.`,
          link: `/landlord/viewings?open=${row.id}`,
        },
      }),
    );
  });

  router.post('/:id/reschedule', validate(proposeViewingSchema), async (req, res) => {
    const row = await findMine(req);
    checkAction(row, 'STUDENT', 'reschedule');
    const input = req.body as ProposeViewingInput;
    const proposed = momentOf(input);
    if (await landlordBusy(row.landlordId, proposed, row.id)) {
      throw conflict('The landlord is not free at that time. Choose another time.');
    }
    res.json(
      await applyChange(row, req.user!, {
        data: {
          status: 'RESCHEDULE_REQUESTED',
          proposedStartsAt: proposed,
          proposedBy: 'STUDENT',
          confirmedKey: null,
        },
        event: { status: 'RESCHEDULE_REQUESTED', note: input.note, startsAt: proposed },
        notify: {
          userId: row.landlordId,
          type: 'VIEWING_RESCHEDULE',
          text: `${req.user!.fullName} asked to move the viewing of ${row.property.title} to ${formatKigali(proposed)}.`,
          link: `/landlord/viewings?open=${row.id}`,
        },
      }),
    );
  });

  router.post('/:id/accept-proposal', async (req, res) => {
    const row = await findMine(req);
    checkAction(row, 'STUDENT', 'accept-proposal');
    const startsAt = row.proposedStartsAt!;
    res.json(
      await applyChange(row, req.user!, {
        data: {
          status: 'CONFIRMED',
          startsAt,
          endsAt: endOf(startsAt),
          proposedStartsAt: null,
          proposedBy: null,
          confirmedKey: confirmedKey(row.landlordId, startsAt),
          reminderSentAt: null,
        },
        event: { status: 'CONFIRMED', startsAt },
        notify: {
          userId: row.landlordId,
          type: 'VIEWING_CONFIRMED',
          text: `${req.user!.fullName} accepted the new time for ${row.property.title}: ${formatKigali(startsAt)}.`,
          link: `/landlord/viewings?open=${row.id}`,
        },
      }),
    );
  });

  return router;
}

// ----- Landlords -----

export function landlordViewingsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('LANDLORD'));

  async function findOwned(req: Request) {
    const row = await prisma.viewingAppointment.findFirst({
      where: { id: req.params.id as string, landlordId: req.user!.id },
      include: VIEWING_INCLUDE,
    });
    if (!row) throw notFound();
    return row;
  }

  router.get('/', async (req, res) => {
    res.json(await listFor({ landlordId: req.user!.id }, req.query));
  });

  router.get('/calendar', async (req, res) => {
    const { from } = parseQuery(viewingCalendarQuerySchema, req.query);
    const start = kigaliMoment(from, '00:00');
    const end = kigaliMoment(addDays(from, 7), '00:00');
    const landlordId = req.user!.id;
    const [rows, slots] = await Promise.all([
      prisma.viewingAppointment.findMany({
        where: {
          landlordId,
          status: { in: [...ACTIVE_VIEWING_STATUSES, 'COMPLETED', 'NO_SHOW'] },
          OR: [
            { startsAt: { gte: start, lt: end } },
            { proposedStartsAt: { gte: start, lt: end } },
          ],
        },
        include: VIEWING_INCLUDE,
        orderBy: { startsAt: 'asc' },
      }),
      prisma.viewingSlot.findMany({
        where: { landlordId, startsAt: { gte: start, lt: end } },
        orderBy: { startsAt: 'asc' },
      }),
    ]);
    res.json({
      from,
      items: rows.map(toViewing),
      slots: slots.map(({ id, startsAt }) => ({ id, startsAt: startsAt.toISOString() })),
    });
  });

  router.get('/slots', async (req, res) => {
    const rows = await prisma.viewingSlot.findMany({
      where: { landlordId: req.user!.id, startsAt: { gt: new Date() } },
      orderBy: { startsAt: 'asc' },
      take: 200,
    });
    const body: Paginated<ViewingSlot> = {
      items: rows.map(({ id, startsAt }) => ({ id, startsAt: startsAt.toISOString() })),
      total: rows.length,
      page: 1,
      pageSize: rows.length,
    };
    res.json(body);
  });

  router.post('/slots', validate(viewingSlotsSchema), async (req, res) => {
    const { date, times } = req.body as ViewingSlotsInput;
    const moments = [...new Set(times)].map((time) => momentOf({ date, time }));
    const { count } = await prisma.viewingSlot.createMany({
      data: moments.map((startsAt) => ({ landlordId: req.user!.id, startsAt })),
      skipDuplicates: true,
    });
    res.status(201).json({ added: count });
  });

  router.delete('/slots/:id', async (req, res) => {
    const { count } = await prisma.viewingSlot.deleteMany({
      where: { id: req.params.id as string, landlordId: req.user!.id },
    });
    if (count === 0) throw new AppError(404, 'NOT_FOUND', 'This time could not be found.');
    res.json({ ok: true });
  });

  router.get('/:id', async (req, res) => {
    res.json(toViewing(await findOwned(req)));
  });

  router.post('/:id/confirm', async (req, res) => {
    const row = await findOwned(req);
    checkAction(row, 'LANDLORD', 'confirm');
    const startsAt =
      row.proposedBy === 'STUDENT' && row.proposedStartsAt ? row.proposedStartsAt : row.startsAt;
    if (await landlordBusy(row.landlordId, startsAt, row.id)) {
      throw conflict(
        'You already have a confirmed viewing at that time. Suggest another time instead.',
      );
    }
    res.json(
      await applyChange(row, req.user!, {
        data: {
          status: 'CONFIRMED',
          startsAt,
          endsAt: endOf(startsAt),
          proposedStartsAt: null,
          proposedBy: null,
          confirmedKey: confirmedKey(row.landlordId, startsAt),
          reminderSentAt: null,
        },
        event: { status: 'CONFIRMED', startsAt },
        notify: {
          userId: row.studentId,
          type: 'VIEWING_CONFIRMED',
          text: `Viewing confirmed: ${row.property.title} on ${formatKigali(startsAt)}.`,
          link: `/student/viewings?open=${row.id}`,
        },
      }),
    );
  });

  router.post('/:id/reject', validate(viewingNoteSchema), async (req, res) => {
    const row = await findOwned(req);
    checkAction(row, 'LANDLORD', 'reject');
    const { note } = req.body as ViewingNoteInput;
    res.json(
      await applyChange(row, req.user!, {
        data: {
          status: 'REJECTED',
          landlordNote: note || null,
          activeKey: null,
          confirmedKey: null,
          proposedStartsAt: null,
          proposedBy: null,
        },
        event: { status: 'REJECTED', note },
        notify: {
          userId: row.studentId,
          type: 'VIEWING_REJECTED',
          text: note
            ? `The landlord declined your viewing of ${row.property.title}. Note: ${note}`
            : `The landlord declined your viewing of ${row.property.title}.`,
          link: `/student/viewings?open=${row.id}`,
        },
      }),
    );
  });

  router.post('/:id/propose', validate(proposeViewingSchema), async (req, res) => {
    const row = await findOwned(req);
    checkAction(row, 'LANDLORD', 'propose');
    const input = req.body as ProposeViewingInput;
    const proposed = momentOf(input);
    if (await landlordBusy(row.landlordId, proposed, row.id)) {
      throw conflict('You already have a confirmed viewing at that time. Choose another time.');
    }
    res.json(
      await applyChange(row, req.user!, {
        data: {
          status: 'RESCHEDULE_REQUESTED',
          proposedStartsAt: proposed,
          proposedBy: 'LANDLORD',
          landlordNote: input.note || null,
          confirmedKey: null,
        },
        event: { status: 'RESCHEDULE_REQUESTED', note: input.note, startsAt: proposed },
        notify: {
          userId: row.studentId,
          type: 'VIEWING_RESCHEDULE',
          text: `The landlord suggested a new time to view ${row.property.title}: ${formatKigali(proposed)}.`,
          link: `/student/viewings?open=${row.id}`,
        },
      }),
    );
  });

  router.post('/:id/cancel', validate(viewingNoteSchema), async (req, res) => {
    const row = await findOwned(req);
    checkAction(row, 'LANDLORD', 'landlord-cancel');
    const { note } = req.body as ViewingNoteInput;
    res.json(
      await applyChange(row, req.user!, {
        data: {
          status: 'CANCELLED',
          landlordNote: note || null,
          activeKey: null,
          confirmedKey: null,
        },
        event: { status: 'CANCELLED', note },
        notify: {
          userId: row.studentId,
          type: 'VIEWING_CANCELLED',
          text: `The landlord cancelled your viewing of ${row.property.title} on ${formatKigali(row.startsAt)}.`,
          link: `/student/viewings?open=${row.id}`,
        },
      }),
    );
  });

  router.post('/:id/outcome', validate(viewingOutcomeSchema), async (req, res) => {
    const row = await findOwned(req);
    checkAction(row, 'LANDLORD', 'outcome');
    const { outcome } = req.body as ViewingOutcomeInput;
    res.json(
      await applyChange(row, req.user!, {
        data: { status: outcome, activeKey: null, confirmedKey: null },
        event: { status: outcome },
        notify: {
          userId: row.studentId,
          type: 'VIEWING_UPDATED',
          text:
            outcome === 'COMPLETED'
              ? `Viewing completed: ${row.property.title}. You can now leave a review of what you saw.`
              : `The landlord marked that you did not attend the viewing of ${row.property.title}.`,
          link: `/student/viewings?open=${row.id}`,
        },
      }),
    );
  });

  return router;
}

// ----- Administrators -----

export function adminViewingsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/viewings', async (req, res) => {
    const { status, page, pageSize } = parseQuery(adminViewingQuerySchema, req.query);
    const where = status === 'all' ? {} : { status };
    const [rows, total, grouped] = await Promise.all([
      prisma.viewingAppointment.findMany({
        where,
        include: VIEWING_INCLUDE,
        orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.viewingAppointment.count({ where }),
      prisma.viewingAppointment.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    res.json({
      items: rows.map(toViewing),
      total,
      page,
      pageSize,
      counts: Object.fromEntries(grouped.map((group) => [group.status, group._count._all])),
    });
  });

  return router;
}
