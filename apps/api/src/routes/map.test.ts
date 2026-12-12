import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createListing, createTestApp, createUser } from '../test/helpers';

beforeEach(clearDatabase);

describe('listings on the map', () => {
  it('gives each listing its pin, whether it is furnished, and the landlord check', async () => {
    const { app } = createTestApp();
    const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
    await prisma.landlordProfile.update({
      where: { userId: owner.id },
      data: { verificationStatus: 'VERIFIED' },
    });
    const listing = await createListing(owner.id, {
      latitude: -1.95,
      longitude: 30.06,
      furnished: true,
    });

    const { body } = await request(app).get('/api/properties');

    expect(body.items).toEqual([
      expect.objectContaining({
        id: listing.id,
        coords: { lat: -1.95, lng: 30.06 },
        furnished: true,
        landlordChecked: true,
      }),
    ]);
  });

  it('never calls a landlord checked until an administrator approves them', async () => {
    const { app } = createTestApp();
    const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
    await prisma.landlordProfile.update({
      where: { userId: owner.id },
      data: { verificationStatus: 'PENDING' },
    });
    await createListing(owner.id);

    const { body } = await request(app).get('/api/properties');
    expect(body.items[0].landlordChecked).toBe(false);
  });

  it('filters by rent, type, furnished and availability, as the markers do', async () => {
    const { app } = createTestApp();
    const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
    const cheapFurnished = await createListing(owner.id, { rentRwf: 50_000, furnished: true });
    await createListing(owner.id, { rentRwf: 50_000, furnished: false });
    await createListing(owner.id, { rentRwf: 50_000, furnished: null });
    await createListing(owner.id, { rentRwf: 150_000, furnished: true });
    const studio = await createListing(owner.id, {
      rentRwf: 60_000,
      type: 'STUDIO',
      furnished: true,
    });
    await createListing(owner.id, { rentRwf: 60_000, furnished: true, availability: 'OCCUPIED' });

    const ids = async (query: string) =>
      (await request(app).get(`/api/properties?${query}`)).body.items.map(
        ({ id }: { id: string }) => id,
      );

    expect((await ids('maxRent=70000&furnished=yes&availableOnly=true')).sort()).toEqual(
      [cheapFurnished.id, studio.id].sort(),
    );
    expect(await ids('maxRent=70000&furnished=yes&availableOnly=true&types=STUDIO')).toEqual([
      studio.id,
    ]);
    expect(await ids('furnished=no')).toHaveLength(1);
    expect((await request(app).get('/api/properties?furnished=maybe')).status).toBe(400);
  });

  it('keeps a listing hidden by an administrator off the map and out of search', async () => {
    const { app } = createTestApp();
    const owner = await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
    const hidden = await createListing(owner.id, { hiddenAt: new Date() });

    expect((await request(app).get('/api/properties')).body.items).toEqual([]);
    expect((await request(app).get(`/api/properties/${hidden.id}`)).status).toBe(404);
  });
});
