import { db } from "@/lib/db";
import type { NormalizedMessage } from "@/lib/mail/types";
import { messageExists } from "@/lib/providers/microsoft/graph-client";
import { withBackoff } from "@/lib/sync/backoff";

/**
 * Outlook gives a mail a new id each time it changes folder. A mail listed
 * under an id MailGuard doesn't know may be a mail it already stores, brought
 * back to the inbox by the user in Outlook. Stored as new, it would be
 * classified from scratch, and a mail the user had just rescued could be
 * quarantined again. Such a row is re-attached to its new id, and its
 * quarantine (if any) is closed.
 *
 * The mirror case must not be confused with it: a mail quarantined from the app
 * while the sync was listing is listed under its *old* id. Reopening its row
 * would drop its quarantine protection, so the listed id is checked first.
 * Returns the messages the sync should store, without those outdated entries.
 */
export async function reattachMovedMessages(
  accountId: string,
  accessToken: string,
  listed: NormalizedMessage[],
): Promise<NormalizedMessage[]> {
  const internetIds = listed.map((m) => m.internetMessageId).filter((id): id is string => id !== null);
  if (internetIds.length === 0) return listed;

  const rows = await db.message.findMany({
    where: { accountId, internetMessageId: { in: internetIds } },
    select: { id: true, providerMessageId: true, internetMessageId: true },
  });
  const listedIds = new Set(listed.map((m) => m.providerMessageId));
  // A row whose own id is still listed is the same copy, not a moved one: only the others can be stale.
  const staleRowByInternetId = new Map<string, string>();
  for (const row of rows) {
    if (row.internetMessageId !== null && !listedIds.has(row.providerMessageId)) {
      staleRowByInternetId.set(row.internetMessageId, row.id);
    }
  }

  const outdated = new Set<string>();
  for (const message of listed) {
    const internetId = message.internetMessageId;
    if (internetId === null || rows.some((r) => r.providerMessageId === message.providerMessageId)) continue;
    const rowId = staleRowByInternetId.get(internetId);
    if (rowId === undefined) continue;
    if (!(await withBackoff(() => messageExists(accessToken, message.providerMessageId)))) {
      outdated.add(message.providerMessageId);
      continue;
    }
    staleRowByInternetId.delete(internetId);
    await attachToRow(rowId, message);
  }
  return listed.filter((message) => !outdated.has(message.providerMessageId));
}

async function attachToRow(rowId: string, message: NormalizedMessage): Promise<void> {
  await db.$transaction([
    db.message.update({
      where: { id: rowId },
      data: { providerMessageId: message.providerMessageId, state: "INBOX", providerSpamFlag: message.providerSpamFlag },
    }),
    db.quarantineItem.updateMany({
      where: { messageId: rowId, restoredAt: null, purgedAt: null },
      data: { restoredAt: new Date() },
    }),
  ]);
}
