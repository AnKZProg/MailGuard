import { db } from "@/lib/db";
import { getValidAccessToken } from "@/lib/providers/token-manager";
import { isAutoEmptyTrashEnabled } from "@/lib/settings/app-settings";
import { listDeletedItems, permanentlyDeleteMessage, type DeletedItem } from "@/lib/providers/microsoft/graph-client";

export type EmptyTrashSummary = { deleted: number; failed: number; kept: number };

const NOTHING_DONE: EmptyTrashSummary = { deleted: 0, failed: 0, kept: 0 };

/**
 * Quarantined mail lives in the same Deleted Items folder as everything else
 * the user threw away, so it has to be recognised and left alone. Matched on
 * the Message-ID as well as the Outlook id: rows written before ids were
 * tracked across moves still hold the old one.
 */
export function deletableItems(items: DeletedItem[], quarantined: { providerMessageId: string; internetMessageId: string | null }[]): DeletedItem[] {
  const ids = new Set(quarantined.map((m) => m.providerMessageId));
  const internetIds = new Set(quarantined.map((m) => m.internetMessageId).filter((id) => id !== null));
  return items.filter((item) => !ids.has(item.id) && !(item.internetMessageId && internetIds.has(item.internetMessageId)));
}

/**
 * What each account's trash held on the previous run. A mail is only deleted
 * once it has been there for a full sync interval: quarantining moves the mail
 * first and records it just after, so a mail that has only just appeared may be
 * a quarantine that isn't in the database yet.
 */
const seenOnPreviousRun = new Map<string, Set<string>>();

/**
 * Permanently empties an Outlook account's Deleted Items — irreversible, so it
 * only runs when the user turned it on (page Comptes), never in observation
 * mode, and never touches a mail still in MailGuard's quarantine.
 *
 * Outlook only: Gmail needs the full `mail.google.com` scope for a hard delete,
 * which MailGuard doesn't request, and empties its own trash after 30 days.
 */
export async function emptyTrash(accountId: string, provider: "GOOGLE" | "MICROSOFT"): Promise<EmptyTrashSummary> {
  if (provider !== "MICROSOFT" || !(await isAutoEmptyTrashEnabled())) return NOTHING_DONE;

  const accessToken = await getValidAccessToken(accountId);
  const items = await listDeletedItems(accessToken);
  const previous = seenOnPreviousRun.get(accountId);
  seenOnPreviousRun.set(accountId, new Set(items.map((item) => item.id)));
  const settled = items.filter((item) => previous?.has(item.id));
  if (settled.length === 0) return NOTHING_DONE;

  const quarantined = await db.message.findMany({
    where: { accountId, quarantineItem: { is: { restoredAt: null, purgedAt: null } } },
    select: { providerMessageId: true, internetMessageId: true },
  });
  const deletable = deletableItems(settled, quarantined);

  let deleted = 0;
  let failed = 0;
  for (const { id } of deletable) {
    try {
      await permanentlyDeleteMessage(accessToken, id);
      deleted++;
    } catch (err) {
      console.error(`[empty-trash] échec pour ${id}`, err);
      failed++;
    }
  }

  const summary = { deleted, failed, kept: settled.length - deletable.length };
  if (deleted > 0 || failed > 0) {
    await db.auditLog.create({
      data: { actor: "ENGINE", action: "empty_trash", accountId, messageIds: JSON.stringify([]), after: JSON.stringify(summary) },
    });
  }
  return summary;
}
