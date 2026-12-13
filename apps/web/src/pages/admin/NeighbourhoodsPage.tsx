import type { AdminNeighbourhood } from '@urcst/shared';
import { useState } from 'react';
import { useAdminAction, useAdminNeighbourhoods } from '../../admin/queries';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Skeleton } from '../../components/StateBlocks';
import { PageHeader } from '../../components/Workflow';
import { api } from '../../lib/api';
import { t } from '../../i18n';

const SECTION = 'rounded-lg border border-line bg-card';
const SECTION_HEAD = 'flex items-start gap-3 border-b border-line px-5 py-4';
const SECTION_ICON = 'grid size-9 flex-none place-items-center rounded-md bg-blue-50 text-blue-700';

const where = (item: AdminNeighbourhood) =>
  t('{district} district · {km} km from campus', {
    district: item.districtName,
    km: item.distanceKm.toFixed(1),
  });

function listings(count: number) {
  if (count === 0) return t('No listings');
  return count === 1 ? t('1 listing') : t('{count} listings', { count });
}

function CurrentList({ items }: { items: AdminNeighbourhood[] }) {
  const [removing, setRemoving] = useState<AdminNeighbourhood | null>(null);
  const remove = useAdminAction((code: string) => api.removeNeighbourhood(code));
  const add = useAdminAction((code: string) => api.addNeighbourhood(code));

  return (
    <section className={SECTION} aria-labelledby="nb-current">
      <div className={SECTION_HEAD}>
        <span className={SECTION_ICON}>
          <Icon name="pin" />
        </span>
        <div>
          <h2 id="nb-current" className="m-0 text-[1.125rem] font-semibold">
            {t('Current neighbourhoods')} ({items.length})
          </h2>
          <p className="m-0 mt-1 text-muted">
            {t('Landlords can only list houses in these sectors. Nearest to campus first.')}
          </p>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon="pin"
            title={t('No neighbourhoods yet')}
            text={t('Add at least one sector below, so landlords can list houses.')}
          />
        </div>
      ) : (
        <ul className="m-0 list-none p-0">
          {items.map((item) => (
            <li
              key={item.code}
              className="list-item flex-wrap justify-between gap-3 px-5 py-4 last:border-b-0"
            >
              <div className="min-w-0">
                <p className="m-0 font-semibold">{item.name}</p>
                <p className="m-0 text-muted">
                  {where(item)} · {listings(item.listingCount)}
                </p>
              </div>
              {item.listingCount > 0 ? (
                <p className="m-0 flex items-center gap-2 text-muted">
                  <Icon name="info" />
                  {t('In use: remove or move its listings before removing it.')}
                </p>
              ) : (
                <Button
                  variant="danger-outline"
                  size="sm"
                  icon="trash"
                  aria-label={t('Remove {name}', { name: item.name })}
                  onClick={() => setRemoving(item)}
                >
                  {t('Remove')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {removing && (
        <ConfirmDialog
          title={t('Remove {name}?', { name: removing.name })}
          body={t(
            'Landlords will no longer be able to choose {name} for a listing. You can add it again at any time.',
            { name: removing.name },
          )}
          confirm={t('Remove neighbourhood')}
          tone="danger"
          icon="trash"
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const { code, name } = removing;
            setRemoving(null);
            remove(
              code,
              t('{name} was removed from the neighbourhoods.', { name }),
              undefined,
              () => add(code, t('{name} is a neighbourhood again.', { name })),
            );
          }}
        />
      )}
    </section>
  );
}

function AddForm({ items }: { items: AdminNeighbourhood[] }) {
  const [district, setDistrict] = useState('');
  const [choice, setChoice] = useState('');
  const [error, setError] = useState('');
  const add = useAdminAction((code: string) => api.addNeighbourhood(code));
  const remove = useAdminAction((code: string) => api.removeNeighbourhood(code));

  const districts = [...new Set(items.map(({ districtName }) => districtName))].sort((a, b) =>
    a.localeCompare(b),
  );
  const sectors = items.filter(({ districtName }) => districtName === district);

  function submit() {
    const item = items.find(({ code }) => code === choice);
    if (!item) {
      setError(t('Choose a sector to add.'));
      return;
    }
    const { code, name } = item;
    add(
      code,
      t('{name} was added. Landlords can now list houses there.', { name }),
      () => setChoice(''),
      () => remove(code, t('{name} was removed from the neighbourhoods.', { name })),
    );
  }

  return (
    <section className={SECTION} aria-labelledby="nb-add">
      <div className={SECTION_HEAD}>
        <span className={SECTION_ICON}>
          <Icon name="plus" />
        </span>
        <div>
          <h2 id="nb-add" className="m-0 text-[1.125rem] font-semibold">
            {t('Add a neighbourhood')}
          </h2>
          <p className="m-0 mt-1 text-muted">
            {t(
              'Pick an official sector of the City of Kigali. Names come from the official list and cannot be changed.',
            )}
          </p>
        </div>
      </div>
      <div className="grid gap-4 p-5">
        {items.length === 0 ? (
          <p className="m-0 text-muted">
            {t('Every sector in the City of Kigali is already added.')}
          </p>
        ) : (
          <>
            <div className="grid gap-4 phone:grid-cols-2">
              <div className="field">
                <label htmlFor="nb-district">{t('District')}</label>
                <select
                  id="nb-district"
                  className="select"
                  value={district}
                  onChange={(event) => {
                    setDistrict(event.target.value);
                    setChoice('');
                    setError('');
                  }}
                >
                  <option value="" disabled>
                    {t('Choose…')}
                  </option>
                  {districts.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div className={error ? 'field has-error' : 'field'}>
                <label htmlFor="nb-sector">{t('Sector')}</label>
                <select
                  id="nb-sector"
                  className="select"
                  value={choice}
                  disabled={!district}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'nb-sector-err' : undefined}
                  onChange={(event) => {
                    setChoice(event.target.value);
                    setError('');
                  }}
                >
                  <option value="" disabled>
                    {district ? t('Choose…') : t('Choose the place above first')}
                  </option>
                  {sectors.map((item) => (
                    <option key={item.code} value={item.code}>
                      {t('{name} ({km} km)', { name: item.name, km: item.distanceKm.toFixed(1) })}
                    </option>
                  ))}
                </select>
                {error && (
                  <p className="err-msg" id="nb-sector-err">
                    <Icon name="alert" />
                    {error}
                  </p>
                )}
              </div>
            </div>
            <div>
              <Button icon="plus" onClick={submit}>
                {t('Add neighbourhood')}
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export function NeighbourhoodsPage() {
  const { data, isError, refetch } = useAdminNeighbourhoods();
  const items = data?.items;

  return (
    <>
      <PageHeader
        title={t('Neighbourhoods')}
        intro={t(
          'Choose which official sectors are UR-CST neighbourhoods. Landlords can only list houses in these, and the list changes straight away.',
        )}
      />
      {isError ? (
        <ErrorState
          icon="wifi"
          title={t('The neighbourhoods could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={
            <Button icon="refresh" onClick={() => void refetch()}>
              {t('Try again')}
            </Button>
          }
        />
      ) : items ? (
        <div className="grid gap-5">
          <CurrentList items={items.filter(({ added }) => added)} />
          <AddForm items={items.filter(({ added }) => !added)} />
        </div>
      ) : (
        <div role="status" aria-busy="true" aria-label={t('Loading the neighbourhoods')}>
          <Skeleton height={320} />
        </div>
      )}
    </>
  );
}
