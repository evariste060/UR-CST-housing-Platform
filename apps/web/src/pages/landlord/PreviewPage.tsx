import {
  CAMPUS,
  distanceKm,
  type AreaDto,
  type ListingForm,
  type PropertyDetail,
} from '@urcst/shared';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { buttonClass } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { PropertyBody } from '../../components/PropertyBody';
import { EmptyState } from '../../components/StateBlocks';
import { useListing } from '../../landlord/queries';
import { SubmitButton } from '../../landlord/SubmitButton';
import { useAreaPath } from '../../lib/areas';
import { t, tNode } from '../../i18n';

/** What the preview banner says, by the listing's real status. */
const PREVIEW_NOTE: Partial<Record<ListingForm['reviewStatus'], string>> = {
  APPROVED:
    'This is how students see your listing. Changes you have not published are shown here too.',
  PENDING: 'An administrator is checking this listing. Students will see it once it is approved.',
  CHANGES_REQUESTED: 'Students cannot see this listing until the requested changes are approved.',
  REJECTED: 'Students cannot see this listing.',
  REMOVED: 'Students cannot see this listing.',
};

/** The saved answers, shaped like the listing students would see. */
function toPreview(form: ListingForm, path: AreaDto[], landlord: string): PropertyDetail {
  const { values, photos, coverId } = form;
  const name = (level: AreaDto['level']) => path.find((area) => area.level === level)?.name ?? '-';
  // Until the pin is placed, the preview shows the middle of the chosen place.
  const coords = values.coords ?? path.at(-1)?.centre ?? CAMPUS;

  return {
    id: form.id,
    title: values.title || 'Untitled listing',
    type: values.type ?? 'SINGLE',
    rooms: values.rooms,
    area: name('SECTOR'),
    landmark: values.landmark || '-',
    distanceKm: distanceKm(coords),
    rentRwf: values.rentRwf ?? 0,
    water: values.water,
    electricity: values.electricity,
    bathroom: values.bathroom,
    security: values.security,
    selfContained: values.selfContained,
    furnished: values.furnished,
    availability: values.availability,
    // Shown on the live listing once an administrator has checked the landlord.
    landlordChecked: false,
    coverUrl: photos.find(({ id }) => id === coverId)?.url ?? null,
    photoUrls: [...photos]
      .sort((a, b) => Number(b.id === coverId) - Number(a.id === coverId))
      .map(({ url }) => url),
    description: values.description || 'No description yet.',
    address: values.address || null,
    // A preview is never the live listing, so its student buttons stay off.
    reviewStatus: 'DRAFT',
    place: {
      village: name('VILLAGE'),
      cell: name('CELL'),
      sector: name('SECTOR'),
      district: name('DISTRICT'),
    },
    coords,
    photos,
    landlord: { name: landlord, phone: null, whatsapp: null, inApp: false },
  };
}

export function PreviewPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const { data: form, isPending } = useListing(id);
  const { data: path = [] } = useAreaPath(form?.values.areaCode ?? null);

  if (!form) {
    return (
      <main className="page" id="main">
        <h1 className="sr-only">{t('Preview')}</h1>
        {!isPending && (
          <EmptyState
            icon="eye"
            title={t('Nothing to preview')}
            text={t('Start adding a property first.')}
            actions={
              <Link className={buttonClass()} to="/landlord/properties/new">
                {t('Add accommodation')}
              </Link>
            }
          />
        )}
      </main>
    );
  }

  return (
    <main className="page" id="main">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-border bg-amber-50 px-5 py-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 flex-none place-items-center rounded-full bg-card text-amber-text">
            <Icon name="eye" />
          </span>
          <p className="m-0">
            <b className="block">{t('Preview mode')}</b>
            <span className="text-sm">
              {tNode(
                PREVIEW_NOTE[form.reviewStatus] ??
                  'This is how students will see your listing. It is not visible to students yet.',
              )}
            </span>
          </p>
        </div>
      </div>
      <PropertyBody
        property={toPreview(form, path, user?.fullName ?? '')}
        badgeStatus={form.reviewStatus}
        actions={
          <>
            <Link
              className={buttonClass({ variant: 'secondary' })}
              to={`/landlord/properties/${id}/edit?step=5`}
            >
              <Icon name="edit" />
              {t('Return to editing')}
            </Link>
            <SubmitButton
              id={id}
              values={form.values}
              photoCount={form.photos.length}
              label={
                form.reviewStatus === 'APPROVED' ? t('Publish changes') : t('Submit for review')
              }
              published={form.reviewStatus === 'APPROVED'}
            />
          </>
        }
      />
    </main>
  );
}
