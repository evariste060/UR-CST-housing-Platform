import { CAMPUS, type AreaDto, type LatLng } from '@urcst/shared';
import type { FeatureCollection } from 'geojson';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { MAPBOX_TOKEN } from './token';

export interface MapboxMapProps {
  /** What the map frames, and outlines in blue. */
  focus: AreaDto | null;
  /** Places the landlord can pick next. Tapping one chooses it. */
  choices?: AreaDto[];
  onChoose?: (code: string) => void;
  pin: LatLng | null;
  /** When set, tapping the map or dragging the pin moves the house. */
  onPin?: (coords: LatLng) => void;
  /** A walking route to draw, as [lng, lat] points. */
  route?: [number, number][] | null;
  /** Read by screen readers instead of the map. */
  label: string;
}

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

function polygons(areas: AreaDto[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: areas
      .filter(({ outline }) => outline.length > 0)
      .map(({ code, name, outline, centre }) => ({
        type: 'Feature',
        id: Number(code),
        properties: { code, name, lng: centre.lng, lat: centre.lat },
        geometry: { type: 'Polygon', coordinates: outline },
      })),
  };
}

function labels(areas: AreaDto[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: areas.map(({ code, name, centre }) => ({
      type: 'Feature',
      properties: { code, name },
      geometry: { type: 'Point', coordinates: [centre.lng, centre.lat] },
    })),
  };
}

function line(points: [number, number][] | null | undefined): FeatureCollection {
  if (!points?.length) return EMPTY;
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: points } },
    ],
  };
}

const BLUE = '#2563eb';
const KIGALI: [number, number, number, number] = [29.97752, -2.07982, 30.27713, -1.77955];

function source(map: mapboxgl.Map, id: string) {
  return map.getSource(id) as mapboxgl.GeoJSONSource | undefined;
}

function pinElement() {
  const element = document.createElement('div');
  element.className =
    'block size-8 rounded-[50%_50%_50%_0] -rotate-45 border-[3px] border-white bg-blue shadow-raised cursor-grab';
  element.setAttribute('aria-hidden', 'true');
  return element;
}

function campusElement() {
  const element = document.createElement('div');
  element.className =
    'rounded-md border-2 border-white bg-ink px-2 py-0.5 text-xs font-bold text-white shadow-raised';
  element.textContent = 'UR-CST';
  element.setAttribute('aria-hidden', 'true');
  return element;
}

/** A Mapbox map of Kigali. Only loaded when a page shows a map, because mapbox-gl is large. */
export default function MapboxMap({
  focus,
  choices = [],
  onChoose,
  pin,
  onPin,
  route,
  label,
}: MapboxMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const marker = useRef<mapboxgl.Marker | null>(null);
  const ready = useRef(false);
  const redraw = useRef<() => void>(() => undefined);
  // The handlers change on every render; the map listens once and reads the latest.
  const latest = useRef({ onChoose, onPin, focus, choices, pin, route });
  useLayoutEffect(() => {
    latest.current = { onChoose, onPin, focus, choices, pin, route };
  });

  useEffect(() => {
    if (!container.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const dark = document.documentElement.classList.contains('dark');
    const map = new mapboxgl.Map({
      container: container.current,
      style: dark ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/streets-v12',
      bounds: latest.current.focus?.bbox ?? KIGALI,
      fitBoundsOptions: { padding: 24 },
      // No dark "Use Ctrl + scroll to zoom" cover: the mouse wheel scrolls the page,
      // and people zoom with the + and − buttons, a double-click or a pinch.
      scrollZoom: false,
    });
    mapRef.current = map;
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');

    new mapboxgl.Marker({ element: campusElement() })
      .setLngLat([CAMPUS.lng, CAMPUS.lat])
      .addTo(map);

    map.on('load', () => {
      map.addSource('choices', { type: 'geojson', data: EMPTY });
      map.addSource('choice-labels', { type: 'geojson', data: EMPTY });
      map.addSource('focus', { type: 'geojson', data: EMPTY });
      map.addSource('route', { type: 'geojson', data: EMPTY });

      map.addLayer({
        id: 'choices-fill',
        type: 'fill',
        source: 'choices',
        paint: {
          'fill-color': BLUE,
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.25, 0.06],
        },
      });
      map.addLayer({
        id: 'choices-line',
        type: 'line',
        source: 'choices',
        paint: { 'line-color': BLUE, 'line-width': 1, 'line-opacity': 0.6 },
      });
      map.addLayer({
        id: 'focus-line',
        type: 'line',
        source: 'focus',
        paint: { 'line-color': BLUE, 'line-width': 3 },
      });
      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': BLUE, 'line-width': 5, 'line-dasharray': [0.5, 1.5] },
      });
      map.addLayer({
        id: 'choice-names',
        type: 'symbol',
        source: 'choice-labels',
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 13,
          'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': dark ? '#ffffff' : '#0f172a',
          'text-halo-color': dark ? '#0f172a' : '#ffffff',
          'text-halo-width': 1.5,
        },
      });

      let hovered: number | string | undefined;
      map.on('mousemove', 'choices-fill', (event) => {
        const id = (event.features?.[0] as { id?: number | string } | undefined)?.id;
        if (hovered !== undefined) map.setFeatureState({ source: 'choices', id: hovered }, {});
        hovered = id;
        if (id !== undefined) map.setFeatureState({ source: 'choices', id }, { hover: true });
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'choices-fill', () => {
        if (hovered !== undefined) map.setFeatureState({ source: 'choices', id: hovered }, {});
        hovered = undefined;
        map.getCanvas().style.cursor = latest.current.onPin ? 'crosshair' : '';
      });
      map.on('click', (event) => {
        const { onChoose: choose, onPin: place } = latest.current;
        if (place) {
          place({ lat: event.lngLat.lat, lng: event.lngLat.lng });
          return;
        }
        const [feature] = map.queryRenderedFeatures(event.point, { layers: ['choices-fill'] });
        const code = (feature as { properties?: { code?: string } } | undefined)?.properties?.code;
        if (code && choose) choose(code);
      });

      ready.current = true;
      draw();
    });

    function draw() {
      const { focus: area, choices: options, route: path } = latest.current;
      source(map, 'choices')?.setData(polygons(options));
      source(map, 'choice-labels')?.setData(labels(options));
      source(map, 'focus')?.setData(polygons(area ? [area] : []));
      source(map, 'route')?.setData(line(path));
    }
    redraw.current = draw;

    return () => {
      ready.current = false;
      marker.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Outlines and route follow the choices.
  useEffect(() => {
    if (ready.current) redraw.current();
  }, [focus, choices, route]);

  // Fly to each newly chosen place.
  const focusCode = focus?.code;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    map.fitBounds(focus.bbox, { padding: 32, maxZoom: 17, duration: 800 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the place changes
  }, [focusCode]);

  // The house pin.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!pin) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      marker.current = new mapboxgl.Marker({ element: pinElement(), anchor: 'bottom' })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      marker.current.on('dragend', () => {
        const at = marker.current?.getLngLat();
        if (at) latest.current.onPin?.({ lat: at.lat, lng: at.lng });
      });
    } else {
      marker.current.setLngLat([pin.lng, pin.lat]);
    }
    marker.current.setDraggable(Boolean(onPin));
    if (!map.getBounds()?.contains([pin.lng, pin.lat])) {
      map.easeTo({ center: [pin.lng, pin.lat], duration: 500 });
    }
  }, [pin, onPin]);

  useEffect(() => {
    const map = mapRef.current;
    if (map) map.getCanvas().style.cursor = onPin ? 'crosshair' : '';
  }, [onPin]);

  return (
    <div
      ref={container}
      className="h-full w-full"
      role="region"
      aria-label={label}
      data-testid="mapbox-map"
    />
  );
}
