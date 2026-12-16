import type { Prisma } from '@prisma/client';
import {
  areaChildrenQuerySchema,
  areaCodePath,
  areaCodeSchema,
  type AreaDto,
  type Outline,
  type Paginated,
} from '@urcst/shared';
import { Router } from 'express';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import { parseQuery } from '../middleware/validate';

type AreaRow = Prisma.AreaGetPayload<object>;

function toArea(row: AreaRow): AreaDto {
  return {
    code: row.code,
    level: row.level,
    name: row.name,
    parentCode: row.parentCode,
    centre: { lat: row.lat, lng: row.lng },
    bbox: [row.west, row.south, row.east, row.north],
    outline: row.outline as Outline,
  };
}

const areaNotFound = () =>
  new AppError(404, 'AREA_NOT_FOUND', 'This place is not in the list. Choose it again.');

export const areasRouter = Router();

/** The places inside one place, A to Z. Without a parent, the provinces. Sectors: neighbourhoods only. */
areasRouter.get('/', async (req, res) => {
  const { parent, scope, page, pageSize } = parseQuery(areaChildrenQuerySchema, req.query);
  // Landlords can only list houses in the UR-CST neighbourhoods an administrator has added, so
  // only those sectors, and the districts that hold them, are offered. Students saying where they
  // live may live anywhere, so they ask for every place.
  const where: Prisma.AreaWhereInput = {
    ...(parent ? { parentCode: parent } : { parentCode: null }),
    ...(scope === 'neighbourhoods' && {
      OR: [
        { level: { notIn: ['DISTRICT', 'SECTOR'] } },
        { level: 'SECTOR', neighbourhood: { isNot: null } },
        { level: 'DISTRICT', children: { some: { neighbourhood: { isNot: null } } } },
      ],
    }),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.area.findMany({
      where,
      orderBy: { name: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.area.count({ where }),
  ]);
  const body: Paginated<AreaDto> = { items: rows.map(toArea), total, page, pageSize };
  res.json(body);
});

/** A place and every place above it, largest first, so the wizard can show a saved choice. */
areasRouter.get('/:code/path', async (req, res) => {
  const parsed = areaCodeSchema.safeParse(req.params.code);
  if (!parsed.success) throw areaNotFound();

  const codes = areaCodePath(parsed.data);
  const rows = await prisma.area.findMany({ where: { code: { in: codes } } });
  if (rows.length !== codes.length) throw areaNotFound();

  const byCode = new Map(rows.map((row) => [row.code, row]));
  res.json({ items: codes.map((code) => toArea(byCode.get(code) as AreaRow)) });
});
