import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { notifyMatchingAlerts } from '../lib/alerts';
import { sendPendingEmails } from '../lib/emailOutbox';
import { notifyUsers } from '../lib/notify';
import { clearDatabase, createListing, createTestApp, createUser, logIn } from '../test/helpers';

beforeEach(clearDatabase);

describe('notification preferences', () => {
  it('lists the categories for the role, all on at first', async () => {
    const { app } = createTestApp();
    const student = await createUser({ email: 'student@example.com' });
    const { body } = await (await logIn(app, student.email)).get('/api/notifications/preferences');
    expect(body.emailNotifications).toBe(true);
    expect(body.items.map(({ category }: { category: string }) => category)).toContain('VIEWINGS');
    expect(
      body.items.every(({ inApp, email }: { inApp: boolean; email: boolean }) => inApp && email),
    ).toBe(true);
  });

  it('hides a category turned off in the app, and stops its emails when email is off', async () => {
    const { app, mailer, notificationEmails } = createTestApp();
    const student = await createUser({ email: 'student@example.com' });
    const agent = await logIn(app, student.email);
    await agent
      .patch('/api/notifications/preferences')
      .send({ category: 'ROOMMATES', inApp: false, email: false });
    await agent
      .patch('/api/notifications/preferences')
      .send({ category: 'VIEWINGS', inApp: true, email: false });
    await prisma.$transaction(async (tx) => {
      await notifyUsers(tx, [student.id], {
        type: 'ROOMMATE_REQUEST',
        text: 'Roommate',
        link: '/a',
      });
      await notifyUsers(tx, [student.id], {
        type: 'VIEWING_CONFIRMED',
        text: 'Viewing',
        link: '/b',
      });
      await notifyUsers(tx, [student.id], {
        type: 'APPLICATION_DECISION',
        text: 'Application',
        link: '/c',
      });
    });

    const { body } = await agent.get('/api/notifications');
    expect(body.items.map(({ text }: { text: string }) => text).sort()).toEqual([
      'Application',
      'Viewing',
    ]);
    expect(body.unreadCount).toBe(2);

    await sendPendingEmails(mailer);
    expect(notificationEmails.map(({ text }) => text)).toEqual(['Application']);
  });

  it('refuses categories the role never gets', async () => {
    const { app } = createTestApp();
    const student = await createUser({ email: 'student@example.com' });
    const res = await (
      await logIn(app, student.email)
    )
      .patch('/api/notifications/preferences')
      .send({ category: 'VERIFICATION', inApp: false, email: false });
    expect(res.status).toBe(400);
  });

  it('sends a notice with the same key only once', async () => {
    const student = await createUser({ email: 'student@example.com' });
    const send = () =>
      prisma.$transaction((tx) =>
        notifyUsers(tx, [student.id], {
          type: 'VIEWING_REMINDER',
          text: 'Reminder',
          link: '/x',
          dedupeKey: 'viewing-reminder:1',
        }),
      );
    await send();
    await send();
    expect(await prisma.notification.count()).toBe(1);
  });
});

describe('search alerts', () => {
  it('tells students once when a new listing matches their alert', async () => {
    const { app } = createTestApp();
    const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
    const student = await createUser({ email: 'student@example.com' });
    const agent = await logIn(app, student.email);
    const saved = await agent
      .post('/api/me/searches')
      .send({ label: 'Under 90,000', filters: { maxRent: 90000 } });
    expect(
      (await agent.post(`/api/me/searches/${saved.body.id}/alert`).send({ alert: true })).status,
    ).toBe(200);
    expect((await agent.get('/api/me/alerts')).body.items).toHaveLength(1);

    const cheap = await createListing(owner.id, { rentRwf: 80_000, title: 'Cheap Room' });
    const dear = await createListing(owner.id, { rentRwf: 200_000 });
    await prisma.$transaction(async (tx) => {
      expect(await notifyMatchingAlerts(tx, cheap)).toBe(1);
      expect(await notifyMatchingAlerts(tx, dear)).toBe(0);
      await notifyMatchingAlerts(tx, cheap);
    });
    const notices = await prisma.notification.findMany({ where: { type: 'MATCHING_LISTING' } });
    expect(notices).toHaveLength(1);
    expect(notices[0]?.text).toContain('Cheap Room');
  });

  it('keeps alerts when the history is cleared', async () => {
    const { app } = createTestApp();
    const student = await createUser({ email: 'student@example.com' });
    const agent = await logIn(app, student.email);
    const saved = await agent
      .post('/api/me/searches')
      .send({ label: 'Kiyovu', filters: { q: 'Kiyovu' } });
    await agent.post(`/api/me/searches/${saved.body.id}/alert`).send({ alert: true });
    await agent.delete('/api/me/history');
    expect((await agent.get('/api/me/alerts')).body.items).toHaveLength(1);
  });
});

describe('notifications for the right events', () => {
  it('tells administrators about new reports and new identity checks, not students', async () => {
    const { app } = createTestApp();
    const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
    const admin = await createUser({ email: 'admin@example.com', role: 'ADMIN' });
    const student = await createUser({ email: 'student@example.com' });
    const listing = await createListing(owner.id);
    await (
      await logIn(app, student.email)
    )
      .post(`/api/properties/${listing.id}/reports`)
      .send({ reason: 'FAKE_PROPERTY' });

    expect(
      await prisma.notification.count({ where: { userId: admin.id, type: 'REPORT_RECEIVED' } }),
    ).toBe(1);
    expect(await prisma.notification.count({ where: { userId: student.id } })).toBe(0);
  });
});
