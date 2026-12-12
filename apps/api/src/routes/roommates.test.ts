import { compatibility, type RoommateProfileInput } from '@urcst/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createTestApp, createUser, logIn } from '../test/helpers';

beforeEach(clearDatabase);

const BASE: RoommateProfileInput = {
  intro: 'Second-year civil engineering student looking to share near campus.',
  budgetMin: 40_000,
  budgetMax: 70_000,
  areaCode: '1109',
  roomType: 'SHARED',
  moveInDate: '2027-01-10',
  sharing: 'SHARE_ROOM',
  sleep: 'EARLY',
  tidiness: 'TIDY',
  noise: 'QUIET',
  guests: 'RARELY',
  smoking: 'NON_SMOKER',
};

async function setUp() {
  const { app } = createTestApp();
  const me = await createUser({ email: 'me@example.com', phone: '+250 788 111 222' });
  const close = await createUser({ email: 'close@example.com' });
  const far = await createUser({ email: 'far@example.com' });
  const agents = {
    me: await logIn(app, me.email),
    close: await logIn(app, close.email),
    far: await logIn(app, far.email),
  };
  await agents.me.put('/api/roommates/profile').send(BASE);
  await agents.close.put('/api/roommates/profile').send({ ...BASE, budgetMax: 60_000 });
  await agents.far.put('/api/roommates/profile').send({
    ...BASE,
    budgetMin: 200_000,
    budgetMax: 300_000,
    areaCode: '1101',
    roomType: 'APARTMENT',
    moveInDate: '2027-08-01',
    sharing: 'OWN_ROOM',
    sleep: 'LATE',
    tidiness: 'RELAXED',
    noise: 'LIVELY',
    guests: 'OFTEN',
    smoking: 'SMOKER',
  });
  return { app, me, close, far, agents };
}

describe('roommate profiles', () => {
  it('creates a profile and refuses contact details in the introduction', async () => {
    const { agents } = await setUp();
    const mine = await agents.me.get('/api/roommates/profile');
    expect(mine.body).toMatchObject({
      status: 'ACTIVE',
      areaName: expect.any(String),
      budgetMax: 70_000,
    });

    const withPhone = await agents.me
      .put('/api/roommates/profile')
      .send({ ...BASE, intro: 'Call me on 0788 111 222 to talk about sharing a room.' });
    expect(withPhone.status).toBe(400);
    expect(
      (await agents.me.put('/api/roommates/profile').send({ ...BASE, budgetMax: 1 })).status,
    ).toBe(400);
  });

  it('only lets students use roommate matching', async () => {
    const { app } = await setUp();
    const landlord = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
    const agent = await logIn(app, landlord.email);
    expect((await agent.get('/api/roommates/matches')).status).toBe(403);
  });
});

describe('matching', () => {
  it('ranks compatible students first and explains the score', async () => {
    const { agents, close, far } = await setUp();
    const { body } = await agents.me.get('/api/roommates/matches');

    expect(body.items.map(({ userId }: { userId: string }) => userId)).toEqual([close.id, far.id]);
    expect(body.items[0].compatibility.score).toBeGreaterThan(80);
    expect(body.items[1].compatibility.score).toBeLessThan(20);
    expect(body.items[0].compatibility.parts).toHaveLength(6);
    // Never an email address or phone number.
    expect(JSON.stringify(body)).not.toMatch(/example\.com|788/);
  });

  it('filters by score, and leaves paused profiles out', async () => {
    const { agents, close } = await setUp();
    expect((await agents.me.get('/api/roommates/matches?minScore=50')).body.items).toHaveLength(1);
    await agents.close.patch('/api/roommates/profile/status').send({ status: 'PAUSED' });
    const { body } = await agents.me.get('/api/roommates/matches');
    expect(body.items.map(({ userId }: { userId: string }) => userId)).not.toContain(close.id);
  });

  it('asks for a profile before showing matches', async () => {
    const { app } = await setUp();
    const newcomer = await createUser({ email: 'new@example.com' });
    const res = await (await logIn(app, newcomer.email)).get('/api/roommates/matches');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_ROOMMATE_PROFILE');
  });

  it('scores the same answers as a perfect fit', () => {
    const prefs = { ...BASE, areaCode: '1109' };
    expect(compatibility(prefs, prefs).score).toBe(100);
  });
});

describe('requests and messages', () => {
  it('sends, accepts and then allows messages, in that order', async () => {
    const { agents, me, close } = await setUp();
    const sent = await agents.me
      .post(`/api/roommates/profiles/${close.id}/request`)
      .send({ message: 'Hi!' });
    expect(sent.status).toBe(201);
    expect(
      (await agents.me.post(`/api/roommates/profiles/${close.id}/request`).send({})).status,
    ).toBe(409);
    expect(
      await prisma.notification.findFirst({
        where: { userId: close.id, type: 'ROOMMATE_REQUEST' },
      }),
    ).not.toBeNull();

    // No messages before the request is accepted.
    expect(
      (
        await agents.me
          .post(`/api/roommates/requests/${sent.body.id}/messages`)
          .send({ body: 'Hello' })
      ).status,
    ).toBe(403);
    // Only the person asked can accept.
    expect(
      (
        await agents.me
          .post(`/api/roommates/requests/${sent.body.id}/respond`)
          .send({ accept: true })
      ).status,
    ).toBe(409);

    const incoming = await agents.close.get('/api/roommates/requests');
    expect(incoming.body.received).toHaveLength(1);
    await agents.close
      .post(`/api/roommates/requests/${sent.body.id}/respond`)
      .send({ accept: true });
    expect(
      await prisma.notification.findFirst({ where: { userId: me.id, type: 'ROOMMATE_ACCEPTED' } }),
    ).not.toBeNull();

    const thread = await agents.me
      .post(`/api/roommates/requests/${sent.body.id}/messages`)
      .send({ body: 'When do you want to move?' });
    expect(thread.body.messages).toEqual([expect.objectContaining({ mine: true })]);
    expect((await agents.far.get(`/api/roommates/requests/${sent.body.id}/messages`)).status).toBe(
      404,
    );
  });

  it('lets the sender cancel a request that is waiting', async () => {
    const { agents, close } = await setUp();
    const sent = await agents.me.post(`/api/roommates/profiles/${close.id}/request`).send({});
    expect((await agents.me.post(`/api/roommates/requests/${sent.body.id}/cancel`)).status).toBe(
      200,
    );
    expect((await agents.close.get('/api/roommates/requests')).body.received).toEqual([]);
  });

  it('lets students report a profile once, and administrators hide it', async () => {
    const { app, agents, far } = await setUp();
    const admin = await createUser({ email: 'admin@example.com', role: 'ADMIN' });
    const adminAgent = await logIn(app, admin.email);
    const report = () =>
      agents.me.post(`/api/roommates/profiles/${far.id}/report`).send({ reason: 'SPAM' });
    expect((await report()).status).toBe(201);
    expect((await report()).status).toBe(409);

    const { body } = await adminAgent.get('/api/admin/content-reports?kind=profile');
    expect(body.items).toHaveLength(1);
    await adminAgent
      .post(`/api/admin/content-reports/${body.items[0].id}/decision`)
      .send({ decision: 'RESOLVED', hide: true, note: 'Advertising.' });
    const matches = await agents.me.get('/api/roommates/matches');
    expect(matches.body.items.map(({ userId }: { userId: string }) => userId)).not.toContain(
      far.id,
    );
  });
});
