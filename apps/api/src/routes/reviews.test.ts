import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createListing, createTestApp, createUser, logIn } from '../test/helpers';
import { shortName } from './reviews';

beforeEach(clearDatabase);

const REVIEW = {
  rating: 4,
  water: 5,
  electricity: 3,
  body: 'Clean room and a helpful landlord. Power cuts happen in the evening.',
};

async function setUp() {
  const { app } = createTestApp();
  const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
  const tenant = await createUser({ email: 'tenant@example.com' });
  const visitor = await createUser({ email: 'visitor@example.com' });
  const stranger = await createUser({ email: 'stranger@example.com' });
  const admin = await createUser({ email: 'admin@example.com', role: 'ADMIN' });
  const listing = await createListing(owner.id, { title: 'Sunny Room' });
  const start = new Date(Date.now() - 86_400_000);
  // Both went to a viewing the landlord marked completed, which is what lets a student review.
  for (const student of [tenant, visitor]) {
    await prisma.viewingAppointment.create({
      data: {
        propertyId: listing.id,
        studentId: student.id,
        landlordId: owner.id,
        startsAt: start,
        endsAt: start,
        status: 'COMPLETED',
      },
    });
  }
  return {
    app,
    owner,
    listing,
    admin,
    tenantAgent: await logIn(app, tenant.email),
    visitorAgent: await logIn(app, visitor.email),
    strangerAgent: await logIn(app, stranger.email),
    landlordAgent: await logIn(app, owner.email),
    adminAgent: await logIn(app, admin.email),
  };
}

describe('who can review', () => {
  it('lets a student who visited review, and tells the landlord', async () => {
    const { tenantAgent, listing, owner } = await setUp();

    const res = await tenantAgent.post(`/api/properties/${listing.id}/reviews`).send(REVIEW);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      rating: 4,
      basis: 'VISITOR',
      categories: { water: 5, electricity: 3 },
    });
    expect(
      await prisma.notification.findFirst({ where: { userId: owner.id, type: 'REVIEW_RECEIVED' } }),
    ).not.toBeNull();
  });

  it('lets a student with a completed viewing review as a visitor', async () => {
    const { visitorAgent, listing } = await setUp();
    const eligibility = await visitorAgent.get(`/api/properties/${listing.id}/reviews/eligibility`);
    expect(eligibility.body).toMatchObject({ canReview: true, basis: 'VISITOR' });
    expect(
      (await visitorAgent.post(`/api/properties/${listing.id}/reviews`).send(REVIEW)).body.basis,
    ).toBe('VISITOR');
  });

  it('refuses students with no completed viewing, and landlords', async () => {
    const { strangerAgent, landlordAgent, listing } = await setUp();
    const res = await strangerAgent.post(`/api/properties/${listing.id}/reviews`).send(REVIEW);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_ELIGIBLE');
    expect(
      (await landlordAgent.post(`/api/properties/${listing.id}/reviews`).send(REVIEW)).status,
    ).toBe(403);
  });

  it('allows one review per student and property', async () => {
    const { tenantAgent, listing } = await setUp();
    await tenantAgent.post(`/api/properties/${listing.id}/reviews`).send(REVIEW);
    expect(
      (await tenantAgent.post(`/api/properties/${listing.id}/reviews`).send(REVIEW)).status,
    ).toBe(409);
  });

  it('checks the stars and the text', async () => {
    const { tenantAgent, listing } = await setUp();
    const send = (body: object) =>
      tenantAgent.post(`/api/properties/${listing.id}/reviews`).send(body);
    expect((await send({ ...REVIEW, rating: 6 })).status).toBe(400);
    expect((await send({ ...REVIEW, water: 0 })).status).toBe(400);
    expect((await send({ ...REVIEW, body: 'Nice' })).status).toBe(400);
  });
});

describe('showing reviews', () => {
  it('shows the average, count, spread and short names to anyone', async () => {
    const { app, tenantAgent, visitorAgent, listing } = await setUp();
    await tenantAgent.post(`/api/properties/${listing.id}/reviews`).send(REVIEW);
    await visitorAgent.post(`/api/properties/${listing.id}/reviews`).send({ ...REVIEW, rating: 2 });

    const { body } = await request(app).get(`/api/properties/${listing.id}/reviews`);

    expect(body.summary).toMatchObject({
      average: 3,
      count: 2,
      distribution: { '1': 0, '2': 1, '3': 0, '4': 1, '5': 0 },
    });
    expect(body.items[0].author).toBe('Test P.');
  });

  it('shortens names', () => {
    expect(shortName('Aline Kamanzi')).toBe('Aline K.');
    expect(shortName('Eric N. (demo)')).toBe('Eric N.');
    expect(shortName('Samuel')).toBe('Samuel');
  });
});

describe('changing reviews', () => {
  it('lets the author edit and delete, but nobody else', async () => {
    const { tenantAgent, visitorAgent, landlordAgent, listing } = await setUp();
    const { body } = await tenantAgent.post(`/api/properties/${listing.id}/reviews`).send(REVIEW);

    const edited = await tenantAgent
      .put(`/api/me/reviews/${body.id}`)
      .send({ ...REVIEW, rating: 5 });
    expect(edited.body).toMatchObject({ rating: 5, editedAt: expect.any(String) });

    expect((await visitorAgent.put(`/api/me/reviews/${body.id}`).send(REVIEW)).status).toBe(404);
    expect((await visitorAgent.delete(`/api/me/reviews/${body.id}`)).status).toBe(404);
    expect((await landlordAgent.put(`/api/me/reviews/${body.id}`).send(REVIEW)).status).toBe(403);
    expect((await landlordAgent.delete(`/api/me/reviews/${body.id}`)).status).toBe(403);

    expect((await tenantAgent.delete(`/api/me/reviews/${body.id}`)).status).toBe(200);
    expect((await tenantAgent.get('/api/me/reviews')).body.total).toBe(0);
  });

  it('lets people report a review, and administrators hide it', async () => {
    const { tenantAgent, visitorAgent, adminAgent, app, listing } = await setUp();
    const { body } = await tenantAgent.post(`/api/properties/${listing.id}/reviews`).send(REVIEW);

    expect(
      (await visitorAgent.post(`/api/reviews/${body.id}/report`).send({ reason: 'FAKE' })).status,
    ).toBe(201);
    expect(
      (await visitorAgent.post(`/api/reviews/${body.id}/report`).send({ reason: 'FAKE' })).status,
    ).toBe(409);
    expect(
      (await tenantAgent.post(`/api/reviews/${body.id}/report`).send({ reason: 'FAKE' })).status,
    ).toBe(400);

    const reported = await adminAgent.get('/api/admin/reviews');
    expect(reported.body.items).toEqual([expect.objectContaining({ id: body.id, openReports: 1 })]);

    const hidden = await adminAgent
      .post(`/api/admin/reviews/${body.id}/moderate`)
      .send({ action: 'HIDE', note: 'Checking with the landlord.' });
    expect(hidden.body.status).toBe('HIDDEN');
    expect(
      (await request(app).get(`/api/properties/${listing.id}/reviews`)).body.summary.count,
    ).toBe(0);
    expect(await prisma.activityLog.count({ where: { action: 'REVIEW_HIDE' } })).toBe(1);
  });
});
