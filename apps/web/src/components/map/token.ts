/** A public Mapbox token (it starts with pk.), set as VITE_MAPBOX_TOKEN in apps/web/.env. */
export const MAPBOX_TOKEN: string = import.meta.env.VITE_MAPBOX_TOKEN ?? '';

export const hasMapbox = () => MAPBOX_TOKEN.startsWith('pk.');
