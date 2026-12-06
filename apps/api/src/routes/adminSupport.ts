import type { Prisma } from '@prisma/client';
import {
  adminSupportQuerySchema,
  platformSettingsSchema,
  SUPPORT_STATUS_LABELS,
  SUPPORT_TOPIC_LABELS,
  supportReplySchema,
  supportStatusInputSchema,
  type AdminSupportDetail,
  type AdminSupportList,
  type AdminSupportMessage,
  type PlatformSettingsValues,
  type SupportReplyInput,
  type SupportStatus,
} from '@urcst/shared';
import { Router, type Request } from 'express';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import type { Mailer } from '../lib/mailer';
import { notifyUsers } from '../lib/notify';
import { loadSettings, ONLY_ROW, toAdminSettings } from '../lib/settings';
import { requireAuth, requireRole } from '../middleware/auth';
import { parseQuery, validate } from '../middleware/validate';

type Tx = Prisma.TransactionClient;

const MESSAGE_INCLUDE = {
  user: { select: { id: true, role: true } },
  _count: { select: { replies: true } },
} satisfies Prisma.SupportMessageInclude;

const DETAIL_INCLUDE = {
  ...MESSAGE_INCLUDE,
  replies: {
    orderBy: { createdAt: 'asc' },
    include: { admin: { select: { fullName: true } } },
  },
} satisfies Prisma.SupportMessageInclude;

type MessageRow = Prisma.SupportMessageGetPayload<{ include: typeof MESSAGE_INCLUDE }>;
type DetailRow = Prisma.SupportMessageGetPayload<{ include: typeof DETAIL_INCLUDE }>;

function toMessage(row: MessageRow): AdminSupportMessage {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    topic: row.topic,
    message: row.message,
    status: row.status,
    account: row.user ? { id: row.user.id, role: row.user.role } : null,
    replyCount: row._count.replies,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDetail(row: DetailRow): AdminSupportDetail {
  return {
    ...toMessage(row),
    replies: row.replies.map(({ id, body, admin, createdAt }) => ({
      id,
      body,
      admin: admin.fullName,
      createdAt: createdAt.toISOString(),
    })),
  };
}

const messageNotFound = () =>
  new AppError(404, 'NOT_FOUND', 'This support message could not be found.');

function log(tx: Tx, req: Request, action: string, targetType: string, id: string, text: string) {
  return tx.activityLog.create({
    data: {
      actorId: req.user!.id,
      action,
      targetType,
      targetId: id,
      text: `${req.user!.fullName} ${text}`,
    },
  });
}

/** Support inbox and platform settings, for administrators only. */
export function adminSupportRouter(mailer: Mailer) {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  // ----- Support inbox -----

  router.get('/support', async (req, res) => {
    const { status, q, page, pageSize } = parseQuery(adminSupportQuerySchema, req.query);
    const contains = { contains: q, mode: 'insensitive' } as const;
    const search: Prisma.SupportMessageWhereInput = q
      ? { OR: [{ name: contains }, { email: contains }, { message: contains }] }
      : {};
    const where = { ...search, status };

    const [rows, total, grouped] = await Promise.all([
      prisma.supportMessage.findMany({
        where,
        include: MESSAGE_INCLUDE,
        // New messages: oldest first, so nobody waits longest. Others: most recent first.
        orderBy: [{ createdAt: status === 'NEW' ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.supportMessage.count({ where }),
      prisma.supportMessage.groupBy({ by: ['status'], where: search, _count: true }),
    ]);
    const counts: Record<SupportStatus, number> = { NEW: 0, IN_PROGRESS: 0, RESOLVED: 0 };
    for (const row of grouped) counts[row.status] = row._count;

    const body: AdminSupportList = { items: rows.map(toMessage), total, page, pageSize, counts };
    res.json(body);
  });

  router.get('/support/:id', async (req, res) => {
    const row = await prisma.supportMessage.findUnique({
      where: { id: req.params.id as string },
      include: DETAIL_INCLUDE,
    });
    if (!row) throw messageNotFound();
    res.json(toDetail(row));
  });

  router.post('/support/:id/replies', validate(supportReplySchema), async (req, res) => {
    const row = await prisma.supportMessage.findUnique({ where: { id: req.params.id as string } });
    if (!row) throw messageNotFound();
    const { message } = req.body as SupportReplyInput;
    const topic = SUPPORT_TOPIC_LABELS[row.topic];

    const updated = await prisma.$transaction(async (tx) => {
      await tx.supportReply.create({
        data: { messageId: row.id, adminId: req.user!.id, body: message },
      });
      // A reply means someone is on it, unless it was already resolved.
      await tx.supportMessage.update({
        where: { id: row.id },
        data: { status: row.status === 'NEW' ? 'IN_PROGRESS' : row.status },
      });
      if (row.userId) {
        await notifyUsers(tx, [row.userId], {
          type: 'SUPPORT_REPLIED',
          text: `Support replied to your message about ${topic.toLowerCase()}. Check your email (${row.email}).`,
          link: '/help',
        });
      }
      await log(tx, req, 'SUPPORT_REPLIED', 'SupportMessage', row.id, `replied to ${row.name}`);
      return tx.supportMessage.findUniqueOrThrow({
        where: { id: row.id },
        include: DETAIL_INCLUDE,
      });
    });

    await mailer.sendSupportReply({
      to: row.email,
      name: row.name,
      topic,
      original: row.message,
      reply: message,
    });
    res.status(201).json(toDetail(updated));
  });

  router.patch('/support/:id', validate(supportStatusInputSchema), async (req, res) => {
    const row = await prisma.supportMessage.findUnique({ where: { id: req.params.id as string } });
    if (!row) throw messageNotFound();
    const { status } = req.body as { status: SupportStatus };

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.supportMessage.update({
        where: { id: row.id },
        data: { status },
        include: DETAIL_INCLUDE,
      });
      if (status !== row.status) {
        await log(
          tx,
          req,
          'SUPPORT_STATUS',
          'SupportMessage',
          row.id,
          `marked ${row.name}'s message ${SUPPORT_STATUS_LABELS[status].toLowerCase()}`,
        );
      }
      return saved;
    });
    res.json(toDetail(updated));
  });

  // ----- Platform settings -----

  router.get('/settings', async (_req, res) => {
    res.json(toAdminSettings(await loadSettings()));
  });

  router.put('/settings', validate(platformSettingsSchema), async (req, res) => {
    const values = req.body as PlatformSettingsValues;
    const data = {
      supportEmail: values.supportEmail,
      supportPhone: values.supportPhone || null,
      announcementOn: values.announcementOn,
      announcementText: values.announcementText,
      announcementTone: values.announcementTone,
      updatedById: req.user!.id,
    };

    const saved = await prisma.$transaction(async (tx) => {
      const row = await tx.platformSettings.upsert({
        where: { id: ONLY_ROW },
        create: { id: ONLY_ROW, ...data },
        update: data,
        include: { updatedBy: { select: { fullName: true } } },
      });
      await log(
        tx,
        req,
        'SETTINGS_CHANGED',
        'PlatformSettings',
        String(ONLY_ROW),
        'changed the platform settings',
      );
      return row;
    });
    res.json(toAdminSettings(saved));
  });

  return router;
}
