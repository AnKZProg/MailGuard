import { providerFetch } from "@/lib/http/provider-fetch";

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";

const SELECT_FIELDS = [
  "id",
  "conversationId",
  "internetMessageId",
  "from",
  "replyTo",
  "toRecipients",
  "subject",
  "bodyPreview",
  "receivedDateTime",
  "isRead",
  "hasAttachments",
  "internetMessageHeaders",
  "parentFolderId",
  "inferenceClassification",
  "attachments",
].join(",");

export class GraphApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "GraphApiError";
  }
}

function retryAfterSeconds(response: Response): number | undefined {
  const value = Number(response.headers.get("Retry-After"));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

async function graphFetch(accessToken: string, url: string, init?: RequestInit): Promise<Response> {
  const response = await providerFetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    throw new GraphApiError(`Requête Graph échouée: ${url} (${response.status})`, response.status, retryAfterSeconds(response));
  }
  return response;
}

export type GraphRecipient = { emailAddress?: { name?: string; address?: string } };
export type GraphInternetMessageHeader = { name: string; value: string };

export type GraphMessage = {
  id: string;
  conversationId: string;
  internetMessageId?: string;
  from?: GraphRecipient;
  replyTo?: GraphRecipient[];
  toRecipients?: GraphRecipient[];
  subject?: string;
  bodyPreview?: string;
  receivedDateTime: string;
  isRead: boolean;
  hasAttachments: boolean;
  internetMessageHeaders?: GraphInternetMessageHeader[];
  parentFolderId?: string;
  inferenceClassification?: "focused" | "other";
  attachments?: { name?: string }[];
};

type ListMessagesResponse = {
  value: GraphMessage[];
  "@odata.nextLink"?: string;
};

/** Graph's full-text $search across every folder, first page only. */
export async function searchMessageIds(accessToken: string, query: string, limit: number): Promise<string[]> {
  const url = new URL(`${GRAPH_BASE}/me/messages`);
  // $search takes a double-quoted KQL string — strip quotes/backslashes so user text can't break out of it.
  url.searchParams.set("$search", `"${query.replace(/["\\]/g, " ").trim()}"`);
  url.searchParams.set("$top", String(limit));
  url.searchParams.set("$select", "id");
  const response = await graphFetch(accessToken, url.toString());
  const page = (await response.json()) as { value: { id: string }[] };
  return page.value.map((m) => m.id);
}

export async function listMessages(
  accessToken: string,
  sinceIso: string,
  folder: "inbox" | "junkemail" = "inbox",
  nextLink?: string,
): Promise<ListMessagesResponse> {
  if (nextLink) {
    const response = await graphFetch(accessToken, nextLink);
    return (await response.json()) as ListMessagesResponse;
  }
  const url = new URL(`${GRAPH_BASE}/me/mailFolders/${folder}/messages`);
  url.searchParams.set("$select", SELECT_FIELDS);
  url.searchParams.set("$filter", `receivedDateTime ge ${sinceIso}`);
  url.searchParams.set("$orderby", "receivedDateTime desc");
  url.searchParams.set("$top", "50");
  // Attachment filenames (name only, not content) folded into the same list
  // request via $expand instead of a separate per-message /attachments call —
  // the risky-extension phishing signal was otherwise permanently blind for
  // every Outlook account (hasAttachments alone doesn't say .exe vs .pdf).
  url.searchParams.set("$expand", "attachments($select=name)");
  const response = await graphFetch(accessToken, url.toString());
  return (await response.json()) as ListMessagesResponse;
}

export async function getWellKnownFolderId(
  accessToken: string,
  wellKnownName: "junkemail" | "deleteditems" | "inbox" | "archive",
): Promise<string> {
  const response = await graphFetch(accessToken, `${GRAPH_BASE}/me/mailFolders/${wellKnownName}`);
  const folder = (await response.json()) as { id: string };
  return folder.id;
}

export async function ensureFolder(accessToken: string, displayName: string): Promise<string> {
  const listUrl = new URL(`${GRAPH_BASE}/me/mailFolders`);
  listUrl.searchParams.set("$filter", `displayName eq '${displayName.replace(/'/g, "''")}'`);
  const listResponse = await graphFetch(accessToken, listUrl.toString());
  const { value } = (await listResponse.json()) as { value: { id: string }[] };
  if (value.length > 0) return value[0].id;

  const createResponse = await graphFetch(accessToken, `${GRAPH_BASE}/me/mailFolders`, {
    method: "POST",
    body: JSON.stringify({ displayName }),
  });
  const created = (await createResponse.json()) as { id: string };
  return created.id;
}

/** Same as ensureFolder but scoped under a parent folder, for a small hierarchy
 * (e.g. "MailGuard" > "<subject>") instead of cluttering the top-level folder list. */
export async function ensureChildFolder(accessToken: string, parentFolderId: string, displayName: string): Promise<string> {
  const listUrl = new URL(`${GRAPH_BASE}/me/mailFolders/${parentFolderId}/childFolders`);
  listUrl.searchParams.set("$filter", `displayName eq '${displayName.replace(/'/g, "''")}'`);
  const listResponse = await graphFetch(accessToken, listUrl.toString());
  const { value } = (await listResponse.json()) as { value: { id: string }[] };
  if (value.length > 0) return value[0].id;

  const createResponse = await graphFetch(accessToken, `${GRAPH_BASE}/me/mailFolders/${parentFolderId}/childFolders`, {
    method: "POST",
    body: JSON.stringify({ displayName }),
  });
  const created = (await createResponse.json()) as { id: string };
  return created.id;
}

export type FolderInfo = { id: string; displayName: string; totalItemCount: number };

/** Every top-level mail folder, unfiltered — callers exclude well-known folders
 * (inbox, sent, drafts, ...) themselves via getWellKnownFolderId comparisons. */
export async function listTopLevelFolders(accessToken: string): Promise<FolderInfo[]> {
  const folders: FolderInfo[] = [];
  let url: string | undefined = `${GRAPH_BASE}/me/mailFolders?$top=100`;
  while (url) {
    const response = await graphFetch(accessToken, url);
    const page = (await response.json()) as { value: FolderInfo[]; "@odata.nextLink"?: string };
    folders.push(...page.value);
    url = page["@odata.nextLink"];
  }
  return folders;
}

export type MessageSender = { id: string; from?: GraphRecipient };

/**
 * Paginates every message in a folder (no date filter — the full history, not
 * just what a sync window would cover) returning just enough to group by
 * sender: id + from. Used for a one-off full-mailbox organize pass, never the
 * regular sync path.
 */
export async function listAllMessagesWithSender(accessToken: string, folder: string): Promise<MessageSender[]> {
  const messages: MessageSender[] = [];
  let url: string | undefined = (() => {
    const u = new URL(`${GRAPH_BASE}/me/mailFolders/${folder}/messages`);
    u.searchParams.set("$select", "id,from");
    u.searchParams.set("$top", "100");
    return u.toString();
  })();

  while (url) {
    const response = await graphFetch(accessToken, url);
    const page = (await response.json()) as { value: MessageSender[]; "@odata.nextLink"?: string };
    messages.push(...page.value);
    url = page["@odata.nextLink"];
  }
  return messages;
}

/** Direct children of a folder — used to find/reuse a brand folder already
 * nested under an organizing parent, instead of re-listing the whole tree. */
export async function listChildFolders(accessToken: string, parentFolderId: string): Promise<FolderInfo[]> {
  const folders: FolderInfo[] = [];
  let url: string | undefined = `${GRAPH_BASE}/me/mailFolders/${parentFolderId}/childFolders?$top=100`;
  while (url) {
    const response = await graphFetch(accessToken, url);
    const page = (await response.json()) as { value: FolderInfo[]; "@odata.nextLink"?: string };
    folders.push(...page.value);
    url = page["@odata.nextLink"];
  }
  return folders;
}

/** Moves an entire folder (and everything in it) to become a child of another
 * folder — used to nest a folder created before the "one parent per account"
 * layout existed, without touching the messages inside it individually. */
export async function moveFolder(accessToken: string, folderId: string, destinationParentId: string): Promise<void> {
  await graphFetch(accessToken, `${GRAPH_BASE}/me/mailFolders/${folderId}/move`, {
    method: "POST",
    body: JSON.stringify({ destinationId: destinationParentId }),
  });
}

export async function findFolderIdByName(accessToken: string, displayName: string): Promise<string | null> {
  const listUrl = new URL(`${GRAPH_BASE}/me/mailFolders`);
  listUrl.searchParams.set("$filter", `displayName eq '${displayName.replace(/'/g, "''")}'`);
  const listResponse = await graphFetch(accessToken, listUrl.toString());
  const { value } = (await listResponse.json()) as { value: { id: string }[] };
  return value[0]?.id ?? null;
}

/** Deleting a folder that still has messages in it moves them to Deleted Items —
 * callers that want the messages preserved elsewhere must move them out first. */
export async function deleteFolder(accessToken: string, folderId: string): Promise<void> {
  const response = await providerFetch(`${GRAPH_BASE}/me/mailFolders/${folderId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok && response.status !== 404) {
    throw new GraphApiError(`Suppression du dossier Outlook échouée: ${folderId}`, response.status);
  }
}

/**
 * Moves a message and returns its NEW id: Graph's move creates a copy in the
 * destination folder and removes the original, so the id used here is dead
 * afterwards and the caller must store the returned one. Returns null on a 404
 * (this id no longer exists). For a message MailGuard has stored, use
 * moveStoredMessage, which does both and can find a message whose id went stale.
 */
export async function moveMessage(accessToken: string, messageId: string, destinationFolderId: string): Promise<string | null> {
  const response = await providerFetch(`${GRAPH_BASE}/me/messages/${messageId}/move`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ destinationId: destinationFolderId }),
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new GraphApiError(`Déplacement Outlook échoué: ${messageId}`, response.status, retryAfterSeconds(response));
  }
  const moved = (await response.json()) as { id: string };
  return moved.id;
}

/** False when this id no longer designates a message (moved or deleted since it was listed). */
export async function messageExists(accessToken: string, messageId: string): Promise<boolean> {
  try {
    await graphFetch(accessToken, `${GRAPH_BASE}/me/messages/${messageId}?$select=id`);
    return true;
  } catch (err) {
    if (err instanceof GraphApiError && err.status === 404) return false;
    throw err;
  }
}

/**
 * Current id of a message, looked up by its Message-ID header — the only
 * identifier that survives a move. Searches every folder, Deleted Items included.
 * Null when the mailbox no longer holds it.
 */
export async function findMessageIdByInternetId(accessToken: string, internetMessageId: string): Promise<string | null> {
  const url = new URL(`${GRAPH_BASE}/me/messages`);
  url.searchParams.set("$filter", `internetMessageId eq '${internetMessageId.replace(/'/g, "''")}'`);
  url.searchParams.set("$select", "id");
  const response = await graphFetch(accessToken, url.toString());
  const { value } = (await response.json()) as { value: { id: string }[] };
  return value[0]?.id ?? null;
}

export type DeletedItem = { id: string; internetMessageId?: string };

export async function listDeletedItems(accessToken: string): Promise<DeletedItem[]> {
  const items: DeletedItem[] = [];
  let url: string | undefined = (() => {
    const u = new URL(`${GRAPH_BASE}/me/mailFolders/deleteditems/messages`);
    u.searchParams.set("$select", "id,internetMessageId");
    u.searchParams.set("$top", "100");
    return u.toString();
  })();

  while (url) {
    const response = await graphFetch(accessToken, url);
    const page = (await response.json()) as { value: DeletedItem[]; "@odata.nextLink"?: string };
    items.push(...page.value);
    url = page["@odata.nextLink"];
  }
  return items;
}

/**
 * Permanent delete. On a message already in Deleted Items, Graph moves it to the
 * mailbox's Recoverable Items/Purges — no longer reachable from Outlook/OWA, the
 * closest thing to "gone" this API offers without an Exchange admin.
 */
export async function permanentlyDeleteMessage(accessToken: string, messageId: string): Promise<void> {
  const response = await providerFetch(`${GRAPH_BASE}/me/messages/${messageId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok && response.status !== 404) {
    throw new GraphApiError(`Suppression définitive Outlook échouée: ${messageId}`, response.status);
  }
}

type MessageBody = { contentType: "text" | "html"; content: string };

/** Fetched only on demand when the user opens a message — never during sync. */
export async function getMessageBody(accessToken: string, messageId: string): Promise<MessageBody> {
  const url = new URL(`${GRAPH_BASE}/me/messages/${messageId}`);
  url.searchParams.set("$select", "body");
  const response = await graphFetch(accessToken, url.toString());
  const raw = (await response.json()) as { body?: { contentType?: string; content?: string } };
  const contentType = raw.body?.contentType === "text" ? "text" : "html";
  return { contentType, content: raw.body?.content ?? "" };
}

type InboxRule = { id: string; displayName: string; actions?: Record<string, unknown>; conditions?: Record<string, unknown> };

export async function listInboxRules(accessToken: string): Promise<InboxRule[]> {
  const response = await graphFetch(accessToken, `${GRAPH_BASE}/me/mailFolders/inbox/messageRules`);
  const { value } = (await response.json()) as { value: InboxRule[] };
  return value;
}

export type AutomaticRepliesSetting = {
  status: "disabled" | "alwaysEnabled" | "scheduled";
  externalAudience?: "none" | "contactsOnly" | "all";
  internalReplyMessage?: string;
  externalReplyMessage?: string;
  scheduledEndDateTime?: { dateTime: string; timeZone: string };
};

export async function getAutomaticReplies(accessToken: string): Promise<AutomaticRepliesSetting> {
  const response = await graphFetch(accessToken, `${GRAPH_BASE}/me/mailboxSettings/automaticRepliesSetting`);
  return (await response.json()) as AutomaticRepliesSetting;
}

type RuleConditions = {
  fromAddresses?: { emailAddress?: { address?: string } }[];
  senderContains?: string[];
};

/**
 * Creates an inbox rule that moves future mail matching `pattern` straight to
 * the Junk Email folder — the Outlook equivalent of Gmail's spam filter, and
 * just as reversible (the mail still lands somewhere findable, not deleted).
 * `scope: "ADDRESS"` matches the exact sender address; `"DOMAIN"` matches any
 * sender whose address contains `@domain`. No-ops if an equivalent rule
 * already exists.
 */
export async function ensureSenderBlockRule(
  accessToken: string,
  pattern: string,
  scope: "ADDRESS" | "DOMAIN",
  junkFolderId: string,
): Promise<void> {
  const matchValue = scope === "DOMAIN" ? `@${pattern}` : pattern;
  const existing = await listInboxRules(accessToken);
  const alreadyBlocked = existing.some((rule) => {
    const conditions = rule.conditions as RuleConditions | undefined;
    if (scope === "ADDRESS") {
      return (conditions?.fromAddresses ?? []).some((a) => a.emailAddress?.address?.toLowerCase() === matchValue.toLowerCase());
    }
    return (conditions?.senderContains ?? []).some((s) => s.toLowerCase() === matchValue.toLowerCase());
  });
  if (alreadyBlocked) return;

  const conditions: RuleConditions =
    scope === "ADDRESS" ? { fromAddresses: [{ emailAddress: { address: matchValue } }] } : { senderContains: [matchValue] };

  const response = await providerFetch(`${GRAPH_BASE}/me/mailFolders/inbox/messageRules`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: `MailGuard — bloqué: ${matchValue}`,
      sequence: 1,
      isEnabled: true,
      conditions,
      actions: { moveToFolder: junkFolderId, stopProcessingRules: true },
    }),
  });
  if (!response.ok) {
    throw new Error(`Création de la règle Outlook échouée pour ${matchValue} (${response.status})`);
  }
}

/**
 * Removes the inbox rule created by ensureSenderBlockRule for `pattern`, if
 * one exists. No-ops (not an error) if it was already removed, e.g. manually
 * in Outlook's own UI.
 */
export async function removeSenderBlockRule(accessToken: string, pattern: string, scope: "ADDRESS" | "DOMAIN"): Promise<void> {
  const matchValue = scope === "DOMAIN" ? `@${pattern}` : pattern;
  const existing = await listInboxRules(accessToken);
  const match = existing.find((rule) => {
    const conditions = rule.conditions as RuleConditions | undefined;
    if (scope === "ADDRESS") {
      return (conditions?.fromAddresses ?? []).some((a) => a.emailAddress?.address?.toLowerCase() === matchValue.toLowerCase());
    }
    return (conditions?.senderContains ?? []).some((s) => s.toLowerCase() === matchValue.toLowerCase());
  });
  if (!match) return;

  const response = await providerFetch(`${GRAPH_BASE}/me/mailFolders/inbox/messageRules/${match.id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Suppression de la règle Outlook échouée pour ${matchValue} (${response.status})`);
  }
}
