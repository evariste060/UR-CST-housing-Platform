import type { AnnouncementTone } from '@urcst/shared';
import { useState } from 'react';
import { usePublicSettings } from '../lib/settings';
import { Icon } from './Icon';
import { t, tNode } from '../i18n';

const DISMISSED_KEY = 'urcst.announcement.dismissed';

/** The announcement itself. The Settings page uses it as a preview. */
export function AnnouncementNotice({
  text,
  tone,
  onClose,
}: {
  text: string;
  tone: AnnouncementTone;
  onClose?: () => void;
}) {
  const warning = tone === 'WARNING';
  return (
    <div className={`notice m-0! items-center! ${warning ? 'warn' : ''}`}>
      <Icon name={warning ? 'alert' : 'info'} />
      <span className="flex-1">
        <b>{warning ? t('Important:') : t('Announcement:')}</b> {tNode(text)}
      </span>
      {onClose && (
        <button
          type="button"
          className="grid size-11 flex-none cursor-pointer place-items-center rounded-md border-0 bg-transparent text-ink hover:bg-black/5"
          aria-label={t('Hide this announcement')}
          onClick={onClose}
        >
          <Icon name="x" />
        </button>
      )}
    </div>
  );
}

/**
 * The site announcement an administrator turned on. Shown at the top of every page until the
 * reader hides it. A new announcement shows again.
 */
export function AnnouncementBanner() {
  const { data } = usePublicSettings();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY));
  const announcement = data?.announcement;
  if (!announcement || dismissed === announcement.text) return null;

  return (
    <div className="px-4 py-2" role="region" aria-label={t('Site announcement')}>
      <AnnouncementNotice
        text={announcement.text}
        tone={announcement.tone}
        onClose={() => {
          localStorage.setItem(DISMISSED_KEY, announcement.text);
          setDismissed(announcement.text);
        }}
      />
    </div>
  );
}
