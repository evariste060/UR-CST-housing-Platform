import { KIGALI_TIME_ZONE } from '@urcst/shared';

const FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: KIGALI_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "Mon 14 Dec, 09:30", in Kigali time, for notification text. */
export function formatKigali(moment: Date): string {
  const parts = Object.fromEntries(
    FORMAT.formatToParts(moment).map(({ type, value }) => [type, value]),
  );
  return `${parts.weekday} ${parts.day} ${parts.month}, ${parts.hour}:${parts.minute}`;
}
