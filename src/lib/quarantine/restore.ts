import { db } from "@/lib/db";
import { getValidAccessToken } from "@/lib/providers/token-manager";
import { withBackoff } from "@/lib/sync/backoff";
import { modifyLabels, untrashMessage } from "@/lib/providers/google/gmail-client";
import { moveStoredMessage } from "@/lib/providers/microsoft/stored-message";
import type { RestoreSnapshot } from "@/lib/quarantine/quarantine";

export class RestoreFailedError extends Error {}
/** The mailbox no longer holds the message anywhere, so retrying can't help. */
export class MessageGoneError extends RestoreFailedError {}

function isNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { status?: number }).status === 404;
}

/** Back to the inbox when the mail came from there or from spam; otherwise its previous labels. */
function labelsAfterRestore(labels: string[]): string[] {
  const kept = labels.filter((label) => label !== "SPAM" && label !== "TRASH");
  return labels.includes("SPAM") || kept.length === 0 ? [...new Set([...kept, "INBOX"])] : kept;
}

export async function restoreMessage(messageId: string): Promise<void> {
  const item = await db.quarantineItem.findUnique({
    where: { messageId },
    include: { message: { include: { account: true } } },
  });
  if (!item) throw new RestoreFailedError("Ce message n'est pas (ou plus) en quarantaine.");
  if (item.restoredAt) return; // already restored, no-op

  const { message } = item;
  const accessToken = await getValidAccessToken(message.accountId);
  const snapshot = JSON.parse(item.restoreSnapshot) as RestoreSnapshot;

  let gone = false;
  try {
    if (snapshot.provider === "GOOGLE") {
      // Both calls are retried with backoff (unlike a single atomic call) so a
      // transient failure right after untrash succeeds doesn't strand the
      // message out of Trash but still unlabeled. If it still fails after
      // retries, untrash is idempotent — the user can just retry restore.
      await withBackoff(() => untrashMessage(accessToken, message.providerMessageId));
      await withBackoff(() => modifyLabels(accessToken, message.providerMessageId, labelsAfterRestore(snapshot.labelsToRestore), ["SPAM"]));
    } else {
      // Mail the provider had filed as junk goes to the inbox, not back to junk: the user just said it isn't.
      const destination = message.providerSpamFlag ? "inbox" : snapshot.parentFolderId;
      gone = (await moveStoredMessage(accessToken, message, destination)) === "gone";
    }
  } catch (err) {
    gone = isNotFound(err);
    if (!gone) {
      throw new RestoreFailedError(
        `${snapshot.provider === "GOOGLE" ? "Gmail" : "Outlook"} n'a pas répondu correctement. Le mail est toujours en quarantaine, réessaie dans un instant.`,
        { cause: err },
      );
    }
  }

  if (gone) {
    // Nothing left to restore: close the item so it doesn't stay listed as recoverable.
    await db.$transaction([
      db.quarantineItem.update({ where: { messageId }, data: { purgedAt: new Date() } }),
      db.message.update({ where: { id: messageId }, data: { state: "TRASHED" } }),
    ]);
    throw new MessageGoneError("Ce mail n'existe plus dans ta boîte : il a été supprimé définitivement, il n'est plus récupérable.");
  }

  await db.$transaction([
    db.quarantineItem.update({ where: { messageId }, data: { restoredAt: new Date() } }),
    // providerSpamFlag: false too, not just state — reclassifyProviderFlaggedMessages
    // (run on every sync) re-scans every INBOX message with providerSpamFlag still
    // true and reclassifies it. Leaving the flag set meant a restored message got
    // re-scored with the strong "provider already flagged this as spam" signal
    // (weight 0.65) on the very next sync, reproduced the same SPAM/PHISHING
    // verdict, and classifyAndPersist silently re-quarantined it — undoing the
    // restore within minutes, with nothing in the UI explaining why the message
    // vanished again. A manual restore is the user overriding the provider's own
    // opinion on this specific message, so that signal must not still apply after.
    db.message.update({ where: { id: messageId }, data: { state: "INBOX", providerSpamFlag: false } }),
    db.auditLog.create({
      data: {
        actor: "USER",
        action: "restore",
        accountId: message.accountId,
        messageIds: JSON.stringify([messageId]),
      },
    }),
  ]);
}
