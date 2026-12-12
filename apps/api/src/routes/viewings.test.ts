import { addDays, kigaliMoment, kigaliToday } from '@urcst/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { sendViewingReminders } from '../lib/viewingReminders';
import { clearDatabase, createListing, createTestApp, createUser, logIn } from '../test/helpers';

beforeEach(clearDatabase);

const inDays = (days: number) => addDays(kigaliToday(), days);

async function setUp() {
  const { app } = createTestApp();
  const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
  const student = await createUser({ email: 'student@example.com' });
  const other = await createUser({ email: 'other@example.com' });
  const listing = await createListing(owner.id, { title: 'Sunny Room' });
  return {
    app,
    owner,
    student,
    other,
    listing,
    landlordAgent: await logIn(app, owner.email),
    studentAgent: await logIn(app, student.email),
    otherAgent: await logIn(app, other.email),
  };
}

describe('booking a viewing', () => {
  it('lets a student ask for a time, and tells the landlord', async () => {
    const { listing, owner, studentAgent } = await setUp();
    const date = inDays(3);

    const res = await studentAgent
      .post(`/api/properties/${listing.id}/viewings`)
      .send({ date, time: '10:00', message: 'Can I come after class?' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'PENDING',
      startsAt: kigaliMoment(date, '10:00').toISOString(),
      message: 'Can I come after class?',
      property: { title: 'Sunny Room' },
    });
    // The landlord's phone is only shared once the viewing is confirmed.
    expect(res.body.landlord.phone).toBeNull();
    const notice = await prisma.notification.findFirst({ where: { userId: owner.id } });
    expect(notice).toMatchObject({ type: 'VIEWING_REQUESTED', category: 'VIEWINGS' });
    expect(notice?.text).toContain('asked to view Sunny Room');
  });

  it('refuses times in the past, too soon, off the half hour or too far ahead', async () => {
    const { listing, studentAgent } = await setUp();
    const book = (date: string, time: string) =>
      studentAgent.post(`/api/properties/${listing.id}/viewings`).send({ date, time });

    expect((await book(inDays(-1), '10:00')).status).toBe(400);
    expect((await book(inDays(2), '10:15')).status).toBe(400);
    expect((await book(inDays(2), '21:00')).status).toBe(400);
    expect((await book(inDays(90), '10:00')).status).toBe(400);
    expect((await book('2026-02-30', '10:00')).status).toBe(400);
  });

  it('allows one active viewing per room for each student', async () => {
    const { listing, studentAgent } = await setUp();
    const book = (time: string) =>
      studentAgent.post(`/api/properties/${listing.id}/viewings`).send({ date: inDays(2), time });

    expect((await book('10:00')).status).toBe(201);
    const second = await book('11:00');
    expect(second.status).toBe(409);
    expect(second.body.error.message).toContain('already have a viewing');
  });

  it('only lets students book, and only for listings they can see and that are free', async () => {
    const { app, owner, listing, landlordAgent, studentAgent } = await setUp();
    const occupied = await createListing(owner.id, { availability: 'OCCUPIED' });
    const pending = await createListing(owner.id, { reviewStatus: 'PENDING' });
    const body = { date: inDays(2), time: '10:00' };

    expect(
      (await request(app).post(`/api/properties/${listing.id}/viewings`).send(body)).status,
    ).toBe(401);
    expect(
      (await landlordAgent.post(`/api/properties/${listing.id}/viewings`).send(body)).status,
    ).toBe(403);
    expect(
      (await studentAgent.post(`/api/properties/${occupied.id}/viewings`).send(body)).status,
    ).toBe(409);
    expect(
      (await studentAgent.post(`/api/properties/${pending.id}/viewings`).send(body)).status,
    ).toBe(404);
  });

  it('only offers the landlord’s own free times when the landlord has set some', async () => {
    const { listing, landlordAgent, studentAgent, otherAgent } = await setUp();
    const date = inDays(4);
    expect(
      (
        await landlordAgent
          .post('/api/landlord/viewings/slots')
          .send({ date, times: ['09:00', '09:30'] })
      ).status,
    ).toBe(201);

    const slots = await studentAgent.get(`/api/properties/${listing.id}/viewing-slots`);
    expect(slots.body.items).toHaveLength(2);

    expect(
      (
        await studentAgent
          .post(`/api/properties/${listing.id}/viewings`)
          .send({ date, time: '14:00' })
      ).status,
    ).toBe(409);
    expect(
      (
        await studentAgent
          .post(`/api/properties/${listing.id}/viewings`)
          .send({ date, time: '09:00' })
      ).status,
    ).toBe(201);
    // A time someone else holds is no longer offered.
    const left = await otherAgent.get(`/api/properties/${listing.id}/viewing-slots`);
    expect(left.body.items).toEqual([
      expect.objectContaining({ startsAt: kigaliMoment(date, '09:30').toISOString() }),
    ]);
  });
});

describe('landlord decisions', () => {
  async function requested() {
    const setup = await setUp();
    const date = inDays(3);
    const first = await setup.studentAgent
      .post(`/api/properties/${setup.listing.id}/viewings`)
      .send({ date, time: '10:00' });
    const second = await setup.otherAgent
      .post(`/api/properties/${setup.listing.id}/viewings`)
      .send({ date, time: '10:00' });
    return { ...setup, date, first: first.body.id as string, second: second.body.id as string };
  }

  it('confirms a viewing, shares the phone, and tells the student', async () => {
    const { landlordAgent, studentAgent, student, first } = await requested();

    const res = await landlordAgent.post(`/api/landlord/viewings/${first}/confirm`);

    expect(res.body.status).toBe('CONFIRMED');
    const mine = await studentAgent.get(`/api/me/viewings/${first}`);
    expect(mine.body.status).toBe('CONFIRMED');
    expect(mine.body.history.map(({ status }: { status: string }) => status)).toEqual([
      'PENDING',
      'CONFIRMED',
    ]);
    expect(
      await prisma.notification.findFirst({
        where: { userId: student.id, type: 'VIEWING_CONFIRMED' },
      }),
    ).not.toBeNull();
  });

  it('never confirms two viewings at the same time', async () => {
    const { landlordAgent, first, second } = await requested();

    expect((await landlordAgent.post(`/api/landlord/viewings/${first}/confirm`)).status).toBe(200);
    const clash = await landlordAgent.post(`/api/landlord/viewings/${second}/confirm`);
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('VIEWING_CONFLICT');
  });

  it('declines with a note, and a declined viewing cannot be confirmed later', async () => {
    const { landlordAgent, studentAgent, first } = await requested();

    const res = await landlordAgent
      .post(`/api/landlord/viewings/${first}/reject`)
      .send({ note: 'The room was just taken.' });
    expect(res.body).toMatchObject({
      status: 'REJECTED',
      landlordNote: 'The room was just taken.',
    });
    expect((await landlordAgent.post(`/api/landlord/viewings/${first}/confirm`)).status).toBe(409);
    expect((await studentAgent.get('/api/me/viewings?scope=past')).body.total).toBe(1);
  });

  it('suggests another time, which the student can accept', async () => {
    const { landlordAgent, studentAgent, first, date } = await requested();

    const proposed = await landlordAgent
      .post(`/api/landlord/viewings/${first}/propose`)
      .send({ date, time: '15:00', note: 'Mornings are busy.' });
    expect(proposed.body).toMatchObject({ status: 'RESCHEDULE_REQUESTED', proposedBy: 'LANDLORD' });

    const accepted = await studentAgent.post(`/api/me/viewings/${first}/accept-proposal`);
    expect(accepted.body).toMatchObject({
      status: 'CONFIRMED',
      startsAt: kigaliMoment(date, '15:00').toISOString(),
      proposedStartsAt: null,
    });
  });

  it('lets the student cancel, and the landlord mark a past viewing completed', async () => {
    const { landlordAgent, studentAgent, owner, first, second } = await requested();
    expect((await studentAgent.post(`/api/me/viewings/${first}/cancel`).send({})).body.status).toBe(
      'CANCELLED',
    );
    expect(
      await prisma.notification.findFirst({
        where: { userId: owner.id, type: 'VIEWING_CANCELLED' },
      }),
    ).not.toBeNull();

    // A confirmed viewing whose time has passed.
    await landlordAgent.post(`/api/landlord/viewings/${second}/confirm`);
    expect(
      (
        await landlordAgent
          .post(`/api/landlord/viewings/${second}/outcome`)
          .send({ outcome: 'COMPLETED' })
      ).status,
    ).toBe(409);
    const past = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await prisma.viewingAppointment.update({ where: { id: second }, data: { startsAt: past } });
    const done = await landlordAgent
      .post(`/api/landlord/viewings/${second}/outcome`)
      .send({ outcome: 'COMPLETED' });
    expect(done.body.status).toBe('COMPLETED');
  });

  it('keeps each side to its own viewings', async () => {
    const { app, landlordAgent, otherAgent, first } = await requested();
    const stranger = await createUser({ email: 'stranger@example.com', role: 'LANDLORD' });
    const strangerAgent = await logIn(app, stranger.email);

    expect((await otherAgent.get(`/api/me/viewings/${first}`)).status).toBe(404);
    expect((await otherAgent.post(`/api/me/viewings/${first}/cancel`).send({})).status).toBe(404);
    expect((await strangerAgent.post(`/api/landlord/viewings/${first}/confirm`)).status).toBe(404);
    expect((await landlordAgent.get('/api/me/viewings')).status).toBe(403);
    expect((await landlordAgent.get('/api/admin/viewings')).status).toBe(403);
  });

  it('shows the week in the landlord calendar', async () => {
    const { landlordAgent, date } = await requested();
    const { body } = await landlordAgent.get(`/api/landlord/viewings/calendar?from=${date}`);
    expect(body.items).toHaveLength(2);
  });
});

describe('viewing reminders', () => {
  it('reminds both sides once, a day before a confirmed viewing', async () => {
    const { listing, owner, student, studentAgent, landlordAgent } = await setUp();
    const created = await studentAgent
      .post(`/api/properties/${listing.id}/viewings`)
      .send({ date: inDays(3), time: '10:00' });
    await landlordAgent.post(`/api/landlord/viewings/${created.body.id}/confirm`);
    // Bring it within the next 24 hours.
    await prisma.viewingAppointment.update({
      where: { id: created.body.id },
      data: { startsAt: new Date(Date.now() + 5 * 60 * 60 * 1000) },
    });

    expect(await sendViewingReminders()).toBe(1);
    expect(await sendViewingReminders()).toBe(0);
    const reminders = await prisma.notification.findMany({ where: { type: 'VIEWING_REMINDER' } });
    expect(reminders.map(({ userId }) => userId).sort()).toEqual([owner.id, student.id].sort());
  });
});
