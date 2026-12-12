import type { Availability, ListingDraft } from '@urcst/shared';
import { Field } from '../../components/Field';
import { Icon, type IconName } from '../../components/Icon';
import { PickGroup } from '../../components/PickGroup';
import { formatNumber } from '../../lib/format';
import { StepSection, StepSections } from './StepSection';
import type { StepProps } from './stepProps';
import { t, tNode } from '../../i18n';

const MAX_RENT_DIGITS = 8;

const AMOUNTS = [40_000, 60_000, 80_000, 100_000, 150_000].map((amount) => ({
  value: String(amount),
  label: formatNumber(amount),
}));

const AVAILABILITY: { value: Availability; label: string; icon: IconName }[] = [
  { value: 'AVAILABLE', label: 'Available', icon: 'check' },
  { value: 'OCCUPIED', label: 'Occupied', icon: 'door' },
];

const INCLUDED: { key: 'water' | 'electricity' | 'security'; icon: IconName; label: string }[] = [
  { key: 'water', icon: 'water', label: 'Water included' },
  { key: 'electricity', icon: 'bolt', label: 'Electricity included' },
  { key: 'security', icon: 'shield', label: 'Security guard / locked gate' },
];

const BATHROOM: { value: ListingDraft['bathroom']; label: string }[] = [
  { value: 'PRIVATE', label: 'Private' },
  { value: 'SHARED', label: 'Shared' },
];

const FACILITIES = [
  { value: 'self', label: 'Self-contained' },
  { value: 'shared', label: 'Shared' },
] as const;

export function RentStep({ values, errors, change }: StepProps) {
  const { rentRwf } = values;

  return (
    <StepSections>
      <StepSection
        icon="coins"
        title={t('Monthly rent')}
        intro={t('Whole Rwandan francs, per month.')}
      >
        <div className="form-grid">
          <Field
            id="wz-rent"
            label={t('Monthly rent (RWF)')}
            value={rentRwf ? formatNumber(rentRwf) : ''}
            placeholder="e.g. 80,000"
            inputMode="numeric"
            required
            error={errors.rentRwf}
            help={t('Type the amount, or tap a common amount.')}
            onChange={(text) => {
              const digits = text.replace(/\D/g, '').slice(0, MAX_RENT_DIGITS);
              change({ rentRwf: digits ? Number(digits) : null });
            }}
          />
          <PickGroup
            label={t('Common amounts')}
            value={String(rentRwf)}
            options={AMOUNTS}
            none={rentRwf ? 'Your own amount' : 'Nothing yet'}
            compact
            onChange={(amount) => change({ rentRwf: Number(amount) })}
          />
        </div>
        <PickGroup
          label={t('Current availability')}
          value={values.availability}
          options={AVAILABILITY}
          compact
          onChange={(availability) => change({ availability })}
        />
      </StepSection>
      <StepSection
        icon="check"
        title={t('What is included?')}
        intro={t('Tap each one that is included in the rent.')}
      >
        <fieldset className="m-0 border-0 p-0">
          <legend className="sr-only">{t('What is included?')}</legend>
          <div className="choice-grid">
            {INCLUDED.map(({ key, icon, label }) => (
              <button
                key={key}
                type="button"
                className="choice"
                aria-pressed={values[key]}
                onClick={() => change({ [key]: !values[key] })}
              >
                <Icon name={values[key] ? 'check' : icon} />
                <span>
                  <b>{tNode(label)}</b>
                  <span className="t-support choice-text">
                    {values[key] ? t('Yes, included') : t('Not included')}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      </StepSection>
      <StepSection icon="bath" title={t('Bathroom and kitchen')}>
        <div className="form-grid">
          <PickGroup
            label={t('Bathroom')}
            value={values.bathroom}
            options={BATHROOM}
            compact
            onChange={(bathroom) => change({ bathroom })}
          />
          <PickGroup
            label={t('Kitchen and facilities')}
            value={values.selfContained ? 'self' : 'shared'}
            options={[...FACILITIES]}
            compact
            onChange={(value) => change({ selfContained: value === 'self' })}
          />
          <PickGroup
            label={t('Furniture')}
            value={values.furnished === null ? 'unsaid' : values.furnished ? 'yes' : 'no'}
            options={[
              { value: 'yes', label: 'Furnished' },
              { value: 'no', label: 'Unfurnished' },
              { value: 'unsaid', label: 'Prefer not to say' },
            ]}
            compact
            onChange={(value) => change({ furnished: value === 'unsaid' ? null : value === 'yes' })}
          />
        </div>
      </StepSection>
    </StepSections>
  );
}
