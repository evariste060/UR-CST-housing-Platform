import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createListing, createTestApp, createUser, logIn } from '../test/helpers';

beforeEach(clearDatabase);

const MESSAGE = 'I am a second-year student at CST and I keep a quiet, tidy room.';

async function setUp() {
  const { app } = createTestApp();
  const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
  const student = await createUser({ email: 'student@example.com', phone: '+250 788 000 111' });
  const other = await createUser({ email: 'other@example.com' });
  const listing = await createListing(owner.id, { title: 'Sunny Room' });
  return {
    app,
    owner,
    student,
    listing,
    landlordAgent: await logIn(app, owner.email),
    studentAgent: await logIn(app, student.email),
    otherAgent: await logIn(app, other.email),
  };
}

async function applied() {
  const setup = await setUp();
  const res = await setup.studentAgent
    .post(`/api/properties/${setup.listing.id}/applications`)
    .send({ message: MESSAGE, moveInDate: '2027-01-15', stayMonths: 6, sharePhone: true });
  return { ...setup, id: res.body.id as string, created: res };
}

describe('applying for a room', () => {
  it('submits an application, records history and tells the landlord', async () => {
    const { created, owner } = await applied();

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      status: 'SUBMITTED',
      moveInDate: '2027-01-15',
      stayMonths: 6,
      applicant: { phone: '+250 788 000 111', email: null },
      history: [expect.objectContaining({ status: 'SUBMITTED', by: 'STUDENT' })],
    });
    expect(
      await prisma.notification.findFirst({
        where: { userId: owner.id, type: 'APPLICATION_RECEIVED' },
      }),
    ).not.toBeNull();
  });

  it('allows one open application per room', async () => {
    const { studentAgent, listing } = await applied();
    const again = await studentAgent
      .post(`/api/properties/${listing.id}/applications`)
      .send({ message: MESSAGE });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('APPLICATION_EXISTS');
  });

  it('needs a real message and only accepts students', async () => {
    const { app, studentAgent, landlordAgent, listing } = await setUp();
    const path = `/api/properties/${listing.id}/applications`;
    expect((await studentAgent.post(path).send({ message: 'Hi' })).status).toBe(400);
    expect((await request(app).post(path).send({ message: MESSAGE })).status).toBe(401);
    expect((await landlordAgent.post(path).send({ message: MESSAGE })).status).toBe(403);
  });

  it('never shows one student’s applications to another', async () => {
    const { otherAgent, id } = await applied();
    expect((await otherAgent.get(`/api/me/applications/${id}`)).status).toBe(404);
    expect((await otherAgent.post(`/api/me/applications/${id}/withdraw`)).status).toBe(404);
    expect((await otherAgent.get('/api/me/applications')).body.total).toBe(0);
  });
});

describe('landlord decisions', () => {
  it('moves through review, a request for information, the reply and acceptance', async () => {
    const { landlordAgent, studentAgent, student, id } = await applied();
    const decide = (body: object) =>
      landlordAgent.post(`/api/landlord/applications/${id}/decision`).send(body);

    expect((await decide({ decision: 'UNDER_REVIEW' })).body.status).toBe('UNDER_REVIEW');
    expect((await decide({ decision: 'INFO_REQUESTED' })).status).toBe(400);
    expect(
      (await decide({ decision: 'INFO_REQUESTED', note: 'When can you pay the deposit?' })).body
        .status,
    ).toBe('INFO_REQUESTED');
    expect((await studentAgent.get('/api/me/applications?scope=action')).body.total).toBe(1);

    const reply = await studentAgent
      .post(`/api/me/applications/${id}/reply`)
      .send({ message: 'At the start of next month.' });
    expect(reply.body.status).toBe('UNDER_REVIEW');

    const accepted = await decide({ decision: 'ACCEPTED', note: 'Welcome!' });
    expect(accepted.body).toMatchObject({ status: 'ACCEPTED', landlordNote: 'Welcome!' });
    expect(
      await prisma.notification.findFirst({
        where: { userId: student.id, type: 'APPLICATION_DECISION' },
        orderBy: { createdAt: 'desc' },
      }),
    ).toMatchObject({ text: expect.stringContaining('was accepted') });
    expect(accepted.body.history.map(({ status }: { status: string }) => status)).toEqual([
      'SUBMITTED',
      'UNDER_REVIEW',
      'INFO_REQUESTED',
      'UNDER_REVIEW',
      'ACCEPTED',
    ]);
  });

  it('does not mark the room occupied when accepting, and needs both sides to confirm moving in', async () => {
    const { landlordAgent, studentAgent, listing, id } = await applied();
    await landlordAgent
      .post(`/api/landlord/applications/${id}/decision`)
      .send({ decision: 'ACCEPTED' });
    expect(
      (await prisma.property.findUniqueOrThrow({ where: { id: listing.id } })).availability,
    ).toBe('AVAILABLE');

    expect(
      (await studentAgent.post(`/api/me/applications/${id}/confirm-move-in`)).body.status,
    ).toBe('ACCEPTED');
    const moved = await landlordAgent.post(`/api/landlord/applications/${id}/confirm-move-in`);
    expect(moved.body.status).toBe('MOVED_IN');
    expect(
      (await prisma.property.findUniqueOrThrow({ where: { id: listing.id } })).availability,
    ).toBe('AVAILABLE');
  });

  it('refuses steps the rules do not allow', async () => {
    const { landlordAgent, studentAgent, id } = await applied();
    await landlordAgent
      .post(`/api/landlord/applications/${id}/decision`)
      .send({ decision: 'REJECTED' });
    expect(
      (
        await landlordAgent
          .post(`/api/landlord/applications/${id}/decision`)
          .send({ decision: 'ACCEPTED' })
      ).status,
    ).toBe(409);
    expect((await studentAgent.post(`/api/me/applications/${id}/withdraw`)).status).toBe(409);
  });

  it('lets only the listing’s own landlord decide', async () => {
    const { app, id } = await applied();
    const stranger = await createUser({ email: 'stranger@example.com', role: 'LANDLORD' });
    const agent = await logIn(app, stranger.email);
    expect(
      (await agent.post(`/api/landlord/applications/${id}/decision`).send({ decision: 'ACCEPTED' }))
        .status,
    ).toBe(404);
    expect((await agent.get('/api/landlord/applications')).body.total).toBe(0);
  });

  it('lets a student withdraw and apply again later', async () => {
    const { studentAgent, listing, id } = await applied();
    expect((await studentAgent.post(`/api/me/applications/${id}/withdraw`)).body.status).toBe(
      'WITHDRAWN',
    );
    expect(
      (
        await studentAgent
          .post(`/api/properties/${listing.id}/applications`)
          .send({ message: MESSAGE })
      ).status,
    ).toBe(201);
  });
});
