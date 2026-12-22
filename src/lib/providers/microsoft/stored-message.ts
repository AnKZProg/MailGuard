import { db } from "@/lib/db";
import { withBackoff } from "@/lib/sync/backoff";
import { findMessageIdByInternetId, getMessageBody, GraphApiError, moveMessage } from "@/lib/providers/microsoft/graph-client";

/** The columns needed to locate a stored Outlook message in the real mailbox. */
export type StoredGraphMessage = {
  id: string;
  accountId: string;
  providerMessageId: string;
  internetMessageId: string | null;
};

/**
 * Points the local row at the message's current Outlook id. A sync running
 * between the move and this write may already have stored the same mail as a
 * new row under that id: that copy is dropped, since the original row carries
 * the user's verdict and the quarantine record.
 */
async function saveProviderMessageId(message: StoredGraphMessage, providerMessageId: string): Promise<void> {
  if (providerMessageId === message.providerMessageId) return;
  await db.$transaction([
    db.message.deleteMany({ where: { accountId: message.accountId, providerMessageId, id: { not: message.id } } }),
    db.message.update({ where: { id: message.id }, data: { providerMessageId } }),
  ]);
}

async function findCurrentId(accessToken: string, message: StoredGraphMessage): Promise<string | null> {
  const { internetMessageId } = message;
  if (!internetMessageId) return null;
  const currentId = await withBackoff(() => findMessageIdByInternetId(accessToken, internetMessageId));
  return currentId === message.providerMessageId ? null : currentId;
}

/**
 * Moves a stored Outlook message and keeps its row usable afterwards (Graph
 * gives a moved message a new id). If the stored id is already stale — the user
 * moved the mail in Outlook, or an older MailGuard did without recording it —
 * the message is found again by its Message-ID header.
 *
 * "gone" means the mailbox no longer holds it anywhere: fine when the goal was
 * to throw it away, but a restore must report it instead of claiming success.
 */
export async function moveStoredMessage(
  accessToken: string,
  message: StoredGraphMessage,
  destinationFolderId: string,
): Promise<"moved" | "gone"> {
  let newId = await withBackoff(() => moveMessage(accessToken, message.providerMessageId, destinationFolderId));
  if (newId === null) {
    const currentId = await findCurrentId(accessToken, message);
    if (currentId) newId = await withBackoff(() => moveMessage(accessToken, currentId, destinationFolderId));
  }
  if (newId === null) return "gone";
  await saveProviderMessageId(message, newId);
  return "moved";
}

/** Body of a stored Outlook message, recovering from a stale id the same way. */
export async function getStoredMessageBody(accessToken: string, message: StoredGraphMessage) {
  try {
    return await getMessageBody(accessToken, message.providerMessageId);
  } catch (err) {
    if (!(err instanceof GraphApiError) || err.status !== 404) throw err;
    const currentId = await findCurrentId(accessToken, message);
    if (!currentId) throw err;
    await saveProviderMessageId(message, currentId);
    return getMessageBody(accessToken, currentId);
  }
}
