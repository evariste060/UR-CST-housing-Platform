import type { Prisma } from '@prisma/client';
import {
  neighbourhoodInputSchema,
  type AdminNeighbourhood,
  type NeighbourhoodInput,
} from '@urcst/shared';
import { Router, type Request } from 'express';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import { requireAuth, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';

/** Listings that keep a neighbourhood in use: everything the landlord has not deleted. */
const IN_USE = { deletedAt: null } satisfies Prisma.PropertyWhereInput;

const SECTOR_SELECT = {
  code: true,
  name: true,
  distanceKm: true,
  parent: { select: { name: true } },
  neighbourhood: { select: { addedAt: true } },
  _count: { select: { sectorProperties: { where: IN_USE } } },
} satisfies Prisma.AreaSelect;

type SectorRow = Prisma.AreaGetPayload<{ select: typeof SECTOR_SELECT }>;

function toNeighbourhood(row: SectorRow): AdminNeighbourhood {
  return {
    code: row.code,
    name: row.name,
    districtName: row.parent?.name ?? '',
    distanceKm: row.distanceKm.toNumber(),
    added: row.neighbourhood !== null,
    addedAt: row.neighbourhood?.addedAt.toISOString() ?? null,
    listingCount: row._count.sectorProperties,
  };
}

const sectorNotFound = () =>
  new AppError(404, 'NOT_FOUND', 'This sector is not in the official list. Choose it again.');

async function findSector(code: string) {
  const row = await prisma.area.findFirst({
    where: { code, level: 'SECTOR' },
    select: SECTOR_SELECT,
  });
  if (!row) throw sectorNotFound();
  return row;
}

function log(req: Request, action: string, sector: SectorRow, text: string) {
  return prisma.activityLog.create({
    data: {
      actorId: req.user!.id,
      action,
      targetType: 'Neighbourhood',
      targetId: sector.code,
      text: `${req.user!.fullName} ${text} ${sector.name}`,
    },
  });
}

/**
 * Administrators choose which official sectors are UR-CST neighbourhoods. The sectors themselves
 * (names, codes, outlines) are fixed reference data and are never edited here.
 */
export function adminNeighbourhoodsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  // The City of Kigali has 35 sectors, so the whole list fits on one page.
  router.get('/neighbourhoods', async (_req, res) => {
    const rows = await prisma.area.findMany({
      where: { level: 'SECTOR' },
      orderBy: [{ distanceKm: 'asc' }, { name: 'asc' }],
      select: SECTOR_SELECT,
    });
    res.json({ items: rows.map(toNeighbourhood) });
  });

  router.post('/neighbourhoods', validate(neighbourhoodInputSchema), async (req, res) => {
    const { sectorCode } = req.body as NeighbourhoodInput;
    const sector = await findSector(sectorCode);
    if (sector.neighbourhood) {
      throw new AppError(409, 'ALREADY_ADDED', `${sector.name} is already a neighbourhood.`);
    }
    await prisma.neighbourhood.create({ data: { sectorCode } });
    await log(req, 'NEIGHBOURHOOD_ADDED', sector, 'added the neighbourhood');
    res.status(201).json(toNeighbourhood(await findSector(sectorCode)));
  });

  router.delete('/neighbourhoods/:code', async (req, res) => {
    const sector = await findSector(req.params.code as string);
    if (!sector.neighbourhood) {
      throw new AppError(404, 'NOT_FOUND', `${sector.name} is not on the neighbourhood list.`);
    }
    const count = sector._count.sectorProperties;
    if (count > 0) {
      throw new AppError(
        409,
        'NEIGHBOURHOOD_IN_USE',
        count === 1
          ? `${sector.name} cannot be removed because 1 listing is there. Remove or move that listing first.`
          : `${sector.name} cannot be removed because ${count} listings are there. Remove or move those listings first.`,
      );
    }
    await prisma.neighbourhood.delete({ where: { sectorCode: sector.code } });
    await log(req, 'NEIGHBOURHOOD_REMOVED', sector, 'removed the neighbourhood');
    res.json(toNeighbourhood(await findSector(sector.code)));
  });

  return router;
}
