import {
  AREA_LEVEL_LABELS,
  AREA_LEVELS,
  areaCodePath,
  distanceKm,
  insideBbox,
  insideOutline,
  KIGALI_BBOX,
  type AreaDto,
  type LatLng,
} from '@urcst/shared';
import { useEffect, useState } from 'react';
import { buttonClass } from '../../components/Button';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { MapView } from '../../components/map/MapView';
import { useAreaChildren } from '../../lib/areas';
import { formatKm } from '../../lib/format';
import { StepSection, StepSections } from './StepSection';
import type { StepProps } from './stepProps';
import { t } from '../../i18n';

/** About 10 metres, one press of an arrow button. */
const NUDGE = 0.0001;
const NUDGES = {
  up: [NUDGE, 0],
  down: [-NUDGE, 0],
  left: [0, -NUDGE],
  right: [0, NUDGE],
} as const;

type Nudge = keyof typeof NUDGES;

const round = (value: number) => Math.round(value * 1e6) / 1e6;

/** The lists for each level the landlord has reached: provinces, then what is inside each choice. */
function useLevels(path: string[]) {
  const provinces = useAreaChildren(undefined);
  const districts = useAreaChildren(path[0] ?? null);
  const sectors = useAreaChildren(path[1] ?? null);
  const cells = useAreaChildren(path[2] ?? null);
  const villages = useAreaChildren(path[3] ?? null);
  return [provinces, districts, sectors, cells, villages];
}

export function LocationStep({ values, errors, change }: StepProps) {
  const path = values.areaCode ? areaCodePath(values.areaCode) : [];
  const levels = useLevels(path);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');

  // The chosen place at each level, found in the list it was chosen from.
  const chosen = path.map((code, index) => levels[index]?.data?.find((area) => area.code === code));
  const deepest = chosen.at(-1) ?? null;
  const village = deepest?.level === 'VILLAGE' ? deepest : null;
  const nextIndex = path.length;
  const nextList = nextIndex < AREA_LEVELS.length ? (levels[nextIndex]?.data ?? []) : [];
  const failed = levels.some(({ isError }) => isError);

  // Only the City of Kigali is in the pilot, so it is chosen for the landlord.
  const provinces = levels[0]?.data;
  useEffect(() => {
    if (!values.areaCode && provinces?.length === 1) change({ areaCode: provinces[0]!.code });
  }, [values.areaCode, provinces, change]);

  function choose(area: AreaDto) {
    // A pin that is no longer inside the chosen place is taken away, so it cannot be left behind.
    const keep = values.coords && insideOutline(values.coords, area.outline);
    change({ areaCode: area.code, coords: keep ? values.coords : null });
  }

  function chooseCode(code: string) {
    const area = nextList.find((option) => option.code === code);
    if (area) choose(area);
  }

  function place(coords: LatLng) {
    setLocateError('');
    change({ coords: { lat: round(coords.lat), lng: round(coords.lng) } });
  }

  function nudge(direction: Nudge) {
    const from = values.coords ?? village?.centre;
    if (!from) return;
    const [dLat, dLng] = NUDGES[direction];
    place({ lat: from.lat + dLat, lng: from.lng + dLng });
  }

  function locateMe() {
    if (!('geolocation' in navigator)) {
      setLocateError(t('This browser cannot share your location. Tap the map instead.'));
      return;
    }
    setLocating(true);
    setLocateError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const here = { lat: coords.latitude, lng: coords.longitude };
        if (!insideBbox(here, KIGALI_BBOX)) {
          setLocateError(
            t('Your location is outside the City of Kigali. Stand at the house, or tap the map.'),
          );
          return;
        }
        place(here);
      },
      () => {
        setLocating(false);
        setLocateError(
          t('Your location could not be found. Allow location access, or tap the map instead.'),
        );
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  const outside = village && values.coords && !insideOutline(values.coords, village.outline);
  const mapLabel = village
    ? t('Map of {place}. Tap where the house is to place the pin.', { place: village.name })
    : t('Map of {place}. Tap a place on the map to choose it.', {
        place: deepest?.name ?? t('City of Kigali'),
      });

  return (
    <StepSections>
      <StepSection
        icon="pin"
        title={t('Where is the house?')}
        intro={t(
          'Choose each place in turn, from the district down to the village. The map follows your choices, and you can also tap a place on the map.',
        )}
      >
        <div className="grid gap-5 desktop:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] desktop:items-start">
          <div className="order-2 flex flex-col gap-4 desktop:order-1">
            <div className="grid gap-4 phone:grid-cols-2 desktop:grid-cols-1">
              {AREA_LEVELS.map((level, index) => {
                const list = levels[index];
                const id = `wz-area-${level.toLowerCase()}`;
                const ready = index === 0 || Boolean(path[index - 1]);
                const error =
                  index === nextIndex && level !== 'PROVINCE' && !village
                    ? errors.areaCode
                    : undefined;
                return (
                  <div key={level} className={error ? 'field has-error' : 'field'}>
                    <label htmlFor={id}>
                      {index + 1}. {t(AREA_LEVEL_LABELS[level])}
                      <span className="req" aria-hidden="true">
                        {' '}
                        *
                      </span>
                    </label>
                    <select
                      id={id}
                      className="select"
                      value={path[index] ?? ''}
                      disabled={!ready || list?.isPending}
                      aria-required
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `${id}-err` : undefined}
                      onChange={(event) => {
                        const area = list?.data?.find(({ code }) => code === event.target.value);
                        if (area) choose(area);
                      }}
                    >
                      <option value="" disabled>
                        {!ready
                          ? t('Choose the place above first')
                          : list?.isPending
                            ? t('Loading…')
                            : t('Choose…')}
                      </option>
                      {(list?.data ?? []).map(({ code, name }) => (
                        <option key={code} value={code}>
                          {name}
                        </option>
                      ))}
                    </select>
                    {error && (
                      <p className="err-msg" id={`${id}-err`}>
                        <Icon name="alert" />
                        {t(error)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            {failed && (
              <div className="notice err" role="alert">
                <Icon name="alert" />
                <span>
                  {t(
                    'The list of places could not be loaded. Check your connection and try again.',
                  )}
                </span>
              </div>
            )}
          </div>

          <div className="order-1 flex flex-col gap-3 desktop:sticky desktop:top-4 desktop:order-2">
            <MapView
              className="h-[300px] desktop:h-[420px]"
              focus={deepest}
              choices={village ? [] : nextList}
              onChoose={chooseCode}
              pin={values.coords}
              onPin={village ? place : undefined}
              label={mapLabel}
            />
            <p className="t-help m-0" aria-live="polite">
              {village
                ? t('Tap the map where the house is, or drag the pin.')
                : deepest
                  ? t('Choose the {level} in the list or on the map.', {
                      level: t(
                        AREA_LEVEL_LABELS[AREA_LEVELS[nextIndex] ?? 'VILLAGE'],
                      ).toLowerCase(),
                    })
                  : t('Loading the places…')}
            </p>
          </div>
        </div>
      </StepSection>

      {village && (
        <StepSection
          icon="target"
          title={t('Exact spot of the house')}
          intro={t(
            'Students use this pin to get directions. Put it on the house itself, not the road.',
          )}
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className={buttonClass({ variant: 'secondary' })}
                onClick={locateMe}
                disabled={locating}
              >
                <Icon name="target" />
                {locating ? t('Finding your location…') : t('Use my current location')}
              </button>
              <span className="t-help">{t('Works best when you are standing at the house.')}</span>
            </div>

            <div className="flex flex-col gap-2">
              <span className="t-label" id="nudge-label">
                {t('Move the pin a little (about 10 m each press)')}
              </span>
              <div className="flex flex-wrap gap-2" role="group" aria-labelledby="nudge-label">
                {(
                  [
                    ['up', 'North', 'chevD', 'rotate-180'],
                    ['down', 'South', 'chevD', ''],
                    ['left', 'West', 'chevL', ''],
                    ['right', 'East', 'chevR', ''],
                  ] as const
                ).map(([direction, name, icon, turn]) => (
                  <button
                    key={direction}
                    type="button"
                    className={buttonClass({ variant: 'secondary' })}
                    onClick={() => nudge(direction)}
                  >
                    <span className={`inline-flex ${turn}`}>
                      <Icon name={icon} />
                    </span>
                    {t(name)}
                  </button>
                ))}
              </div>
            </div>

            {values.coords ? (
              <div className="flex flex-col gap-2" aria-live="polite">
                <p className="m-0 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-semibold text-green-text">
                    <Icon name="check" /> {t('Pin placed')}
                  </span>
                  <span className="num">
                    {t('{km} from UR-CST in a straight line', {
                      km: formatKm(distanceKm(values.coords)),
                    })}
                  </span>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => change({ coords: null })}
                  >
                    {t('Remove pin')}
                  </button>
                </p>
                {outside && (
                  <div className="notice warn">
                    <Icon name="alert" />
                    <span>
                      {t(
                        'The pin is outside {village} village. Check that it is on the house, or choose the right village.',
                        { village: village.name },
                      )}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className={errors.coords ? 'err-msg m-0' : 't-help m-0'}>
                {errors.coords && <Icon name="alert" />}
                {errors.coords
                  ? t(errors.coords)
                  : t('No pin yet. Tap the map where the house is.')}
              </p>
            )}
            {locateError && (
              <p className="err-msg m-0" role="alert">
                <Icon name="alert" />
                {locateError}
              </p>
            )}
          </div>
        </StepSection>
      )}

      <StepSection
        icon="route"
        title={t('Finding the house')}
        intro={t('Directions students can follow on their first visit.')}
      >
        <div className="form-grid">
          <Field
            id="wz-landmark"
            label={t('Nearby landmark')}
            value={values.landmark}
            placeholder={t('e.g. Near Kiyovu roundabout')}
            required
            maxLength={120}
            error={errors.landmark}
            onChange={(landmark) => change({ landmark })}
          />
          <Field
            id="wz-address"
            label={t('Address or directions (optional)')}
            value={values.address}
            placeholder={t('e.g. KN 3 Ave, blue gate after the pharmacy')}
            maxLength={200}
            onChange={(address) => change({ address })}
          />
        </div>
      </StepSection>
    </StepSections>
  );
}
