import { db } from "@/lib/db";
import { getValidAccessToken } from "@/lib/providers/token-manager";
import { withBackoff } from "@/lib/sync/backoff";
import { modifyLabels } from "@/lib/providers/google/gmail-client";
import { getWellKnownFolderId } from "@/lib/providers/microsoft/graph-client";
import { moveStoredMessage } from "@/lib/providers/microsoft/stored-message";

/**
 * Moves a newsletter out of the visible Inbox (Gmail: drop the INBOX label,
 * still reachable under All Mail; Outlook: move to the native Archive folder)
 * without touching the message's local `state` — it must stay "INBOX" in the
 * DB so it keeps showing up in the web app's Newsletter tab for review,
 * unsubscribe, or bulk delete.
 */
export async function archiveNewsletterMessage(messageId: string): Promise<void> {
  const message = await db.message.findUniqueOrThrow({ where: { id: messageId }, include: { account: true } });
  const accessToken = await getValidAccessToken(message.accountId);

  if (message.account.provider === "GOOGLE") {
    await withBackoff(() => modifyLabels(accessToken, message.providerMessageId, [], ["INBOX"]));
  } else {
    const archiveId = await withBackoff(() => getWellKnownFolderId(accessToken, "archive"));
    await moveStoredMessage(accessToken, message, archiveId);
  }
}

/** Reverse of archiveNewsletterMessage, for a message the user says isn't a newsletter after all. */
export async function unarchiveMessage(messageId: string): Promise<void> {
  const message = await db.message.findUniqueOrThrow({ where: { id: messageId }, include: { account: true } });
  const accessToken = await getValidAccessToken(message.accountId);

  if (message.account.provider === "GOOGLE") {
    await withBackoff(() => modifyLabels(accessToken, message.providerMessageId, ["INBOX"], []));
  } else {
    const inboxId = await withBackoff(() => getWellKnownFolderId(accessToken, "inbox"));
    await moveStoredMessage(accessToken, message, inboxId);
  }
}
