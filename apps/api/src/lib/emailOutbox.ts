import { prisma } from '../db';
import type { Mailer } from './mailer';
import { UNDO_WINDOW_MS } from './notify';

const BATCH = 50;
const MAX_ATTEMPTS = 5;
/** Addresses of the fictional demo accounts. Nothing is sent to them. */
const NEVER_EMAIL = /@demo\.ur$/i;

/**
 * Emails every notification that has not been emailed yet, and returns how many were sent.
 * Availability notices wait out the Undo window, because an undone change takes its notice away.
 * A failed send is tried again on the next run, up to 5 times.
 */
export async function sendPendingEmails(mailer: Mailer, now = new Date()) {
  const undoEnds = new Date(now.getTime() - UNDO_WINDOW_MS);
  const rows = await prisma.notification.findMany({
    where: {
      emailedAt: null,
      emailAttempts: { lt: MAX_ATTEMPTS },
      OR: [{ type: { not: 'AVAILABILITY_CHANGED' } }, { createdAt: { lte: undoEnds } }],
    },
    include: {
      user: { select: { email: true, fullName: true, status: true, emailNotifications: true } },
    },
    orderBy: { createdAt: 'asc' },
    take: BATCH,
  });

  // Categories each person turned off for email.
  const optedOut = await prisma.notificationPreference.findMany({
    where: { userId: { in: [...new Set(rows.map(({ userId }) => userId))] }, email: false },
    select: { userId: true, category: true },
  });
  const muted = new Set(optedOut.map(({ userId, category }) => `${userId}:${category}`));

  let sent = 0;
  for (const row of rows) {
    const { user } = row;
    const skip =
      !user.emailNotifications ||
      user.status !== 'ACTIVE' ||
      NEVER_EMAIL.test(user.email) ||
      muted.has(`${row.userId}:${row.category}`);
    try {
      if (!skip) {
        await mailer.sendNotification({
          to: user.email,
          name: user.fullName.split(' ')[0] || user.fullName,
          text: row.text,
          link: row.link,
        });
        sent += 1;
      }
      await prisma.notification.update({
        where: { id: row.id },
        data: { emailedAt: now, emailAttempts: { increment: skip ? 0 : 1 } },
      });
    } catch (error) {
      console.error(`Could not email notification ${row.id}:`, error);
      await prisma.notification
        .update({ where: { id: row.id }, data: { emailAttempts: { increment: 1 } } })
        .catch(() => undefined);
    }
  }
  return sent;
}

/** Checks for notifications to email every 30 seconds while the API runs. */
export function startEmailOutbox(mailer: Mailer, everyMs = 30_000) {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    sendPendingEmails(mailer)
      .catch((error: unknown) => console.error('The email outbox failed:', error))
      .finally(() => {
        running = false;
      });
  }, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
