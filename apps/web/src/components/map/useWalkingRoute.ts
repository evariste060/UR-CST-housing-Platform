import { useQuery } from '@tanstack/react-query';
import { CAMPUS, type LatLng } from '@urcst/shared';
import { hasMapbox, MAPBOX_TOKEN } from './token';

export interface WalkingRoute {
  /** [lng, lat] points along the paths. */
  points: [number, number][];
  metres: number;
  seconds: number;
}

/** The walking route from the campus gate to the house, from Mapbox Directions. */
export function useWalkingRoute(to: LatLng) {
  return useQuery({
    queryKey: ['walking-route', to.lat, to.lng],
    enabled: hasMapbox(),
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
    queryFn: async ({ signal }): Promise<WalkingRoute | null> => {
      const ends = `${CAMPUS.lng},${CAMPUS.lat};${to.lng},${to.lat}`;
      const params = new URLSearchParams({
        geometries: 'geojson',
        overview: 'full',
        access_token: MAPBOX_TOKEN,
      });
      const res = await fetch(
        `https://api.mapbox.com/directions/v5/mapbox/walking/${ends}?${params}`,
        { signal },
      );
      if (!res.ok) throw new Error(`Directions failed: ${res.status}`);
      const body = (await res.json()) as {
        routes?: {
          distance: number;
          duration: number;
          geometry: { coordinates: [number, number][] };
        }[];
      };
      const route = body.routes?.[0];
      if (!route) return null;
      return {
        points: route.geometry.coordinates,
        metres: route.distance,
        seconds: route.duration,
      };
    },
  });
}

/** Opens walking directions from campus in Google Maps, or its app on a phone. */
export const walkingFromCampusUrl = ({ lat, lng }: LatLng) =>
  `https://www.google.com/maps/dir/?api=1&origin=${CAMPUS.lat},${CAMPUS.lng}&destination=${lat},${lng}&travelmode=walking`;
