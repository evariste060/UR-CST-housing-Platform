import { areaCodePath } from '@urcst/shared';
import { useAreaChildren } from '../lib/areas';
import { Button } from './Button';
import { PickGroup } from './PickGroup';
import { t } from '../i18n';

const LEVELS = [
  { label: 'District', none: 'Not chosen yet' },
  { label: 'Sector', none: 'Not chosen yet' },
  { label: 'Cell', none: 'Not chosen yet' },
  { label: 'Village', none: 'Not chosen yet' },
] as const;

/**
 * Choose an official place in the City of Kigali one level at a time with chips: district, then
 * sector, cell and village. `value` is the code of the smallest place chosen.
 */
export function PlaceChips({
  value,
  onChange,
  villageOptional = false,
  clearLabel,
  error,
}: {
  value: string | null;
  onChange: (code: string | null) => void;
  /** Says the village can be left out. */
  villageOptional?: boolean;
  /** Shows a button that clears the choice, with this text. */
  clearLabel?: string;
  error?: string;
}) {
  const provinces = useAreaChildren(undefined, 'all');
  const province = provinces.data?.[0]?.code ?? null;
  const path = value ? areaCodePath(value) : province ? [province] : [];
  const lists = [
    useAreaChildren(path[0] ?? null, 'all'),
    useAreaChildren(path[1] ?? null, 'all'),
    useAreaChildren(path[2] ?? null, 'all'),
    useAreaChildren(path[3] ?? null, 'all'),
  ];
  const failed = provinces.isError || lists.some(({ isError }) => isError);

  return (
    <div className="flex flex-col gap-4">
      {LEVELS.map((level, index) => {
        const parent = path[index];
        if (!parent) return null;
        const list = lists[index]!;
        if (list.isPending) {
          return (
            <p key={level.label} className="t-support m-0" role="status">
              {t('Loading…')}
            </p>
          );
        }
        const label =
          index === 3 && villageOptional ? t('Village (if you know it)') : t(level.label);
        return (
          <PickGroup
            key={level.label}
            compact
            label={label}
            value={path[index + 1]}
            none={t(level.none)}
            options={(list.data ?? []).map(({ code, name }) => ({ value: code, label: name }))}
            onChange={onChange}
            error={index === Math.min(path.length - 1, 3) ? error : undefined}
          />
        );
      })}
      {failed && (
        <p className="notice err m-0" role="alert">
          {t('The list of places could not be loaded. Check your connection and try again.')}
        </p>
      )}
      {clearLabel && value && (
        <div>
          <Button size="sm" variant="secondary" icon="x" onClick={() => onChange(null)}>
            {clearLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
