import type { Prisma } from '@prisma/client';
import { propertyQuerySchema, searchFiltersSchema } from '@urcst/shared';
import { propertyWhere } from './propertyFilters';
import { notifyUsers } from './notify';

type Tx = Prisma.TransactionClient;

/**
 * Tells students whose search alerts match a newly approved listing. Each student hears about a
 * listing once, however many of their alerts match it or however often it is approved again.
 */
export async function notifyMatchingAlerts(
  tx: Tx,
  listing: { id: string; title: string; landlordId: string },
) {
  const alerts = await tx.searchHistory.findMany({
    where: { alert: true, user: { status: 'ACTIVE', role: 'STUDENT' } },
    select: { userId: true, filters: true, label: true },
  });
  const matched = new Map<string, string>();
  for (const alert of alerts) {
    if (matched.has(alert.userId)) continue;
    const filters = searchFiltersSchema.safeParse(alert.filters);
    if (!filters.success) continue;
    const query = propertyQuerySchema.parse({ ...filters.data, ids: [listing.id] });
    const count = await tx.property.count({ where: propertyWhere(query) });
    if (count > 0) matched.set(alert.userId, alert.label);
  }
  for (const [userId, label] of matched) {
    await notifyUsers(tx, [userId], {
      type: 'MATCHING_LISTING',
      text: `New listing that matches your alert "${label}": ${listing.title}.`,
      link: `/properties/${listing.id}`,
      dedupeKey: `match:${listing.id}`,
    });
  }
  return matched.size;
}
