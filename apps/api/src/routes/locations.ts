import type { LocationDto } from '@urcst/shared';
import { Router } from 'express';
import { prisma } from '../db';
import { PUBLIC_LISTING } from '../lib/propertyDto';

/** Sectors that have at least one listing students can see, nearest to campus first. */
export async function listedSectors(): Promise<LocationDto[]> {
  const rows = await prisma.area.findMany({
    where: { level: 'SECTOR', sectorProperties: { some: PUBLIC_LISTING } },
    orderBy: [{ distanceKm: 'asc' }, { name: 'asc' }],
    select: { code: true, name: true, distanceKm: true },
  });
  return rows.map(({ code, name, distanceKm }) => ({
    id: code,
    name,
    distanceKm: distanceKm.toNumber(),
  }));
}

export const listedSectorNames = async () => (await listedSectors()).map(({ name }) => name);

export const locationsRouter = Router();

// At most 35 sectors in the City of Kigali, so the list is never long enough to need pages.
locationsRouter.get('/', async (_req, res) => {
  res.json({ items: await listedSectors() });
});
