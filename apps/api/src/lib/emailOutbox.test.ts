import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createTestApp, createUser, PASSWORD } from '../test/helpers';
import { sendPendingEmails } from './emailOutbox';
import { notificationEmail } from './mailer';

beforeEach(clearDatabase);

function notice(userId: string, type = 'INQUIRY_RECEIVED', createdAt = new Date()) {
  return prisma.notification.create({
    data: {
      userId,
      type,
      text: 'New message about Kiyovu Room.',
      link: '/landlord/inquiries',
      createdAt,
    },
  });
}

describe('email outbox', () => {
  it('emails each new notification once', async () => {
    const { mailer, notificationEmails } = createTestApp();
    const user = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
    await notice(user.id);

    expect(await sendPendingEmails(mailer)).toBe(1);
    expect(await sendPendingEmails(mailer)).toBe(0);

    expect(notificationEmails).toEqual([
      {
        to: 'landlord@example.com',
        name: 'Test',
        text: 'New message about Kiyovu Room.',
        link: '/landlord/inquiries',
      },
    ]);
  });

  it('skips people who turned emails off, suspended accounts and demo addresses', async () => {
    const { mailer, notificationEmails } = createTestApp();
    const off = await createUser({ email: 'off@example.com' });
    await prisma.user.update({ where: { id: off.id }, data: { emailNotifications: false } });
    const suspended = await createUser({ email: 'gone@example.com', status: 'SUSPENDED' });
    const demo = await createUser({ email: 'student@demo.ur' });
    await Promise.all([notice(off.id), notice(suspended.id), notice(demo.id)]);

    await sendPendingEmails(mailer);

    expect(notificationEmails).toEqual([]);
    // Marked as handled, so they are not looked at again.
    expect(await prisma.notification.count({ where: { emailedAt: null } })).toBe(0);
  });

  it('waits out the Undo window for availability changes', async () => {
    const { mailer, notificationEmails } = createTestApp();
    const user = await createUser({ email: 'student@example.com' });
    const now = new Date();
    await notice(user.id, 'AVAILABILITY_CHANGED', now);

    await sendPendingEmails(mailer, now);
    expect(notificationEmails).toHaveLength(0);

    await sendPendingEmails(mailer, new Date(now.getTime() + 61_000));
    expect(notificationEmails).toHaveLength(1);
  });

  it('tries a failed email again later, up to five times', async () => {
    const { mailer } = createTestApp();
    const user = await createUser({ email: 'student@example.com' });
    await notice(user.id);
    const failing = {
      ...mailer,
      sendNotification: () => Promise.reject(new Error('SMTP down')),
    };
    const quiet = console.error;
    console.error = () => undefined;

    for (let i = 0; i < 6; i += 1) await sendPendingEmails(failing);
    console.error = quiet;

    expect(await prisma.notification.findFirst()).toMatchObject({
      emailedAt: null,
      emailAttempts: 5,
    });
  });
});

describe('notification email', () => {
  it('greets the person, links to the page and says how to stop the emails', () => {
    const email = notificationEmail({
      to: 'a@example.com',
      name: 'Aline',
      text: 'Your listing <Kiyovu Room> was approved.',
      link: '/landlord/properties',
    });

    expect(email.subject).toBe('Your listing <Kiyovu Room> was approved.');
    expect(email.html).toContain('Your listing &#60;Kiyovu Room&#62; was approved.');
    expect(email.html).toContain('http://localhost:5173/landlord/properties');
    expect(email.text).toContain('turn off "Email notifications" in My account');
  });
});

describe('email preference', () => {
  it('is on by default and can be turned off', async () => {
    const { app } = createTestApp();
    await createUser({ email: 'student@example.com' });
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'student@example.com', password: PASSWORD });

    expect((await agent.get('/api/me/email-preferences')).body).toEqual({
      emailNotifications: true,
    });
    const res = await agent.patch('/api/me/email-preferences').send({ emailNotifications: false });

    expect(res.body).toEqual({ emailNotifications: false });
    expect((await agent.get('/api/me/email-preferences')).body).toEqual({
      emailNotifications: false,
    });
  });
});
