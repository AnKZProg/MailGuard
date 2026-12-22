import { db } from "@/lib/db";
import { listUnreadIds } from "@/lib/providers/google/gmail-client";
import { withBackoff } from "@/lib/sync/backoff";

const WINDOW_DAYS = 30;
/** 500 ids a page: past this the mailbox has too much unread mail to compare on every sync. */
const MAX_PAGES = 4;

/**
 * Known Gmail messages aren't fetched again, so one read on a phone would stay
 * "unread" here forever. Compares against Gmail's own unread list instead — one
 * request for a normal box, whatever the number of messages.
 */
export async function refreshGmailReadState(accountId: string, accessToken: string, now: Date = new Date()): Promise<void> {
  const since = new Date(now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const sinceEpochSeconds = Math.floor(since.getTime() / 1000);

  const unread = new Set<string>();
  let pageToken: string | undefined;
  let pages = 0;
  do {
    if (pages === MAX_PAGES) return; // incomplete list: absent would not mean read
    const token = pageToken;
    const page = await withBackoff(() => listUnreadIds(accessToken, sinceEpochSeconds, token));
    for (const { id } of page.messages ?? []) unread.add(id);
    pageToken = page.nextPageToken;
    pages++;
  } while (pageToken);

  // Quarantined and trashed mail isn't in that list, whatever its read state.
  const known = await db.message.findMany({
    where: { accountId, receivedAt: { gt: since }, state: { in: ["INBOX", "ORGANIZED", "KEPT"] } },
    select: { id: true, providerMessageId: true, isRead: true },
  });
  const nowRead = known.filter((m) => !m.isRead && !unread.has(m.providerMessageId)).map((m) => m.id);
  const nowUnread = known.filter((m) => m.isRead && unread.has(m.providerMessageId)).map((m) => m.id);

  if (nowRead.length > 0) await db.message.updateMany({ where: { id: { in: nowRead } }, data: { isRead: true } });
  if (nowUnread.length > 0) await db.message.updateMany({ where: { id: { in: nowUnread } }, data: { isRead: false } });
}
