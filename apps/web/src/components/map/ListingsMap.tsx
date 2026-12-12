import type { PropertySummary } from '@urcst/shared';
import { lazy, Suspense, useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatKm, formatRwf, typeLabel } from '../../lib/format';
import { t, tNode } from '../../i18n';
import { AvailabilityBadge } from '../Badge';
import { buttonClass } from '../Button';
import { Icon } from '../Icon';
import { LandlordCheckedBadge } from '../LandlordChecked';
import { hasMapbox } from './token';

const ListingsMapbox = lazy(() => import('./ListingsMapbox'));

const shortPrice = (rent: number) => (rent >= 1000 ? `${Math.round(rent / 1000)}k` : String(rent));

function Preview({ listing }: { listing: PropertySummary }) {
  return (
    <article
      className="pcard flex flex-col overflow-hidden rounded-lg border border-line bg-card"
      aria-live="polite"
    >
      {listing.coverUrl && (
        <img className="h-40 w-full object-cover" src={listing.coverUrl} alt="" />
      )}
      <div className="flex flex-col gap-2 p-4">
        <span className="t-price num">
          {formatRwf(listing.rentRwf)}{' '}
          <span className="text-base font-normal text-muted">{t('/ month')}</span>
        </span>
        <Link className="title font-semibold" to={`/properties/${listing.id}`}>
          {listing.title}
        </Link>
        <span className="t-support">
          {tNode(typeLabel(listing))} · {listing.area}
        </span>
        <span className="inline-flex items-center gap-1">
          <Icon name="pin" />
          <span className="num">{formatKm(listing.distanceKm)}</span> {t('from UR-CST')}
        </span>
        <span className="flex flex-wrap gap-2">
          <AvailabilityBadge availability={listing.availability} />
          {listing.furnished === true && <span className="fchip">{t('Furnished')}</span>}
          {listing.landlordChecked && <LandlordCheckedBadge />}
        </span>
        <Link className={buttonClass({ size: 'sm' })} to={`/properties/${listing.id}`}>
          {t('View details')}
        </Link>
      </div>
    </article>
  );
}

/**
 * Search results on a map. Every listing is also in the list beside it, so the map is never the
 * only way to reach one.
 */
export function ListingsMap({ listings }: { listings: PropertySummary[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pinned = listings.filter(({ coords }) => coords !== null);
  const selected = listings.find(({ id }) => id === selectedId) ?? null;
  const markerLabel = useCallback(
    (listing: PropertySummary) =>
      t('{title}, {price} a month, {distance} from campus', {
        title: listing.title,
        price: formatRwf(listing.rentRwf),
        distance: formatKm(listing.distanceKm),
      }),
    [],
  );
  const priceLabel = useCallback((listing: PropertySummary) => shortPrice(listing.rentRwf), []);

  return (
    <div className="grid gap-4 desktop:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-2">
        <div className="map-box relative h-[28rem] overflow-hidden rounded-lg border border-line bg-surface max-phone:h-80">
          {hasMapbox() ? (
            <Suspense fallback={<p className="t-help p-6">{t('Loading the map…')}</p>}>
              <ListingsMapbox
                listings={pinned}
                selectedId={selectedId}
                onSelect={setSelectedId}
                label={t('Map of the listings found')}
                markerLabel={markerLabel}
                priceLabel={priceLabel}
              />
            </Suspense>
          ) : (
            <p className="t-help flex h-full items-center justify-center gap-2 p-6 text-center">
              <Icon name="map" />
              {t('The map is not available right now. Use the list instead.')}
            </p>
          )}
        </div>
        <p className="t-support m-0">
          {t(
            '{count} of {total} listings have a map pin. Prices on the map are in thousands of RWF.',
            {
              count: pinned.length,
              total: listings.length,
            },
          )}
        </p>
      </div>
      <div className="flex flex-col gap-3">
        {selected ? (
          <Preview listing={selected} />
        ) : (
          <p className="notice m-0">
            <Icon name="info" />
            <span>{t('Choose a price on the map, or a listing below, to see its details.')}</span>
          </p>
        )}
        <ul
          className="m-0 flex max-h-[22rem] list-none flex-col gap-1 overflow-y-auto p-0"
          aria-label={t('Listings on the map')}
        >
          {listings.map((listing) => (
            <li key={listing.id}>
              <button
                type="button"
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-line bg-card px-3 py-2 text-left hover:bg-surface aria-pressed:border-blue aria-pressed:bg-blue aria-pressed:text-white"
                aria-pressed={listing.id === selectedId}
                onClick={() => setSelectedId(listing.id)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {listing.id === selectedId && <Icon name="check" />}
                  <span className="truncate font-semibold">{listing.title}</span>
                </span>
                <span className="num flex-none text-sm">{formatRwf(listing.rentRwf)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
