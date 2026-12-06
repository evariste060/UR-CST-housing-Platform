import {
  platformSettingsSchema,
  type AdminSettings,
  type AnnouncementTone,
  type PlatformSettingsInput,
} from '@urcst/shared';
import { useState, type FormEvent } from 'react';
import { useAdminAction, useAdminSettings } from '../../admin/queries';
import { AnnouncementNotice } from '../../components/AnnouncementBanner';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { PickGroup } from '../../components/PickGroup';
import { ErrorState, Skeleton } from '../../components/StateBlocks';
import { api } from '../../lib/api';
import { formatDay, formatTime } from '../../lib/format';
import { t } from '../../i18n';

type Errors = Partial<Record<keyof PlatformSettingsInput, string>>;
type OnOff = 'ON' | 'OFF';

const SHOW: { value: OnOff; label: string; icon: 'eye' | 'eyeoff' }[] = [
  { value: 'ON', label: 'Show the banner', icon: 'eye' },
  { value: 'OFF', label: 'Hide the banner', icon: 'eyeoff' },
];

const TONES: { value: AnnouncementTone; label: string; icon: 'info' | 'alert' }[] = [
  { value: 'INFO', label: 'Information (blue)', icon: 'info' },
  { value: 'WARNING', label: 'Warning (amber)', icon: 'alert' },
];

const SECTION = 'rounded-lg border border-line bg-card';
const SECTION_HEAD = 'flex items-start gap-3 border-b border-line px-5 py-4';
const SECTION_ICON = 'grid size-9 flex-none place-items-center rounded-md bg-blue-50 text-blue-700';

function toForm(settings: AdminSettings): PlatformSettingsInput {
  const { supportEmail, supportPhone, announcementOn, announcementText, announcementTone } =
    settings;
  return { supportEmail, supportPhone, announcementOn, announcementText, announcementTone };
}

function SettingsForm({ saved }: { saved: AdminSettings }) {
  const [form, setForm] = useState<PlatformSettingsInput>(() => toForm(saved));
  const [errors, setErrors] = useState<Errors>({});
  const [confirming, setConfirming] = useState(false);
  const save = useAdminAction((input: PlatformSettingsInput) => api.saveSettings(input));

  const original = toForm(saved);
  const changed = JSON.stringify(form) !== JSON.stringify(original);

  function set<K extends keyof PlatformSettingsInput>(key: K, value: PlatformSettingsInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function check(event: FormEvent) {
    event.preventDefault();
    const result = platformSettingsSchema.safeParse(form);
    if (!result.success) {
      const found: Errors = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof PlatformSettingsInput;
        found[key] ??= issue.message;
      }
      setErrors(found);
      const first = Object.keys(found)[0];
      document.getElementById(`st-${first}`)?.focus();
      return;
    }
    setConfirming(true);
  }

  function confirm() {
    setConfirming(false);
    save(form, t('Settings saved. Everyone sees the changes now.'), undefined, () =>
      save(original, t('The earlier settings are back.')),
    );
  }

  return (
    <form className="flex flex-col gap-6" noValidate onSubmit={check}>
      <section className={SECTION} aria-labelledby="st-ann-h">
        <div className={SECTION_HEAD}>
          <span className={SECTION_ICON}>
            <Icon name="bell" />
          </span>
          <div>
            <h2 className="m-0 text-[1.125rem] font-semibold" id="st-ann-h">
              {t('Site announcement')}
            </h2>
            <p className="t-support mt-1 mb-0">
              {t(
                'A message at the top of every page, for everyone. Use it for planned maintenance or important news.',
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-5 p-5">
          <PickGroup
            label={t('Banner')}
            value={form.announcementOn ? 'ON' : 'OFF'}
            options={SHOW}
            onChange={(value) => set('announcementOn', value === 'ON')}
          />
          <Field
            id="st-announcementText"
            label={t('Announcement text')}
            value={form.announcementText}
            onChange={(value) => set('announcementText', value)}
            rows={3}
            maxLength={300}
            required={form.announcementOn}
            error={errors.announcementText}
            help={t('Up to 300 characters. Write it in plain words, from the reader’s side.')}
          />
          <PickGroup
            label={t('Banner style')}
            value={form.announcementTone}
            options={TONES}
            onChange={(value) => set('announcementTone', value)}
          />
          <div>
            <p className="t-label mt-0 mb-2">{t('Preview')}</p>
            {form.announcementText.trim() ? (
              <AnnouncementNotice
                text={form.announcementText.trim()}
                tone={form.announcementTone ?? 'INFO'}
              />
            ) : (
              <p className="muted m-0">{t('Write the announcement to see a preview.')}</p>
            )}
            {!form.announcementOn && form.announcementText.trim() && (
              <p className="t-support mt-2 mb-0">
                {t('The banner is hidden, so nobody sees this yet.')}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className={SECTION} aria-labelledby="st-sup-h">
        <div className={SECTION_HEAD}>
          <span className={SECTION_ICON}>
            <Icon name="mail" />
          </span>
          <div>
            <h2 className="m-0 text-[1.125rem] font-semibold" id="st-sup-h">
              {t('Support contact')}
            </h2>
            <p className="t-support mt-1 mb-0">
              {t('Shown on the Help & support page, next to the Contact support form.')}
            </p>
          </div>
        </div>
        <div className="form-grid p-5">
          <Field
            id="st-supportEmail"
            label={t('Support email')}
            type="email"
            value={form.supportEmail}
            onChange={(value) => set('supportEmail', value)}
            autoComplete="off"
            required
            error={errors.supportEmail}
          />
          <Field
            id="st-supportPhone"
            label={t('Support phone (optional)')}
            type="tel"
            value={form.supportPhone ?? ''}
            onChange={(value) => set('supportPhone', value)}
            placeholder="e.g. 0788 000 000"
            inputMode="tel"
            error={errors.supportPhone}
            help={t('Leave it empty to show only the email.')}
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" icon="check" disabled={!changed}>
          {t('Save settings')}
        </Button>
        <Button
          variant="secondary"
          icon="undo"
          disabled={!changed}
          onClick={() => {
            setForm(original);
            setErrors({});
          }}
        >
          {t('Discard changes')}
        </Button>
        <span className="t-support" aria-live="polite">
          {changed ? t('You have unsaved changes.') : t('No unsaved changes.')}
        </span>
      </div>

      {confirming && (
        <ConfirmDialog
          title={t('Save these settings?')}
          body={
            form.announcementOn
              ? t('Everyone sees the new banner and support contact straight away.')
              : t('The support contact changes for everyone straight away. No banner is shown.')
          }
          confirm={t('Save settings')}
          icon="check"
          onConfirm={confirm}
          onCancel={() => setConfirming(false)}
        />
      )}
    </form>
  );
}

export function AdminSettingsPage() {
  const { data, isError, refetch } = useAdminSettings();

  return (
    <main className="page" id="main">
      <div className="page-head">
        <div>
          <h1 className="t-page">{t('Platform settings')}</h1>
          <p className="muted m-0">
            {t('Change what everyone sees across the platform. Each change is recorded.')}
          </p>
        </div>
      </div>
      {data && (
        <p className="t-support mt-0 mb-4">
          {data.updatedBy
            ? t('Last changed by {name} on {date}.', {
                name: data.updatedBy,
                date: `${formatDay(data.updatedAt)}, ${formatTime(data.updatedAt)}`,
              })
            : t('Not changed yet. These are the starting settings.')}
        </p>
      )}
      {isError ? (
        <ErrorState
          icon="wifi"
          title={t('Unable to load the settings.')}
          text={t('Check your internet connection, then try again.')}
          actions={
            <Button icon="refresh" onClick={() => void refetch()}>
              {t('Try again')}
            </Button>
          }
        />
      ) : data ? (
        // A new key starts the form again from what was saved.
        <SettingsForm key={data.updatedAt} saved={data} />
      ) : (
        <div role="status" aria-busy="true" aria-label={t('Loading the settings')}>
          <Skeleton height={320} />
        </div>
      )}
    </main>
  );
}
