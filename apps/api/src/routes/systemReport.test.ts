import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createListing, createTestApp, createUser, PASSWORD } from '../test/helpers';

beforeEach(clearDatabase);

type App = ReturnType<typeof createTestApp>['app'];

async function logIn(app: App, email: string) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  return agent;
}

async function setUp() {
  const { app } = createTestApp();
  await createUser({ email: 'admin@example.com', role: 'ADMIN' });
  const landlord = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
  return { app, landlord, agent: await logIn(app, 'admin@example.com') };
}

const PERIOD = 'from=2026-10-01&to=2026-10-31';

describe('platform report', () => {
  it.each([
    `/api/admin/system-report?${PERIOD}`,
    '/api/admin/system-report/students',
    '/api/admin/system-report/landlords',
    `/api/admin/system-report/export.pdf?${PERIOD}`,
    `/api/admin/system-report/export.xlsx?${PERIOD}`,
  ])('%s needs an administrator', async (path) => {
    const { app } = await setUp();
    const landlord = await logIn(app, 'landlord@example.com');
    expect((await request(app).get(path)).status).toBe(401);
    expect((await landlord.get(path)).status).toBe(403);
  });

  it('asks for a start date on or before the end date', async () => {
    const { agent } = await setUp();
    const { status, body } = await agent.get(
      '/api/admin/system-report?from=2026-11-01&to=2026-10-01',
    );
    expect(status).toBe(400);
    expect(body.error.fields.to).toMatch(/start date/);
  });

  it('counts accounts by Kigali day and gives the status at the end of the period', async () => {
    const { agent } = await setUp();
    // 30 Sep 23:30 Kigali is still September; 1 Oct 00:30 Kigali is in the period.
    await prisma.user.update({
      where: { email: 'landlord@example.com' },
      data: { createdAt: new Date('2026-09-01T10:00:00Z') },
    });
    const before = await createUser({ email: 'before@example.com' });
    await prisma.user.update({
      where: { id: before.id },
      data: { createdAt: new Date('2026-09-30T21:30:00Z') },
    });
    const inside = await createUser({ email: 'inside@example.com' });
    await prisma.user.update({
      where: { id: inside.id },
      data: { createdAt: new Date('2026-09-30T22:30:00Z'), status: 'ACTIVE' },
    });
    const after = await createUser({ email: 'after@example.com' });
    await prisma.user.update({
      where: { id: after.id },
      data: { createdAt: new Date('2026-11-05T10:00:00Z') },
    });
    // Suspended during the period, reactivated after it.
    await prisma.activityLog.createMany({
      data: [
        {
          action: 'USER_SUSPENDED',
          targetType: 'User',
          targetId: before.id,
          text: 'suspended',
          createdAt: new Date('2026-10-10T10:00:00Z'),
        },
        {
          action: 'USER_ACTIVE',
          targetType: 'User',
          targetId: before.id,
          text: 'reactivated',
          createdAt: new Date('2026-11-10T10:00:00Z'),
        },
      ],
    });

    const { status, body } = await agent.get(`/api/admin/system-report?${PERIOD}`);
    expect(status).toBe(200);
    expect(body.students.accounts).toEqual({
      registeredInPeriod: 1,
      totalAtEnd: 2,
      activeAtEnd: 1,
      suspendedAtEnd: 1,
      activeNow: 2,
      suspendedNow: 0,
    });
    expect(body.students.monthly).toEqual([{ month: '2026-10', count: 1 }]);
    expect(body.landlords.accounts.totalAtEnd).toBe(1);
    expect(body.findings.length).toBeGreaterThan(0);
  });

  it('reports listings, contacts and viewings from real records', async () => {
    const { agent, landlord } = await setUp();
    await prisma.user.update({
      where: { id: landlord.id },
      data: { createdAt: new Date('2026-09-01T10:00:00Z') },
    });
    const student = await createUser({ email: 'student@example.com' });
    const free = await createListing(landlord.id, { rentRwf: 60000 });
    await createListing(landlord.id, { rentRwf: 100000, availability: 'OCCUPIED' });
    await createListing(landlord.id, { reviewStatus: 'PENDING' });
    await createListing(landlord.id, { reviewStatus: 'DRAFT' });
    const at = new Date('2026-10-15T09:00:00Z');
    await prisma.inquiry.create({
      data: { propertyId: free.id, studentId: student.id, createdAt: at },
    });
    await prisma.viewingAppointment.create({
      data: {
        propertyId: free.id,
        studentId: student.id,
        landlordId: landlord.id,
        startsAt: at,
        endsAt: at,
        status: 'COMPLETED',
        createdAt: at,
      },
    });

    const { body } = await agent.get(`/api/admin/system-report?${PERIOD}`);
    expect(body.properties.published).toBe(2);
    expect(body.properties.available).toBe(1);
    expect(body.properties.occupied).toBe(1);
    expect(body.properties.rent).toEqual({
      minimum: 60000,
      average: 80000,
      median: 80000,
      maximum: 100000,
    });
    expect(body.properties.byStatus).toContainEqual({
      key: 'PENDING',
      label: 'Waiting for review',
      count: 1,
    });
    expect(body.activity).toMatchObject({
      inquiries: 1,
      inquiriesAnswered: 0,
      viewings: 1,
      completionRate: 100,
    });
    expect(body.landlords.landlords[0]).toMatchObject({
      listings: 3,
      approved: 2,
      pending: 1,
      inquiries: 1,
      viewings: 1,
    });
    expect(body.properties.bySector[0]).toMatchObject({ code: '1109', approved: 2, demand: 2 });
    expect(body.recommendations.join(' ')).toMatch(/waiting for approval/);
  });

  it('searches the registers and opens a record', async () => {
    const { agent, landlord } = await setUp();
    await createUser({ email: 'aline@example.com' });
    await createUser({ email: 'eric@example.com', status: 'SUSPENDED' });
    await createListing(landlord.id);

    const all = await agent.get('/api/admin/system-report/students?pageSize=1');
    expect(all.body).toMatchObject({ total: 2, pageSize: 1 });
    expect(all.body.items).toHaveLength(1);
    const found = await agent.get('/api/admin/system-report/students?q=aline');
    expect(found.body.items.map((row: { email: string }) => row.email)).toEqual([
      'aline@example.com',
    ]);
    const suspended = await agent.get('/api/admin/system-report/students?status=SUSPENDED');
    expect(suspended.body.total).toBe(1);

    const student = await agent.get(`/api/admin/system-report/students/${found.body.items[0].id}`);
    expect(student.body).toMatchObject({
      email: 'aline@example.com',
      inquiryList: [],
      viewingList: [],
    });

    const record = await agent.get(`/api/admin/system-report/landlords/${landlord.id}`);
    expect(record.body).toMatchObject({ listings: 1, approved: 1, available: 1 });
    expect(record.body.listingList[0]).toMatchObject({
      reviewStatus: 'Approved',
      availability: 'Available',
    });
    expect(
      (await agent.get(`/api/admin/system-report/landlords/${found.body.items[0].id}`)).status,
    ).toBe(404);
  });

  it('exports a PDF and an Excel file with a reference number and logs it', async () => {
    const { agent } = await setUp();
    const pdf = await agent
      .get(`/api/admin/system-report/export.pdf?${PERIOD}`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toMatch(/URCST-HR-\d{8}-[0-9A-F]{4}\.pdf/);
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');

    const xlsx = await agent.get(`/api/admin/system-report/export.xlsx?${PERIOD}`);
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-disposition']).toMatch(/\.xlsx"/);

    const logged = await prisma.activityLog.findMany({ where: { action: 'REPORT_EXPORTED' } });
    expect(logged).toHaveLength(2);
  });
});
