import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createListing, createTestApp, createUser, logIn } from '../test/helpers';

beforeEach(clearDatabase);

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function setUp() {
  const { app } = createTestApp();
  const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
  const student = await createUser({ email: 'student@example.com' });
  const other = await createUser({ email: 'other@example.com' });
  const admin = await createUser({ email: 'admin@example.com', role: 'ADMIN' });
  const listing = await createListing(owner.id, { title: 'Sunny Room' });
  const studentAgent = await logIn(app, student.email);
  const created = await studentAgent
    .post(`/api/properties/${listing.id}/reports`)
    .send({ reason: 'INCORRECT_PRICE', details: 'The landlord asked for more on the phone.' });
  return {
    app,
    owner,
    student,
    listing,
    reportId: created.body.id as string,
    created,
    studentAgent,
    otherAgent: await logIn(app, other.email),
    landlordAgent: await logIn(app, owner.email),
    adminAgent: await logIn(app, admin.email),
  };
}

describe('reporting a listing', () => {
  it('lets a student report and follow it under My reports', async () => {
    const { created, studentAgent } = await setUp();
    expect(created.status).toBe(201);
    expect(created.body.tracked).toBe(true);

    const { body } = await studentAgent.get('/api/me/reports');
    expect(body.items).toEqual([
      expect.objectContaining({
        reason: 'INCORRECT_PRICE',
        status: 'SUBMITTED',
        property: expect.objectContaining({ title: 'Sunny Room' }),
      }),
    ]);
  });

  it('refuses a second open report on the same listing from the same person', async () => {
    const { studentAgent, listing } = await setUp();
    const again = await studentAgent
      .post(`/api/properties/${listing.id}/reports`)
      .send({ reason: 'OTHER' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('REPORT_ALREADY_OPEN');
  });

  it('never shows one person’s reports to another', async () => {
    const { otherAgent, reportId } = await setUp();
    expect((await otherAgent.get('/api/me/reports')).body.total).toBe(0);
    expect(
      (await otherAgent.post(`/api/me/reports/${reportId}/reply`).send({ message: 'x' })).status,
    ).toBe(404);
    expect((await otherAgent.get('/api/admin/reports')).status).toBe(403);
  });

  it('takes evidence files, which only administrators can open', async () => {
    const { studentAgent, adminAgent, otherAgent, reportId } = await setUp();
    const uploaded = await studentAgent
      .post(`/api/me/reports/${reportId}/evidence`)
      .attach('evidence', PNG, 'screenshot.png');
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.attachments).toBe(1);

    const report = await adminAgent.get(`/api/admin/reports/${reportId}`);
    const fileId = report.body.attachments[0].id;
    expect(
      (await adminAgent.get(`/api/admin/reports/${reportId}/attachments/${fileId}`)).status,
    ).toBe(200);
    expect(
      (await otherAgent.get(`/api/admin/reports/${reportId}/attachments/${fileId}`)).status,
    ).toBe(403);
  });
});

describe('investigating a report', () => {
  it('asks the reporter a question, gets the answer and resolves it', async () => {
    const { adminAgent, studentAgent, student, reportId } = await setUp();
    const decide = (body: object) =>
      adminAgent.post(`/api/admin/reports/${reportId}/decision`).send(body);

    expect((await decide({ decision: 'UNDER_INVESTIGATION' })).body.status).toBe(
      'UNDER_INVESTIGATION',
    );
    expect(
      (await decide({ decision: 'INFO_REQUIRED', note: 'How much did the landlord ask for?' })).body
        .status,
    ).toBe('INFO_REQUIRED');
    expect(
      await prisma.notification.count({ where: { userId: student.id, type: 'REPORT_UPDATED' } }),
    ).toBe(2);

    const replied = await studentAgent
      .post(`/api/me/reports/${reportId}/reply`)
      .send({ message: '120,000 RWF instead of 80,000.' });
    expect(replied.body.status).toBe('UNDER_INVESTIGATION');

    await adminAgent
      .post(`/api/admin/reports/${reportId}/notes`)
      .send({ note: 'Called the landlord. Price will be corrected.' });
    const resolved = await decide({ decision: 'RESOLVED', note: 'Landlord corrected the price.' });
    expect(resolved.body.status).toBe('RESOLVED');
    expect(
      resolved.body.history.filter(({ internal }: { internal: boolean }) => internal),
    ).toHaveLength(2);
    expect(await prisma.activityLog.count({ where: { action: 'REPORT_RESOLVED' } })).toBe(1);

    // The reporter sees the question, not the internal notes or the resolution note.
    const mine = (await studentAgent.get('/api/me/reports')).body.items[0];
    const notes = mine.updates.map(({ note }: { note: string | null }) => note);
    expect(notes).toContain('How much did the landlord ask for?');
    expect(JSON.stringify(mine)).not.toContain('Called the landlord');
    expect(JSON.stringify(mine)).not.toContain('Landlord corrected the price');
  });

  it('never removes a listing just because it was reported', async () => {
    const { app, listing } = await setUp();
    expect((await request(app).get(`/api/properties/${listing.id}`)).status).toBe(200);
  });

  it('hides a listing during the investigation and restores it afterwards', async () => {
    const { app, adminAgent, owner, listing, reportId } = await setUp();
    const hide = await adminAgent
      .post(`/api/admin/listings/${listing.id}/hide`)
      .send({ note: 'Checking the price with the landlord.', reportId });
    expect(hide.status).toBe(200);
    expect((await request(app).get(`/api/properties/${listing.id}`)).status).toBe(404);
    expect(
      await prisma.notification.findFirst({ where: { userId: owner.id, type: 'LISTING_HIDDEN' } }),
    ).not.toBeNull();

    expect((await adminAgent.post(`/api/admin/listings/${listing.id}/unhide`)).status).toBe(200);
    expect((await request(app).get(`/api/properties/${listing.id}`)).status).toBe(200);
  });

  it('can suspend the landlord through user management', async () => {
    const { adminAgent, owner } = await setUp();
    const res = await adminAgent
      .patch(`/api/admin/users/${owner.id}/status`)
      .send({ status: 'SUSPENDED' });
    expect(res.body.status).toBe('SUSPENDED');
  });

  it('filters by reason and status', async () => {
    const { adminAgent } = await setUp();
    expect((await adminAgent.get('/api/admin/reports?reason=INCORRECT_PRICE')).body.total).toBe(1);
    expect((await adminAgent.get('/api/admin/reports?reason=FAKE_PROPERTY')).body.total).toBe(0);
    expect((await adminAgent.get('/api/admin/reports?status=DISMISSED')).body.total).toBe(0);
  });
});
