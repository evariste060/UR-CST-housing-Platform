import type { Prisma } from '@prisma/client';
import {
  compatibility,
  contentReportSchema,
  roommateBrowseQuerySchema,
  roommateMessageSchema,
  roommateProfileSchema,
  roommateRequestSchema,
  roommateRespondSchema,
  roommateStatusSchema,
  type ConnectionState,
  type ContentReportInput,
  type MatchablePreferences,
  type MyRoommateProfile,
  type RoommateMatch,
  type RoommateMatchList,
  type RoommateMessageInput,
  type RoommateProfileDto,
  type RoommateProfileInput,
  type RoommateRequestItem,
  type RoommateRequests,
  type RoommateThread,
} from '@urcst/shared';
import { Router, type Request } from 'express';
import type { z } from 'zod';
import { prisma } from '../db';
import { AppError, isUniqueViolation } from '../lib/errors';
import { notifyAdmins, notifyUsers } from '../lib/notify';
import type { Storage } from '../lib/storage';
import { requireAuth, requireRole } from '../middleware/auth';
import { photoExtension, uploadPhotos } from '../middleware/upload';
import { parseQuery, validate } from '../middleware/validate';
import { shortName } from './reviews';

const PROFILE_INCLUDE = {
  user: { select: { fullName: true, status: true } },
  area: { select: { name: true } },
} satisfies Prisma.RoommateProfileInclude;

type ProfileRow = Prisma.RoommateProfileGetPayload<{ include: typeof PROFILE_INCLUDE }>;

/** Profiles other students can see: on, not hidden by an administrator, account active. */
const VISIBLE = {
  status: 'ACTIVE',
  hiddenAt: null,
  user: { status: 'ACTIVE' },
} satisfies Prisma.RoommateProfileWhereInput;

function preferences(row: ProfileRow): MatchablePreferences {
  return {
    budgetMin: row.budgetMin,
    budgetMax: row.budgetMax,
    areaCode: row.areaCode,
    roomType: row.roomType,
    moveInDate: row.moveInDate.toISOString().slice(0, 10),
    sharing: row.sharing,
    sleep: row.sleep,
    tidiness: row.tidiness,
    noise: row.noise,
    guests: row.guests,
    smoking: row.smoking,
  };
}

/** Never includes an email address or phone number. */
function toProfile(row: ProfileRow): RoommateProfileDto {
  return {
    userId: row.userId,
    name: shortName(row.user.fullName),
    intro: row.intro,
    areaName: row.area?.name ?? null,
    photoUrl: row.photoUrl,
    updatedAt: row.updatedAt.toISOString(),
    ...preferences(row),
  };
}

function toMine(row: ProfileRow): MyRoommateProfile {
  return {
    ...toProfile(row),
    status: row.status,
    hidden: row.hiddenAt !== null,
    hiddenReason: row.hiddenReason,
  };
}

const pairKey = (a: string, b: string) => [a, b].sort().join(':');

const noProfile = () =>
  new AppError(
    409,
    'NO_ROOMMATE_PROFILE',
    'Create your roommate profile first, so we can show students who fit with you.',
  );
const profileNotFound = () =>
  new AppError(404, 'PROFILE_NOT_FOUND', 'This roommate profile is not available.');
const requestNotFound = () =>
  new AppError(404, 'REQUEST_NOT_FOUND', 'This request could not be found.');

const REQUEST_INCLUDE = {
  from: { select: { id: true, fullName: true, roommateProfile: { select: { photoUrl: true } } } },
  to: { select: { id: true, fullName: true, roommateProfile: { select: { photoUrl: true } } } },
  messages: { orderBy: { createdAt: 'desc' }, take: 1 },
} satisfies Prisma.RoommateRequestInclude;

type RequestRow = Prisma.RoommateRequestGetPayload<{ include: typeof REQUEST_INCLUDE }>;

function toRequestItem(row: RequestRow, me: string): RoommateRequestItem {
  const sent = row.fromId === me;
  const other = sent ? row.to : row.from;
  const last = row.messages[0];
  return {
    id: row.id,
    status: row.status,
    direction: sent ? 'sent' : 'received',
    message: row.message,
    createdAt: row.createdAt.toISOString(),
    respondedAt: row.respondedAt?.toISOString() ?? null,
    other: {
      userId: other.id,
      name: shortName(other.fullName),
      photoUrl: other.roommateProfile?.photoUrl ?? null,
    },
    lastMessage:
      last && (row.status === 'ACCEPTED' || row.status === 'ENDED')
        ? { body: last.body, mine: last.senderId === me, createdAt: last.createdAt.toISOString() }
        : null,
  };
}

async function connections(me: string) {
  const rows = await prisma.roommateRequest.findMany({
    where: { pairKey: { not: null }, OR: [{ fromId: me }, { toId: me }] },
    select: { id: true, fromId: true, toId: true, status: true },
  });
  const map = new Map<string, ConnectionState>();
  for (const row of rows) {
    const other = row.fromId === me ? row.toId : row.fromId;
    const status =
      row.status === 'ACCEPTED' ? 'connected' : row.fromId === me ? 'sent' : 'received';
    map.set(other, { status, requestId: row.id });
  }
  return map;
}

export function roommatesRouter(storage: Storage) {
  const router = Router();
  router.use(requireAuth, requireRole('STUDENT'));

  async function myProfile(userId: string) {
    return prisma.roommateProfile.findUnique({ where: { userId }, include: PROFILE_INCLUDE });
  }

  // ----- My profile -----

  router.get('/profile', async (req, res) => {
    const row = await myProfile(req.user!.id);
    res.json(row ? toMine(row) : null);
  });

  router.put('/profile', validate(roommateProfileSchema), async (req, res) => {
    const input = req.body as RoommateProfileInput;
    if (input.areaCode) {
      const sector = await prisma.area.findFirst({
        where: { code: input.areaCode, level: 'SECTOR' },
        select: { code: true },
      });
      if (!sector) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', {
          areaCode: 'Choose an area from the list.',
        });
      }
    }
    const data = {
      intro: input.intro,
      budgetMin: input.budgetMin,
      budgetMax: input.budgetMax,
      areaCode: input.areaCode,
      roomType: input.roomType,
      moveInDate: new Date(`${input.moveInDate}T00:00:00Z`),
      sharing: input.sharing,
      sleep: input.sleep,
      tidiness: input.tidiness,
      noise: input.noise,
      guests: input.guests,
      smoking: input.smoking,
    };
    const row = await prisma.roommateProfile.upsert({
      where: { userId: req.user!.id },
      create: { ...data, userId: req.user!.id },
      update: data,
      include: PROFILE_INCLUDE,
    });
    res.json(toMine(row));
  });

  router.patch('/profile/status', validate(roommateStatusSchema), async (req, res) => {
    const { status } = req.body as z.infer<typeof roommateStatusSchema>;
    const existing = await myProfile(req.user!.id);
    if (!existing) throw noProfile();
    const row = await prisma.roommateProfile.update({
      where: { userId: req.user!.id },
      data: { status },
      include: PROFILE_INCLUDE,
    });
    res.json(toMine(row));
  });

  router.post('/profile/photo', uploadPhotos, async (req, res) => {
    const existing = await myProfile(req.user!.id);
    if (!existing) throw noProfile();
    const file = (req.files as Express.Multer.File[] | undefined)?.[0];
    const extension = file && photoExtension(file.buffer);
    if (!file || !extension) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Use a JPG, PNG or WebP photo.', {
        photos: 'Use a JPG, PNG or WebP photo.',
      });
    }
    const url = await storage.save(file.buffer, extension);
    if (existing.photoUrl) await storage.remove(existing.photoUrl);
    const row = await prisma.roommateProfile.update({
      where: { userId: req.user!.id },
      data: { photoUrl: url },
      include: PROFILE_INCLUDE,
    });
    res.json(toMine(row));
  });

  router.delete('/profile/photo', async (req, res) => {
    const existing = await myProfile(req.user!.id);
    if (!existing) throw noProfile();
    if (existing.photoUrl) await storage.remove(existing.photoUrl);
    const row = await prisma.roommateProfile.update({
      where: { userId: req.user!.id },
      data: { photoUrl: null },
      include: PROFILE_INCLUDE,
    });
    res.json(toMine(row));
  });

  // ----- Matches -----

  router.get('/matches', async (req, res) => {
    const query = parseQuery(roommateBrowseQuerySchema, req.query);
    const me = req.user!.id;
    const mine = await myProfile(me);
    if (!mine) throw noProfile();

    const candidates = await prisma.roommateProfile.findMany({
      where: {
        ...VISIBLE,
        userId: { not: me },
        ...(query.maxBudget !== undefined && { budgetMin: { lte: query.maxBudget } }),
        ...(query.areaCode && { areaCode: query.areaCode }),
        ...(query.roomType && { roomType: query.roomType }),
        ...(query.sharing && { sharing: query.sharing }),
      },
      include: PROFILE_INCLUDE,
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });
    const linked = await connections(me);
    const scored = candidates
      .map((row): RoommateMatch => ({
        ...toProfile(row),
        compatibility: compatibility(preferences(mine), preferences(row)),
        connection: linked.get(row.userId) ?? { status: 'none' },
      }))
      .filter((match) => match.compatibility.score >= query.minScore)
      .sort((a, b) => b.compatibility.score - a.compatibility.score);

    const start = (query.page - 1) * query.pageSize;
    const body: RoommateMatchList = {
      items: scored.slice(start, start + query.pageSize),
      total: scored.length,
      page: query.page,
      pageSize: query.pageSize,
    };
    res.json(body);
  });

  router.get('/profiles/:userId', async (req, res) => {
    const me = req.user!.id;
    const [mine, row] = await Promise.all([
      myProfile(me),
      prisma.roommateProfile.findFirst({
        where: { ...VISIBLE, userId: req.params.userId as string, NOT: { userId: me } },
        include: PROFILE_INCLUDE,
      }),
    ]);
    if (!row) throw profileNotFound();
    if (!mine) throw noProfile();
    const match: RoommateMatch = {
      ...toProfile(row),
      compatibility: compatibility(preferences(mine), preferences(row)),
      connection: (await connections(me)).get(row.userId) ?? { status: 'none' },
    };
    res.json(match);
  });

  router.post('/profiles/:userId/report', validate(contentReportSchema), async (req, res) => {
    const { reason, details } = req.body as ContentReportInput;
    const target = req.params.userId as string;
    if (target === req.user!.id) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'You cannot make a claim about your own profile.',
      );
    }
    const row = await prisma.roommateProfile.findUnique({ where: { userId: target } });
    if (!row) throw profileNotFound();
    try {
      await prisma.$transaction(async (tx) => {
        await tx.contentReport.create({
          data: {
            reporterId: req.user!.id,
            roommateProfileId: target,
            reason,
            details: details || null,
          },
        });
        await notifyAdmins(tx, {
          type: 'CONTENT_REPORTED',
          text: 'A claim was made about a roommate profile.',
          link: '/admin/reports?tab=content',
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(
          409,
          'ALREADY_REPORTED',
          'You have already made a claim about this profile.',
        );
      }
      throw error;
    }
    res.status(201).json({ ok: true });
  });

  // ----- Requests and connections -----

  router.get('/requests', async (req, res) => {
    const me = req.user!.id;
    const rows = await prisma.roommateRequest.findMany({
      where: {
        OR: [{ fromId: me }, { toId: me }],
        status: { in: ['PENDING', 'ACCEPTED', 'ENDED'] },
      },
      include: REQUEST_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 100,
    });
    const items = rows.map((row) => toRequestItem(row, me));
    const body: RoommateRequests = {
      received: items.filter((item) => item.status === 'PENDING' && item.direction === 'received'),
      sent: items.filter((item) => item.status === 'PENDING' && item.direction === 'sent'),
      connections: items.filter((item) => item.status === 'ACCEPTED' || item.status === 'ENDED'),
    };
    res.json(body);
  });

  router.post('/profiles/:userId/request', validate(roommateRequestSchema), async (req, res) => {
    const me = req.user!;
    const target = req.params.userId as string;
    const { message } = req.body as z.infer<typeof roommateRequestSchema>;
    const [mine, theirs] = await Promise.all([
      myProfile(me.id),
      prisma.roommateProfile.findFirst({
        where: { ...VISIBLE, userId: target, NOT: { userId: me.id } },
      }),
    ]);
    if (!mine) throw noProfile();
    if (mine.status !== 'ACTIVE' || mine.hiddenAt) {
      throw new AppError(
        409,
        'PROFILE_PAUSED',
        'Turn your roommate profile back on before sending requests.',
      );
    }
    if (!theirs) throw profileNotFound();
    try {
      const created = await prisma.$transaction(async (tx) => {
        const row = await tx.roommateRequest.create({
          data: {
            fromId: me.id,
            toId: target,
            message: message || null,
            pairKey: pairKey(me.id, target),
          },
        });
        await notifyUsers(tx, [target], {
          type: 'ROOMMATE_REQUEST',
          text: `${shortName(me.fullName)} wants to connect as possible roommates.`,
          link: '/student/roommates?tab=requests',
        });
        return row;
      });
      const row = await prisma.roommateRequest.findUniqueOrThrow({
        where: { id: created.id },
        include: REQUEST_INCLUDE,
      });
      res.status(201).json(toRequestItem(row, me.id));
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(
          409,
          'REQUEST_EXISTS',
          'You are already connected with this student, or a request between you is waiting.',
        );
      }
      throw error;
    }
  });

  async function findRequest(req: Request) {
    const me = req.user!.id;
    const row = await prisma.roommateRequest.findFirst({
      where: { id: req.params.id as string, OR: [{ fromId: me }, { toId: me }] },
      include: REQUEST_INCLUDE,
    });
    if (!row) throw requestNotFound();
    return row;
  }

  const changed = () =>
    new AppError(409, 'WRONG_STATE', 'This request has changed. Refresh the page to see it.');

  router.post('/requests/:id/respond', validate(roommateRespondSchema), async (req, res) => {
    const me = req.user!;
    const row = await findRequest(req);
    if (row.toId !== me.id || row.status !== 'PENDING') throw changed();
    const { accept } = req.body as z.infer<typeof roommateRespondSchema>;
    const updated = await prisma.$transaction(async (tx) => {
      const { count } = await tx.roommateRequest.updateMany({
        where: { id: row.id, status: 'PENDING' },
        data: {
          status: accept ? 'ACCEPTED' : 'REJECTED',
          respondedAt: new Date(),
          ...(accept ? {} : { pairKey: null }),
        },
      });
      if (count === 0) throw changed();
      if (accept) {
        await notifyUsers(tx, [row.fromId], {
          type: 'ROOMMATE_ACCEPTED',
          text: `${shortName(me.fullName)} accepted your roommate request. You can now message each other.`,
          link: `/student/roommates?tab=connections&open=${row.id}`,
        });
      }
      return tx.roommateRequest.findUniqueOrThrow({
        where: { id: row.id },
        include: REQUEST_INCLUDE,
      });
    });
    res.json(toRequestItem(updated, me.id));
  });

  router.post('/requests/:id/cancel', async (req, res) => {
    const row = await findRequest(req);
    if (row.fromId !== req.user!.id || row.status !== 'PENDING') throw changed();
    const { count } = await prisma.roommateRequest.updateMany({
      where: { id: row.id, status: 'PENDING' },
      data: { status: 'CANCELLED', pairKey: null },
    });
    if (count === 0) throw changed();
    res.json({ ok: true });
  });

  router.post('/requests/:id/end', async (req, res) => {
    const row = await findRequest(req);
    if (row.status !== 'ACCEPTED') throw changed();
    await prisma.roommateRequest.update({
      where: { id: row.id },
      data: { status: 'ENDED', pairKey: null },
    });
    res.json({ ok: true });
  });

  async function thread(row: RequestRow, me: string): Promise<RoommateThread> {
    const messages = await prisma.roommateMessage.findMany({
      where: { requestId: row.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 500,
    });
    return {
      request: toRequestItem(row, me),
      messages: messages.map(({ id, body, senderId, createdAt }) => ({
        id,
        body,
        mine: senderId === me,
        createdAt: createdAt.toISOString(),
      })),
    };
  }

  router.get('/requests/:id/messages', async (req, res) => {
    const row = await findRequest(req);
    if (row.status !== 'ACCEPTED' && row.status !== 'ENDED') {
      throw new AppError(
        403,
        'NOT_CONNECTED',
        'You can message each other once the request is accepted.',
      );
    }
    res.json(await thread(row, req.user!.id));
  });

  router.post('/requests/:id/messages', validate(roommateMessageSchema), async (req, res) => {
    const me = req.user!;
    const row = await findRequest(req);
    if (row.status !== 'ACCEPTED') {
      throw new AppError(
        403,
        'NOT_CONNECTED',
        row.status === 'ENDED'
          ? 'This connection has ended, so new messages cannot be sent.'
          : 'You can message each other once the request is accepted.',
      );
    }
    const { body } = req.body as RoommateMessageInput;
    const other = row.fromId === me.id ? row.toId : row.fromId;
    await prisma.$transaction(async (tx) => {
      await tx.roommateMessage.create({ data: { requestId: row.id, senderId: me.id, body } });
      await notifyUsers(tx, [other], {
        type: 'ROOMMATE_MESSAGE',
        text: `New message from ${shortName(me.fullName)} about sharing accommodation.`,
        link: `/student/roommates?tab=connections&open=${row.id}`,
      });
    });
    res.status(201).json(await thread(await findRequest(req), me.id));
  });

  return router;
}
