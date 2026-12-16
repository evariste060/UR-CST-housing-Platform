import { z } from 'zod';

/** Rwanda's administrative levels, from the largest to the smallest. */
export const AREA_LEVELS = ['PROVINCE', 'DISTRICT', 'SECTOR', 'CELL', 'VILLAGE'] as const;
export type AreaLevel = (typeof AREA_LEVELS)[number];

export const AREA_LEVEL_LABELS: Record<AreaLevel, string> = {
  PROVINCE: 'Province',
  DISTRICT: 'District',
  SECTOR: 'Sector',
  CELL: 'Cell',
  VILLAGE: 'Village',
};

/** Official NISR codes grow by level: 1, 11, 1101, 110101, 11010102. */
const CODE_LENGTHS: Record<number, AreaLevel> = {
  1: 'PROVINCE',
  2: 'DISTRICT',
  4: 'SECTOR',
  6: 'CELL',
  8: 'VILLAGE',
};

export const areaCodeSchema = z.string().regex(/^\d{1,8}$/, 'Choose a place from the list.');

export function areaLevel(code: string): AreaLevel | undefined {
  return /^\d+$/.test(code) ? CODE_LENGTHS[code.length] : undefined;
}

/** The codes of an area and everything above it, largest first: 1, 11, 1101, … */
export function areaCodePath(code: string): string[] {
  return [1, 2, 4, 6, 8].filter((length) => length <= code.length).map((n) => code.slice(0, n));
}

export const sectorCodeOf = (villageCode: string) => villageCode.slice(0, 4);

export interface LatLng {
  lat: number;
  lng: number;
}

/** west, south, east, north */
export type Bbox = [number, number, number, number];

/** Outline rings as [lng, lat] points, as GeoJSON keeps them. */
export type Outline = [number, number][][];

/** The pilot covers the City of Kigali. */
export const KIGALI_BBOX: Bbox = [29.97752, -2.07982, 30.27713, -1.77955];

/** College of Science and Technology, Nyarugenge campus (OpenStreetMap). */
export const CAMPUS: LatLng = { lat: -1.95917, lng: 30.06307 };

export const insideBbox = ({ lat, lng }: LatLng, [west, south, east, north]: Bbox) =>
  lng >= west && lng <= east && lat >= south && lat <= north;

export const coordsSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/** Straight-line distance in km, rounded to one decimal as the project stores it. */
export function distanceKm(from: LatLng, to: LatLng = CAMPUS) {
  const radius = 6371;
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = rad(to.lat - from.lat);
  const dLng = rad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLng / 2) ** 2;
  const km = 2 * radius * Math.asin(Math.sqrt(a));
  return Math.round(km * 10) / 10;
}

/** Even-odd test, so holes and areas made of several pieces both work. */
export function insideOutline({ lat, lng }: LatLng, outline: Outline) {
  let inside = false;
  for (const ring of outline) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!;
      const [xj, yj] = ring[j]!;
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
  }
  return inside;
}

export interface AreaDto {
  code: string;
  level: AreaLevel;
  name: string;
  parentCode: string | null;
  centre: LatLng;
  bbox: Bbox;
  outline: Outline;
}

/** Where a listing is, from the village up to the district. */
export interface PlaceNames {
  village: string;
  cell: string;
  sector: string;
  district: string;
}

export const areaChildrenQuerySchema = z.object({
  parent: areaCodeSchema.optional(),
  /** "all" lists every official place; by default only UR-CST neighbourhood sectors are offered. */
  scope: z.enum(['neighbourhoods', 'all']).default('neighbourhoods'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type AreaChildrenQuery = z.infer<typeof areaChildrenQuerySchema>;

/** Opens turn-by-turn directions in Google Maps, or its app on a phone. */
export const directionsUrl = ({ lat, lng }: LatLng) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
