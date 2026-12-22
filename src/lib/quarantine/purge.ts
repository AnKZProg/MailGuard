import { db } from "@/lib/db";
import type { AuditActor, Prisma } from "@prisma/client";

export type PurgeSummary = { purged: number; failed: number };

/**
 * Takes items off the quarantine list. The mail itself went to the provider's
 * trash when it was quarantined, so nothing is asked of the provider here: moving
 * it "again" is how a mail the user had meanwhile rescued from Gmail's or
 * Outlook's own trash used to be thrown away a second time.
 */
async function closeItems(where: Prisma.QuarantineItemWhereInput, actor: AuditActor): Promise<PurgeSummary> {
  const items = await db.quarantineItem.findMany({
    where: { purgedAt: null, restoredAt: null, ...where },
    select: { id: true, messageId: true, accountId: true },
  });

  let purged = 0;
  let failed = 0;
  for (const item of items) {
    try {
      await db.$transaction([
        db.quarantineItem.update({ where: { id: item.id }, data: { purgedAt: new Date() } }),
        db.message.update({ where: { id: item.messageId }, data: { state: "TRASHED" } }),
        db.auditLog.create({
          data: { actor, action: "purge", accountId: item.accountId, messageIds: JSON.stringify([item.messageId]) },
        }),
      ]);
      purged++;
    } catch (err) {
      console.error(`[purge] échec pour l'item ${item.id}`, err);
      failed++;
    }
  }
  return { purged, failed };
}

/** Closes every quarantine item past its retention date. */
export function purgeDueItems(): Promise<PurgeSummary> {
  return closeItems({ purgeAfter: { lte: new Date() } }, "ENGINE");
}

/** User-triggered "Vider la quarantaine": closes every item now, ignoring the countdown. */
export function purgeAllActiveItems(): Promise<PurgeSummary> {
  return closeItems({}, "USER");
}
