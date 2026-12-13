import { readFileSync } from 'node:fs';
import type { AreaLevel, PrismaClient } from '@prisma/client';
import { distanceKm } from '@urcst/shared';

interface AreaRow {
  code: string;
  level: AreaLevel;
  name: string;
  parent: string | null;
  lat: number;
  lng: number;
  bbox: [number, number, number, number];
  outline: [number, number][][];
}

/**
 * The City of Kigali's official places, from "Rwanda Admin Boundaries and Villages" (NISR 2012
 * census mapping, published by the World Bank under CC BY 4.0). See prisma/data/README.md.
 */
export function readAreas(): AreaRow[] {
  const file = new URL('../data/kigali-areas.json', import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')) as AreaRow[];
}

/** Adds any place that is missing. Safe to run again. Returns how many places there are. */
export async function loadAreas(prisma: PrismaClient) {
  const rows = readAreas();
  const existing = await prisma.area.count();
  if (existing >= rows.length) return existing;

  // Parents come before their children in the file, so the foreign keys are always satisfied.
  for (const level of ['PROVINCE', 'DISTRICT', 'SECTOR', 'CELL', 'VILLAGE'] as const) {
    await prisma.area.createMany({
      data: rows
        .filter((row) => row.level === level)
        .map(({ code, level, name, parent, lat, lng, bbox, outline }) => ({
          code,
          level,
          name,
          parentCode: parent,
          lat,
          lng,
          west: bbox[0],
          south: bbox[1],
          east: bbox[2],
          north: bbox[3],
          outline,
          distanceKm: distanceKm({ lat, lng }),
        })),
      skipDuplicates: true,
    });
  }
  return prisma.area.count();
}

/** The starting UR-CST neighbourhoods: sectors within 5 km of campus. */
export const STARTING_NEIGHBOURHOOD_KM = 5;

/**
 * Adds the starting neighbourhoods, and every sector that already has a listing, so no listing is
 * outside the list. Safe to run again: sectors already on the list are kept.
 */
export async function loadNeighbourhoods(prisma: PrismaClient) {
  const sectors = await prisma.area.findMany({
    where: {
      level: 'SECTOR',
      OR: [{ distanceKm: { lte: STARTING_NEIGHBOURHOOD_KM } }, { sectorProperties: { some: {} } }],
    },
    select: { code: true },
  });
  await prisma.neighbourhood.createMany({
    data: sectors.map(({ code }) => ({ sectorCode: code })),
    skipDuplicates: true,
  });
}
