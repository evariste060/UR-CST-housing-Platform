import { CAMPUS, type PropertySummary } from '@urcst/shared';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { MAPBOX_TOKEN } from './token';

export interface ListingsMapProps {
  listings: PropertySummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  label: string;
  /** Builds a marker's accessible name, for example "Sunny Room, 80,000 RWF". */
  markerLabel: (listing: PropertySummary) => string;
  priceLabel: (listing: PropertySummary) => string;
}

const MARKER =
  'cursor-pointer rounded-full border-2 border-white px-2.5 py-1 text-[0.8125rem] font-bold whitespace-nowrap shadow-raised focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink';

/** Price markers for each listing that has a map pin, with the campus for reference. */
export default function ListingsMapbox({
  listings,
  selectedId,
  onSelect,
  label,
  markerLabel,
  priceLabel,
}: ListingsMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markers = useRef(
    new Map<string, { marker: mapboxgl.Marker; element: HTMLButtonElement }>(),
  );
  const latest = useRef(onSelect);
  useLayoutEffect(() => {
    latest.current = onSelect;
  });

  useEffect(() => {
    if (!container.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const dark = document.documentElement.classList.contains('dark');
    const map = new mapboxgl.Map({
      container: container.current,
      style: dark ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/streets-v12',
      center: [CAMPUS.lng, CAMPUS.lat],
      zoom: 13,
      scrollZoom: false,
    });
    mapRef.current = map;
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    const campus = document.createElement('div');
    campus.className =
      'rounded-md border-2 border-white bg-ink px-2 py-0.5 text-xs font-bold text-white shadow-raised';
    campus.textContent = 'UR-CST';
    campus.setAttribute('aria-hidden', 'true');
    new mapboxgl.Marker({ element: campus }).setLngLat([CAMPUS.lng, CAMPUS.lat]).addTo(map);
    const current = markers.current;
    return () => {
      current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // One marker per listing with a pin. Markers are buttons, so the keyboard reaches them too.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const wanted = new Set(listings.map(({ id }) => id));
    for (const [id, { marker }] of markers.current) {
      if (!wanted.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }
    const bounds = new mapboxgl.LngLatBounds([CAMPUS.lng, CAMPUS.lat], [CAMPUS.lng, CAMPUS.lat]);
    for (const listing of listings) {
      if (!listing.coords) continue;
      bounds.extend([listing.coords.lng, listing.coords.lat]);
      if (markers.current.has(listing.id)) continue;
      const element = document.createElement('button');
      element.type = 'button';
      element.textContent = priceLabel(listing);
      element.setAttribute('aria-label', markerLabel(listing));
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        latest.current(listing.id);
      });
      const marker = new mapboxgl.Marker({ element })
        .setLngLat([listing.coords.lng, listing.coords.lat])
        .addTo(map);
      // Mapbox marks markers as images and names them "Map marker": keep them real, named buttons.
      element.removeAttribute('role');
      element.setAttribute('aria-label', markerLabel(listing));
      markers.current.set(listing.id, { marker, element });
    }
    if (listings.some(({ coords }) => coords))
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 0 });
  }, [listings, markerLabel, priceLabel]);

  // The chosen marker stands out by colour, an outline and its order on top.
  useEffect(() => {
    for (const [id, { element }] of markers.current) {
      const on = id === selectedId;
      element.setAttribute(
        'class',
        `${MARKER} ${on ? 'z-10 bg-ink text-white ring-2 ring-blue' : 'bg-blue text-white'}`,
      );
      element.setAttribute('aria-pressed', String(on));
    }
  }, [selectedId, listings]);

  return <div ref={container} className="h-full w-full" role="region" aria-label={label} />;
}
