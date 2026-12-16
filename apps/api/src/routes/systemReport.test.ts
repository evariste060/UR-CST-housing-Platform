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

    // Reports are downloaded as PDF only.
    const xlsx = await agent.get(`/api/admin/system-report/export.xlsx?${PERIOD}`);
    expect(xlsx.status).toBe(404);

    const logged = await prisma.activityLog.findMany({ where: { action: 'REPORT_EXPORTED' } });
    expect(logged).toHaveLength(1);
  });
});

describe('platform report choices', () => {
  async function withHomes() {
    const setup = await setUp();
    const add = async (
      email: string,
      school: 'ICT' | 'ENGINEERING',
      studyYear: 'YEAR_1' | 'YEAR_2',
      areaCode: string,
      rentRwf: number | null,
    ) => {
      const user = await createUser({ email });
      await prisma.user.update({
        where: { id: user.id },
        data: {
          school,
          fullName: email.split('@')[0]!,
          createdAt: new Date('2026-09-15T10:00:00Z'),
        },
      });
      await prisma.studentHome.create({
        data: {
          userId: user.id,
          academicYear: '2026-2027',
          studyYear,
          areaCode,
          arrangement: 'RENTED_ALONE',
          rentRwf,
        },
      });
      return user;
    };
    // Biryogo cell (110902) and its Biryogo village (11090201); Kiyovu cell (110903).
    await add('ange@example.com', 'ICT', 'YEAR_1', '11090201', 40000);
    await add('bosco@example.com', 'ENGINEERING', 'YEAR_1', '110902', 60000);
    await add('clare@example.com', 'ICT', 'YEAR_2', '11090201', null);
    await add('denis@example.com', 'ICT', 'YEAR_1', '110903', 50000);
    return setup;
  }

  it('finds first-year students living in Biryogo', async () => {
    const { agent } = await withHomes();
    const { status, body } = await agent.get(
      `/api/admin/system-report?${PERIOD}&studyYear=YEAR_1&home=110902`,
    );
    expect(status).toBe(200);
    expect(body.homes.records).toBe(2);
    expect(body.homes.list.map((row: { name: string }) => row.name).sort()).toEqual([
      'ange',
      'bosco',
    ]);
    expect(body.homes.rent).toEqual({ average: 50000, median: 50000, given: 2 });
    expect(body.homes.cellByYear).toEqual([
      expect.objectContaining({ cell: 'Biryogo', sector: 'Nyarugenge', total: 2 }),
    ]);
    expect(body.choices).toEqual([
      { label: 'Year of study', value: 'Year 1' },
      { label: 'Where they live', value: 'Biryogo, Nyarugenge, Nyarugenge' },
    ]);
    // The same choice narrows the student accounts too.
    expect(body.students.accounts.totalAtEnd).toBe(2);
  });

  it('narrows by school, and keeps homes of the academic years in the period', async () => {
    const { agent } = await withHomes();
    const ict = await agent.get(`/api/admin/system-report?${PERIOD}&school=ICT`);
    expect(ict.body.homes.records).toBe(3);
    expect(ict.body.homes.bySchool).toEqual([
      { key: 'ICT', label: 'Information and Communication Technology', count: 3 },
    ]);

    // August 2026 belongs to the 2025-2026 academic year, so none of these homes are in it.
    const before = await agent.get('/api/admin/system-report?from=2026-08-01&to=2026-08-31');
    expect(before.body.homes.records).toBe(0);
  });

  it('titles the report with every choice, in plain words', async () => {
    const { agent } = await withHomes();
    const { body } = await agent.get(
      `/api/admin/system-report?${PERIOD}&studyYear=YEAR_1&academicYear=2026-2027&home=110902&arrangement=RENTED_SHARED&school=ICT`,
    );
    expect(body.titles.students).toBe(
      'Year 1 Information and Communication Technology students who rent with other students in Biryogo, academic year 2026–2027',
    );
    const plain = await agent.get(`/api/admin/system-report?${PERIOD}`);
    expect(plain.body.titles).toEqual({
      students: 'Students',
      landlords: 'Landlords',
      listings: 'Listings',
      contacts: 'Messages and viewings',
    });
    const listings = await agent.get(
      `/api/admin/system-report?${PERIOD}&availability=AVAILABLE&roomType=SINGLE&rentBand=A&q=kiyovu`,
    );
    expect(listings.body.titles.listings).toBe(
      'Available single rooms matching “kiyovu”, rent under 50,000 RWF',
    );
  });

  it('finds the students who rent in a neighbourhood', async () => {
    const { agent } = await withHomes();
    // Nyarugenge sector (1109) holds both Biryogo and Kiyovu cells.
    const { body } = await agent.get(
      `/api/admin/system-report?${PERIOD}&home=1109&arrangement=RENTED&sections=students,homes`,
    );
    expect(body.records.studentTotal).toBe(4);
    const other = await agent.get(
      `/api/admin/system-report?${PERIOD}&home=1104&arrangement=RENTED`,
    );
    expect(other.body.records.studentTotal).toBe(0);
  });

  it('lists what a typed place finds: the students who live there and the listings there', async () => {
    const { agent, landlord } = await withHomes();
    await createListing(landlord.id, { title: 'Room in Kiyovu' });
    const { body } = await agent.get(`/api/admin/system-report?${PERIOD}&q=biryogo`);
    expect(body.records.students.map((row: { name: string }) => row.name)).toEqual([
      'ange',
      'bosco',
      'clare',
    ]);
    expect(body.records.studentTotal).toBe(3);
    expect(body.records.students[0]).toMatchObject({
      school: 'Information and Communication Technology',
      studyYear: 'Year 1',
      place: 'Biryogo, Biryogo, Nyarugenge, Nyarugenge',
    });
    // The test listing is in Kiyovu, so a Biryogo search finds none.
    expect(body.records.listingTotal).toBe(0);

    const kiyovu = await agent.get(`/api/admin/system-report?${PERIOD}&q=kiyovu`);
    expect(kiyovu.body.records.students.map((row: { name: string }) => row.name)).toEqual([
      'denis',
    ]);
    expect(kiyovu.body.records.listings.map((row: { title: string }) => row.title)).toEqual([
      'Room in Kiyovu',
    ]);

    // Year 1 among the Biryogo students.
    const year1 = await agent.get(`/api/admin/system-report?${PERIOD}&q=biryogo&studyYear=YEAR_1`);
    expect(year1.body.records.studentTotal).toBe(2);
  });

  it('narrows listings by their details and keeps only the chosen sections', async () => {
    const { agent, landlord } = await withHomes();
    await createListing(landlord.id, { type: 'SINGLE', rentRwf: 40000 });
    await createListing(landlord.id, { type: 'STUDIO', rentRwf: 120000 });
    const { body } = await agent.get(
      `/api/admin/system-report?${PERIOD}&roomType=STUDIO&sections=properties,summary`,
    );
    expect(body.properties.published).toBe(1);
    expect(body.properties.rent.average).toBe(120000);
    expect(body.sections).toEqual(['summary', 'properties']);
    expect(body.choices[0]).toEqual({ label: 'Sections', value: 'Summary, Properties' });

    const bad = await agent.get(`/api/admin/system-report?${PERIOD}&sections=salaries`);
    expect(bad.status).toBe(400);
    const badYear = await agent.get(`/api/admin/system-report?${PERIOD}&studyYear=YEAR_9`);
    expect(badYear.status).toBe(400);
  });

  it('downloads a list as a letterhead, the title, the table and a signature block', async () => {
    const { agent } = await withHomes();
    const query = `${PERIOD}&list=students&sections=students,homes&home=1109&arrangement=RENTED`;
    const pdf = await agent
      .get(`/api/admin/system-report/export.pdf?${query}`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(pdf.status).toBe(200);
    const text = (pdf.body as Buffer).toString('latin1');
    // One landscape A4 page holding the list, not the multi-section report with its cover.
    expect(text.match(/\/Type \/Page\b/g)).toHaveLength(1);
    expect(text).toMatch(/\/MediaBox \[0 0 841\.89 595\.28\]/);

    // The University of Rwanda's emblem is drawn from its image file.
    expect(text).toContain('/Subtype /Image');
    const logged = await prisma.activityLog.findFirstOrThrow({
      where: { action: 'REPORT_EXPORTED' },
    });
    expect(logged.text).toContain('students list');

    const bad = await agent.get(`/api/admin/system-report/export.pdf?${PERIOD}&list=salaries`);
    expect(bad.status).toBe(400);
  });

  it('exports only the chosen sections', async () => {
    const { agent } = await withHomes();
    const pdf = await agent
      .get(`/api/admin/system-report/export.pdf?${PERIOD}&sections=homes&studyYear=YEAR_1`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(pdf.status).toBe(200);
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('shows what a student recorded in their record', async () => {
    const { agent } = await withHomes();
    const ange = await prisma.user.findUniqueOrThrow({ where: { email: 'ange@example.com' } });
    const { body } = await agent.get(`/api/admin/system-report/students/${ange.id}`);
    expect(body.school).toBe('ICT');
    expect(body.homes).toEqual([
      expect.objectContaining({
        academicYear: '2026-2027',
        studyYear: 'YEAR_1',
        place: 'Biryogo, Biryogo, Nyarugenge, Nyarugenge',
      }),
    ]);
  });
});

describe('platform report search', () => {
  it('narrows students and landlords to a typed name', async () => {
    const { agent } = await setUp();
    for (const [email, name] of [
      ['ange@example.com', 'Ange Mukamana'],
      ['bosco@example.com', 'Bosco Habimana'],
    ] as const) {
      const user = await createUser({ email });
      await prisma.user.update({
        where: { id: user.id },
        data: { fullName: name, createdAt: new Date('2026-10-05T10:00:00Z') },
      });
      await prisma.studentHome.create({
        data: {
          userId: user.id,
          academicYear: '2026-2027',
          studyYear: 'YEAR_1',
          areaCode: '110902',
          arrangement: 'RENTED_ALONE',
        },
      });
    }
    const { body } = await agent.get(`/api/admin/system-report?${PERIOD}&q=mukam`);
    expect(body.students.accounts.totalAtEnd).toBe(1);
    expect(body.homes.list.map((row: { name: string }) => row.name)).toEqual(['Ange Mukamana']);
    expect(body.landlords.accounts.totalAtEnd).toBe(0);
    expect(body.choices).toContainEqual({ label: 'Search', value: '“mukam”' });
  });
});
