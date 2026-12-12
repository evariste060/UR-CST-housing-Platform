import type { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/**
 * Writes one row of the audit log (ActivityLog). Every moderation, verification and report
 * action calls this inside the same transaction as the change, so the log cannot miss one.
 */
export function logAction(
  tx: Tx,
  actor: { id: string; fullName: string } | null,
  action: string,
  targetType: string,
  targetId: string,
  text: string,
) {
  return tx.activityLog.create({
    data: {
      actorId: actor?.id,
      action,
      targetType,
      targetId,
      text: actor ? `${actor.fullName} ${text}` : text,
    },
  });
}

/** Who did something, as the history lists show it. */
export function partyOf(
  actor: { role: string } | null | undefined,
): 'STUDENT' | 'LANDLORD' | 'ADMIN' | 'SYSTEM' {
  if (!actor) return 'SYSTEM';
  return actor.role as 'STUDENT' | 'LANDLORD' | 'ADMIN';
}
