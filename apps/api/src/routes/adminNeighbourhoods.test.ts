import type { AdminNeighbourhood, ListingForm } from '@urcst/shared';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadNeighbourhoods } from '../../prisma/seed/areas';
import { prisma } from '../db';
import {
  clearDatabase,
  createListing,
  createTestApp,
  createUser,
  PASSWORD,
  TEST_PLACE,
} from '../test/helpers';

/** Masaka, 17 km from campus: not a starting neighbourhood. */
const FAR_SECTOR = '1308';
/** Biryogo village in Masaka, and a pin at its middle. */
const FAR_PLACE = { villageCode: '13080201', coords: { lat: -1.99974, lng: 30.19378 } };

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

beforeEach(async () => {
  await clearDatabase();
  await prisma.neighbourhood.deleteMany({ where: { sectorCode: FAR_SECTOR } });
  await loadNeighbourhoods(prisma);
});

// The list is shared reference data in the test database, so put the starting list back.
afterAll(async () => {
  await prisma.neighbourhood.deleteMany({ where: { sectorCode: FAR_SECTOR } });
  await loadNeighbourhoods(prisma);
});

type App = ReturnType<typeof createTestApp>['app'];

async function logIn(app: App, email: string, role: 'ADMIN' | 'LANDLORD' | 'STUDENT') {
  await createUser({ email, role });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  return agent;
}

async function setUp() {
  const test = createTestApp();
  const admin = await logIn(test.app, 'admin@example.com', 'ADMIN');
  return { ...test, admin };
}

const find = (items: AdminNeighbourhood[], code: string) =>
  items.find((item) => item.code === code) as AdminNeighbourhood;

describe('admin neighbourhoods', () => {
  it('are for administrators only', async () => {
    const { app } = createTestApp();
    expect((await request(app).get('/api/admin/neighbourhoods')).status).toBe(401);

    const landlord = await logIn(app, 'landlord@example.com', 'LANDLORD');
    expect((await landlord.get('/api/admin/neighbourhoods')).status).toBe(403);
    expect(
      (await landlord.post('/api/admin/neighbourhoods').send({ sectorCode: FAR_SECTOR })).status,
    ).toBe(403);
  });

  it('lists all 35 official sectors, nearest first, with whether each is added', async () => {
    const { admin } = await setUp();
    const owner = await createUser({ email: 'owner@example.com', role: 'LANDLORD' });
    await createListing(owner.id);
    await createListing(owner.id, { deletedAt: new Date() });

    const { status, body } = await admin.get('/api/admin/neighbourhoods');

    expect(status).toBe(200);
    const items = body.items as AdminNeighbourhood[];
    expect(items).toHaveLength(35);
    expect(items[0]).toMatchObject({ code: '1109', name: 'Nyarugenge', added: true });
    expect(find(items, '1109')).toMatchObject({ districtName: 'Nyarugenge', listingCount: 1 });
    expect(find(items, FAR_SECTOR)).toMatchObject({ name: 'Masaka', added: false, addedAt: null });
  });

  it('adds a sector, logs it, and refuses to add it twice', async () => {
    const { admin } = await setUp();

    const added = await admin.post('/api/admin/neighbourhoods').send({ sectorCode: FAR_SECTOR });

    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ code: FAR_SECTOR, added: true });
    expect(
      await prisma.activityLog.findFirst({ where: { action: 'NEIGHBOURHOOD_ADDED' } }),
    ).toMatchObject({ targetId: FAR_SECTOR, text: 'Test Person added the neighbourhood Masaka' });

    const again = await admin.post('/api/admin/neighbourhoods').send({ sectorCode: FAR_SECTOR });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_ADDED');
  });

  it('only adds official sectors', async () => {
    const { admin } = await setUp();

    expect(
      (await admin.post('/api/admin/neighbourhoods').send({ sectorCode: 'Kiyovu' })).status,
    ).toBe(400);
    expect(
      (await admin.post('/api/admin/neighbourhoods').send({ sectorCode: '9999' })).status,
    ).toBe(404);
    // A district code is four digits too short of a sector's shape, a cell code too long.
    expect(
      (await admin.post('/api/admin/neighbourhoods').send({ sectorCode: '110903' })).status,
    ).toBe(400);
  });

  it('removes a sector with no listings, and logs it', async () => {
    const { admin } = await setUp();

    const { status, body } = await admin.delete('/api/admin/neighbourhoods/1101');

    expect(status).toBe(200);
    expect(body).toMatchObject({ code: '1101', added: false });
    expect(await prisma.neighbourhood.findUnique({ where: { sectorCode: '1101' } })).toBeNull();
    expect(
      await prisma.activityLog.findFirst({ where: { action: 'NEIGHBOURHOOD_REMOVED' } }),
    ).toMatchObject({ targetId: '1101' });
  });

  it('will not remove a sector that still has listings, drafts included', async () => {
    const { admin } = await setUp();
    const owner = await createUser({ email: 'owner@example.com', role: 'LANDLORD' });
    await createListing(owner.id, { reviewStatus: 'PENDING' });

    const { status, body } = await admin.delete(
      `/api/admin/neighbourhoods/${TEST_PLACE.sectorCode}`,
    );

    expect(status).toBe(409);
    expect(body.error.code).toBe('NEIGHBOURHOOD_IN_USE');
    expect(body.error.message).toContain('1 listing is there');
    expect(
      await prisma.neighbourhood.findUnique({ where: { sectorCode: TEST_PLACE.sectorCode } }),
    ).not.toBeNull();
  });

  it('answers 404 when removing a sector that is not on the list', async () => {
    const { admin } = await setUp();

    expect((await admin.delete(`/api/admin/neighbourhoods/${FAR_SECTOR}`)).status).toBe(404);
  });
});

describe('neighbourhoods and landlords', () => {
  async function landlordSetUp() {
    const { app, admin } = await setUp();
    const landlord = await logIn(app, 'landlord@example.com', 'LANDLORD');
    return { app, admin, landlord };
  }

  it('offer only added sectors, and the districts that hold them, in the place picker', async () => {
    const { admin, landlord } = await landlordSetUp();

    const kicukiro = await landlord.get('/api/areas?parent=13');
    const codes = (kicukiro.body.items as { code: string }[]).map(({ code }) => code);
    expect(codes).not.toContain(FAR_SECTOR);
    expect(codes).toContain('1303'); // Gikondo, 2.3 km

    await admin.post('/api/admin/neighbourhoods').send({ sectorCode: FAR_SECTOR });
    const after = await landlord.get('/api/areas?parent=13');
    expect((after.body.items as { code: string }[]).map(({ code }) => code)).toContain(FAR_SECTOR);
  });

  it('refuse a listing in a sector that is not a neighbourhood, until an admin adds it', async () => {
    const { admin, landlord } = await landlordSetUp();
    const { body: draft } = await landlord.post('/api/landlord/properties').send({
      title: 'Masaka Quiet Room',
      type: 'SINGLE',
      rooms: 1,
      description: 'A bright room in a quiet compound, with water included.',
      landmark: 'Near the health centre',
      rentRwf: 60000,
      availability: 'AVAILABLE',
      areaCode: FAR_PLACE.villageCode,
      coords: FAR_PLACE.coords,
    });
    await landlord
      .post(`/api/landlord/properties/${(draft as ListingForm).id}/photos`)
      .attach('photos', PNG, 'photo.png');

    const refused = await landlord.post(
      `/api/landlord/properties/${(draft as ListingForm).id}/submit`,
    );
    expect(refused.status).toBe(400);
    expect(refused.body.error.fields.areaCode).toContain('not one of the UR-CST neighbourhoods');

    await admin.post('/api/admin/neighbourhoods').send({ sectorCode: FAR_SECTOR });
    const accepted = await landlord.post(
      `/api/landlord/properties/${(draft as ListingForm).id}/submit`,
    );
    expect(accepted.status).toBe(200);
    expect(accepted.body.reviewStatus).toBe('PENDING');
  });
});
