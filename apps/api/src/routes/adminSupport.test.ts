import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createTestApp, createUser, PASSWORD } from '../test/helpers';

beforeEach(clearDatabase);

type App = ReturnType<typeof createTestApp>['app'];

async function logIn(app: App, email: string) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  return agent;
}

async function setUp() {
  const test = createTestApp();
  await createUser({ email: 'admin@example.com', role: 'ADMIN' });
  const admin = await logIn(test.app, 'admin@example.com');
  return { ...test, admin };
}

function message(
  overrides: Partial<{
    name: string;
    userId: string;
    status: 'NEW' | 'IN_PROGRESS' | 'RESOLVED';
  }> = {},
) {
  return prisma.supportMessage.create({
    data: {
      name: 'Aline K.',
      email: 'aline@example.com',
      topic: 'SEARCH',
      message: 'The distance filter does not change the results.',
      ...overrides,
    },
  });
}

describe('admin support and settings access', () => {
  it.each([
    ['get', '/api/admin/support'],
    ['get', '/api/admin/settings'],
  ] as const)('keeps %s %s for administrators', async (method, path) => {
    const { app } = createTestApp();
    await createUser({ email: 'student@example.com' });
    const student = await logIn(app, 'student@example.com');

    expect((await request(app)[method](path)).status).toBe(401);
    expect((await student[method](path)).status).toBe(403);
  });
});

describe('support inbox', () => {
  it('lists one status at a time, oldest new message first, with counts', async () => {
    const { admin } = await setUp();
    const first = await message({ name: 'First' });
    await message({ name: 'Second' });
    await message({ name: 'Done', status: 'RESOLVED' });

    const res = await admin.get('/api/admin/support');

    expect(res.body.items.map(({ id }: { id: string }) => id)[0]).toBe(first.id);
    expect(res.body).toMatchObject({ total: 2, counts: { NEW: 2, IN_PROGRESS: 0, RESOLVED: 1 } });
  });

  it('searches names, emails and messages', async () => {
    const { admin } = await setUp();
    await message({ name: 'Aline K.' });
    await message({ name: 'Jean P.' });

    const res = await admin.get('/api/admin/support?q=jean');

    expect(res.body.items.map(({ name }: { name: string }) => name)).toEqual(['Jean P.']);
  });

  it('replies by email, tells a signed-in sender and moves the message to In progress', async () => {
    const { admin, supportReplies } = await setUp();
    const student = await createUser({ email: 'student@example.com' });
    const row = await message({ userId: student.id });

    const res = await admin
      .post(`/api/admin/support/${row.id}/replies`)
      .send({ message: 'Thanks. Try clearing the distance filter first.' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'IN_PROGRESS', replyCount: 1 });
    expect(res.body.replies[0]).toMatchObject({
      body: 'Thanks. Try clearing the distance filter first.',
      admin: 'Test Person',
    });
    expect(supportReplies).toEqual([
      expect.objectContaining({ to: 'aline@example.com', topic: 'Searching for rooms' }),
    ]);
    expect(await prisma.notification.findFirst({ where: { userId: student.id } })).toMatchObject({
      type: 'SUPPORT_REPLIED',
    });
  });

  it('needs a reply to send', async () => {
    const { admin } = await setUp();
    const row = await message();

    const res = await admin.post(`/api/admin/support/${row.id}/replies`).send({ message: ' ' });

    expect(res.body.error.fields).toEqual({ message: 'Please write your reply.' });
  });

  it('changes the status and logs it', async () => {
    const { admin } = await setUp();
    const row = await message();

    const res = await admin.patch(`/api/admin/support/${row.id}`).send({ status: 'RESOLVED' });

    expect(res.body.status).toBe('RESOLVED');
    expect(
      await prisma.activityLog.findFirst({ where: { action: 'SUPPORT_STATUS' } }),
    ).toMatchObject({
      text: "Test Person marked Aline K.'s message resolved",
    });
  });

  it('answers 404 for a message that does not exist', async () => {
    const { admin } = await setUp();

    expect((await admin.get('/api/admin/support/nothing')).status).toBe(404);
  });

  it('counts new messages on the dashboard', async () => {
    const { admin } = await setUp();
    await message();

    const res = await admin.get('/api/admin/summary');

    expect(res.body.counts.newSupport).toBe(1);
    expect(res.body.support[0]).toMatchObject({ name: 'Aline K.', topic: 'Searching for rooms' });
  });
});

describe('platform settings', () => {
  const SETTINGS = {
    supportEmail: 'Help@Example.com',
    supportPhone: '0788 000 000',
    announcementOn: true,
    announcementText: 'The site will be down for maintenance on Saturday from 8 to 10 am.',
    announcementTone: 'WARNING',
  };

  it('starts from defaults with no banner', async () => {
    const { app } = createTestApp();

    const res = await request(app).get('/api/settings');

    expect(res.body).toEqual({
      supportEmail: 'support@urcst-housing.rw',
      supportPhone: null,
      announcement: null,
    });
  });

  it('saves changes, shows the banner to everyone and logs who changed it', async () => {
    const { app, admin } = await setUp();

    const saved = await admin.put('/api/admin/settings').send(SETTINGS);
    const visitor = await request(app).get('/api/settings');

    expect(saved.body).toMatchObject({
      supportEmail: 'help@example.com',
      updatedBy: 'Test Person',
    });
    expect(visitor.body).toEqual({
      supportEmail: 'help@example.com',
      supportPhone: '0788 000 000',
      announcement: { text: SETTINGS.announcementText, tone: 'WARNING' },
    });
    expect(
      await prisma.activityLog.findFirst({ where: { action: 'SETTINGS_CHANGED' } }),
    ).toBeTruthy();
  });

  it('explains what is wrong', async () => {
    const { admin } = await setUp();

    const res = await admin
      .put('/api/admin/settings')
      .send({ ...SETTINGS, supportEmail: 'nope', supportPhone: '12', announcementText: '' });

    expect(res.body.error.fields).toEqual({
      supportEmail: 'Enter a valid email address.',
      supportPhone: 'Enter a phone number with at least 9 digits, e.g. 0788 000 000.',
      announcementText: 'Write the announcement, or turn it off.',
    });
  });
});
