import { prisma } from '../db';
import { notifyUsers } from './notify';
import { formatKigali } from './time';

const REMIND_BEFORE_MS = 24 * 60 * 60 * 1000;

/**
 * Reminds the student and the landlord about each confirmed viewing in the next 24 hours.
 * Each reminder has a key with the viewing's time, so it is sent once per time, even if two
 * runs overlap; a viewing moved to a new time gets a new reminder.
 */
export async function sendViewingReminders(now = new Date()) {
  const due = await prisma.viewingAppointment.findMany({
    where: {
      status: 'CONFIRMED',
      reminderSentAt: null,
      startsAt: { gt: now, lte: new Date(now.getTime() + REMIND_BEFORE_MS) },
    },
    include: { property: { select: { title: true } } },
    take: 100,
  });
  for (const viewing of due) {
    const when = formatKigali(viewing.startsAt);
    const key = `viewing-reminder:${viewing.id}:${viewing.startsAt.toISOString()}`;
    await prisma.$transaction(async (tx) => {
      await notifyUsers(tx, [viewing.studentId], {
        type: 'VIEWING_REMINDER',
        text: `Reminder: you are viewing ${viewing.property.title} on ${when}.`,
        link: `/student/viewings?open=${viewing.id}`,
        dedupeKey: key,
      });
      await notifyUsers(tx, [viewing.landlordId], {
        type: 'VIEWING_REMINDER',
        text: `Reminder: a student is viewing ${viewing.property.title} on ${when}.`,
        link: `/landlord/viewings?open=${viewing.id}`,
        dedupeKey: key,
      });
      await tx.viewingAppointment.update({
        where: { id: viewing.id },
        data: { reminderSentAt: now },
      });
    });
  }
  return due.length;
}

/** Checks for viewings to remind about every 5 minutes while the API runs. */
export function startViewingReminders(everyMs = 5 * 60_000) {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    sendViewingReminders()
      .catch((error: unknown) => console.error('Viewing reminders failed:', error))
      .finally(() => {
        running = false;
      });
  }, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
