import type { SupportStatus } from '@urcst/shared';
import { Badge } from '../components/Badge';
import { t } from '../i18n';

/** A support message's status, as an icon and a word. */
export function SupportStatusBadge({ status }: { status: SupportStatus }) {
  if (status === 'NEW') {
    return (
      <Badge tone="new" icon="mail">
        {t('New')}
      </Badge>
    );
  }
  if (status === 'IN_PROGRESS') {
    return (
      <Badge tone="pending" icon="clock">
        {t('In progress')}
      </Badge>
    );
  }
  return (
    <Badge tone="available" icon="check">
      {t('Resolved')}
    </Badge>
  );
}
