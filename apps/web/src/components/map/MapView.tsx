import { lazy, Suspense } from 'react';
import { Icon } from '../Icon';
import { t } from '../../i18n';
import type { MapboxMapProps } from './MapboxMap';
import { hasMapbox } from './token';

const MapboxMap = lazy(() => import('./MapboxMap'));

function MapNotice({ children }: { children: string }) {
  return (
    <div className="grid h-full place-items-center p-6 text-center">
      <p className="t-help m-0 flex max-w-[36ch] items-start gap-2">
        <Icon name="map" />
        <span>{children}</span>
      </p>
    </div>
  );
}

/**
 * A real map of Kigali, or a short message when the map cannot be shown. Every page that uses it
 * also gives the same information in words, so nobody depends on the map.
 */
export function MapView({ className = '', ...props }: MapboxMapProps & { className?: string }) {
  return (
    <div
      className={`map-box relative overflow-hidden rounded-lg border border-line bg-surface ${className}`}
    >
      {hasMapbox() ? (
        <Suspense fallback={<MapNotice>{t('Loading the map…')}</MapNotice>}>
          <MapboxMap {...props} />
        </Suspense>
      ) : (
        <MapNotice>
          {t(
            'The map is not available right now. The place names and directions below still work.',
          )}
        </MapNotice>
      )}
    </div>
  );
}
