import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createListing, createTestApp, createUser, logIn } from '../test/helpers';

beforeEach(clearDatabase);

const PDF = Buffer.from('%PDF-1.4\nfake id document');
const EXE = Buffer.from('MZ not a document');

async function setUp() {
  const { app, privateFiles } = createTestApp();
  const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
  const otherLandlord = await createUser({ email: 'other@example.com', role: 'LANDLORD' });
  const student = await createUser({ email: 'student@example.com' });
  const admin = await createUser({ email: 'admin@example.com', role: 'ADMIN' });
  return {
    app,
    privateFiles,
    owner,
    landlordAgent: await logIn(app, owner.email),
    otherAgent: await logIn(app, otherLandlord.email),
    studentAgent: await logIn(app, student.email),
    adminAgent: await logIn(app, admin.email),
  };
}

type Agent = Awaited<ReturnType<typeof logIn>>;

function submit(agent: Agent, file = PDF, kinds = '["IDENTITY"]') {
  return agent
    .post('/api/landlord/verification')
    .field('legalName', 'Jean Bosco Habimana')
    .field('idType', 'NATIONAL_ID')
    .field('idNumber', '1 1990 8 0012345 1 23')
    .field('propertyRole', 'OWNER')
    .field('kinds', kinds)
    .attach('documents', file, 'national-id.pdf');
}

describe('landlord identity checks', () => {
  it('takes a request with a document, keeps it private, and tells administrators', async () => {
    const { landlordAgent, privateFiles } = await setUp();

    const res = await submit(landlordAgent);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'PENDING', canSubmit: false });
    // The landlord sees only the end of their ID number.
    expect(res.body.current.idNumber).toBe('•••• 5123');
    expect(privateFiles.size).toBe(1);
    expect(await prisma.notification.count({ where: { type: 'VERIFICATION_SUBMITTED' } })).toBe(1);
    // Nothing is ever served under /uploads.
    const document = await prisma.verificationDocument.findFirstOrThrow();
    expect(document.storageKey).not.toContain('/');
  });

  it('accepts only PDF, JPG or PNG, and needs an identity document', async () => {
    const { landlordAgent } = await setUp();
    expect((await submit(landlordAgent, EXE)).status).toBe(400);
    expect((await submit(landlordAgent, PDF, '["OWNERSHIP"]')).status).toBe(400);
    expect((await submit(landlordAgent, PDF, '["IDENTITY","OTHER"]')).status).toBe(400);
  });

  it('only lets the landlord and administrators download the documents', async () => {
    const { app, landlordAgent, otherAgent, studentAgent, adminAgent } = await setUp();
    const { body } = await submit(landlordAgent);
    const documentId = body.current.documents[0].id;
    const requestId = body.current.id;

    const own = await landlordAgent.get(`/api/landlord/verification/documents/${documentId}`);
    expect(own.status).toBe(200);
    expect(own.headers['content-disposition']).toContain('attachment');
    expect(own.headers['cache-control']).toBe('private, no-store');

    expect(
      (await otherAgent.get(`/api/landlord/verification/documents/${documentId}`)).status,
    ).toBe(404);
    expect(
      (await studentAgent.get(`/api/landlord/verification/documents/${documentId}`)).status,
    ).toBe(403);
    expect(
      (await request(app).get(`/api/admin/verifications/${requestId}/documents/${documentId}`))
        .status,
    ).toBe(401);
    expect(
      (await otherAgent.get(`/api/admin/verifications/${requestId}/documents/${documentId}`))
        .status,
    ).toBe(403);

    const asAdmin = await adminAgent.get(
      `/api/admin/verifications/${requestId}/documents/${documentId}`,
    );
    expect(asAdmin.status).toBe(200);
    expect(
      await prisma.activityLog.count({ where: { action: 'VERIFICATION_DOCUMENT_OPENED' } }),
    ).toBe(1);
  });

  it('lets an administrator approve, which shows on the landlord’s listings', async () => {
    const { app, owner, landlordAgent, adminAgent } = await setUp();
    await createListing(owner.id);
    const { body } = await submit(landlordAgent);
    const id = body.current.id;

    const list = await adminAgent.get('/api/admin/verifications');
    expect(list.body.items[0].idNumber).toBe('1 1990 8 0012345 1 23');

    const approved = await adminAgent
      .post(`/api/admin/verifications/${id}/decision`)
      .send({ decision: 'VERIFIED' });
    expect(approved.body.status).toBe('VERIFIED');
    expect((await request(app).get('/api/properties')).body.items[0].landlordChecked).toBe(true);
    expect(await prisma.activityLog.count({ where: { action: 'VERIFICATION_VERIFIED' } })).toBe(1);

    // Suspending takes the badge away again.
    await adminAgent
      .post(`/api/admin/verifications/${id}/decision`)
      .send({ decision: 'SUSPENDED', note: 'Documents were reported as forged.' });
    expect((await request(app).get('/api/properties')).body.items[0].landlordChecked).toBe(false);
  });

  it('rejects with a reason, and the landlord can start again', async () => {
    const { landlordAgent, adminAgent } = await setUp();
    const { body } = await submit(landlordAgent);
    const decide = (decision: object) =>
      adminAgent.post(`/api/admin/verifications/${body.current.id}/decision`).send(decision);

    expect((await decide({ decision: 'REJECTED' })).status).toBe(400);
    expect(
      (await decide({ decision: 'REJECTED', note: 'The photo is unreadable.' })).body.status,
    ).toBe('REJECTED');
    const state = await landlordAgent.get('/api/landlord/verification');
    expect(state.body).toMatchObject({ status: 'REJECTED', canSubmit: true });
    expect(state.body.current.adminNote).toBe('The photo is unreadable.');

    expect((await submit(landlordAgent)).status).toBe(201);
    const after = await landlordAgent.get('/api/landlord/verification');
    expect(after.body.previous).toHaveLength(1);
  });

  it('asks for more information and continues the same request', async () => {
    const { landlordAgent, adminAgent } = await setUp();
    const { body } = await submit(landlordAgent);
    await adminAgent
      .post(`/api/admin/verifications/${body.current.id}/decision`)
      .send({ decision: 'INFO_REQUIRED', note: 'Please add proof you own the house.' });

    const resent = await submit(landlordAgent, PDF, '["OWNERSHIP"]');
    expect(resent.status).toBe(201);
    expect(resent.body.current.id).toBe(body.current.id);
    expect(resent.body.current.documents).toHaveLength(2);
    expect(resent.body.status).toBe('PENDING');
  });

  it('never approves by itself, and refuses a second request while one waits', async () => {
    const { landlordAgent } = await setUp();
    await submit(landlordAgent);
    expect((await submit(landlordAgent)).status).toBe(409);
    expect((await landlordAgent.get('/api/landlord/verification')).body.status).toBe('PENDING');
  });
});
