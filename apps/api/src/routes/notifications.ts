import type { Notification, Prisma } from '@prisma/client';
import {
  categoryOf,
  notificationPreferenceSchema,
  notificationQuerySchema,
  ROLE_NOTIFICATION_CATEGORIES,
  type NotificationItem,
  type NotificationList,
  type NotificationPreferenceInput,
  type NotificationPreferences,
  type UnreadCount,
} from '@urcst/shared';
import { Router } from 'express';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import { requireAuth } from '../middleware/auth';
import { parseQuery, validate } from '../middleware/validate';

function toItem({ id, type, text, link, readAt, createdAt }: Notification): NotificationItem {
  return {
    id,
    type,
    category: categoryOf(type),
    text,
    link,
    read: readAt !== null,
    createdAt: createdAt.toISOString(),
  };
}

/** Categories the person turned off in the app. Their notices are kept but not shown. */
async function shownWhere(userId: string): Promise<Prisma.NotificationWhereInput> {
  const muted = await prisma.notificationPreference.findMany({
    where: { userId, inApp: false },
    select: { category: true },
  });
  return muted.length === 0
    ? { userId }
    : { userId, category: { notIn: muted.map(({ category }) => category) } };
}

const unreadCount = async (userId: string) =>
  prisma.notification.count({ where: { ...(await shownWhere(userId)), readAt: null } });

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res) => {
  const { page, pageSize } = parseQuery(notificationQuerySchema, req.query);
  const where = await shownWhere(req.user!.id);

  const [rows, total, unread] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { ...where, readAt: null } }),
  ]);

  const body: NotificationList = {
    items: rows.map(toItem),
    total,
    page,
    pageSize,
    unreadCount: unread,
  };
  res.json(body);
});

async function preferences(userId: string, role: keyof typeof ROLE_NOTIFICATION_CATEGORIES) {
  const [user, rows] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { emailNotifications: true } }),
    prisma.notificationPreference.findMany({ where: { userId } }),
  ]);
  const saved = new Map(rows.map((row) => [row.category, row]));
  const body: NotificationPreferences = {
    emailNotifications: user.emailNotifications,
    items: ROLE_NOTIFICATION_CATEGORIES[role].map((category) => ({
      category,
      inApp: saved.get(category)?.inApp ?? true,
      email: saved.get(category)?.email ?? true,
    })),
  };
  return body;
}

notificationsRouter.get('/preferences', async (req, res) => {
  res.json(await preferences(req.user!.id, req.user!.role));
});

notificationsRouter.patch(
  '/preferences',
  validate(notificationPreferenceSchema),
  async (req, res) => {
    const { category, inApp, email } = req.body as NotificationPreferenceInput;
    const { id: userId, role } = req.user!;
    if (!ROLE_NOTIFICATION_CATEGORIES[role].includes(category)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Your account does not get these notifications.');
    }
    await prisma.notificationPreference.upsert({
      where: { userId_category: { userId, category } },
      create: { userId, category, inApp, email },
      update: { inApp, email },
    });
    res.json(await preferences(userId, role));
  },
);

notificationsRouter.post('/read-all', async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user!.id, readAt: null },
    data: { readAt: new Date() },
  });
  const body: UnreadCount = { unreadCount: 0 };
  res.json(body);
});

notificationsRouter.post('/:id/read', async (req, res) => {
  const userId = req.user!.id;
  // Someone else's notification answers the same as a missing one.
  const found = await prisma.notification.findFirst({ where: { id: req.params.id, userId } });
  if (!found) {
    throw new AppError(404, 'NOT_FOUND', 'This notification could not be found.');
  }
  if (!found.readAt) {
    await prisma.notification.update({ where: { id: found.id }, data: { readAt: new Date() } });
  }
  const body: UnreadCount = { unreadCount: await unreadCount(userId) };
  res.json(body);
});
