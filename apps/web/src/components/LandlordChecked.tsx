import { LANDLORD_CHECKED_LABEL, LANDLORD_CHECKED_NOTE } from '@urcst/shared';
import { tNode } from '../i18n';
import { Badge } from './Badge';

/**
 * Shown when an administrator checked the landlord's identity. It never says "verified" and
 * makes clear it does not vouch for the room.
 */
export function LandlordCheckedBadge() {
  return (
    <span title={tNode(LANDLORD_CHECKED_NOTE)}>
      <Badge tone="approved" icon="shieldcheck">
        {tNode(LANDLORD_CHECKED_LABEL)}
      </Badge>
    </span>
  );
}

export function LandlordCheckedNote() {
  return (
    <div className="mt-2 flex flex-col gap-1">
      <LandlordCheckedBadge />
      <p className="t-support m-0">{tNode(LANDLORD_CHECKED_NOTE)}</p>
    </div>
  );
}
