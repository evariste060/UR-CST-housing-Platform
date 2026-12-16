import { areaCodePath } from '@urcst/shared';
import { prisma } from '../db';

/**
 * Each place as people say it, smallest first and without the province:
 * "Biryogo, Biryogo, Nyarugenge, Nyarugenge" (village, cell, sector, district).
 */
export async function placeLines(codes: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(codes)];
  const all = [...new Set(unique.flatMap(areaCodePath))];
  const rows = await prisma.area.findMany({
    where: { code: { in: all } },
    select: { code: true, name: true },
  });
  const names = new Map(rows.map(({ code, name }) => [code, name]));
  return new Map(
    unique.map((code) => [
      code,
      areaCodePath(code)
        .slice(1)
        .map((part) => names.get(part) ?? part)
        .reverse()
        .join(', '),
    ]),
  );
}
