import type { Verdict } from "@prisma/client";

/** `body: "1"` = also search inside message bodies (via the provider's own search). */
export type InboxQuery = { verdict?: Verdict; account?: string; q?: string; body?: "1" };

const VERDICTS = new Set<string>(["LEGITIMATE", "NEWSLETTER", "SPAM", "PHISHING"]);
const MAX_SEARCH_LENGTH = 200;

export type RawSearchParams = Record<string, string | string[] | undefined>;

/** `?q=a&q=b` gives an array: only a single value means anything, anything else is ignored. */
export function single(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** Search params are user-editable: an unknown verdict would otherwise reach Prisma's enum and 500. */
export function parseInboxQuery(raw: RawSearchParams): InboxQuery {
  const q = single(raw.q)?.trim().slice(0, MAX_SEARCH_LENGTH);
  const verdict = single(raw.verdict);
  const account = single(raw.account);
  return {
    verdict: verdict && VERDICTS.has(verdict) ? (verdict as Verdict) : undefined,
    account: account || undefined,
    q: q || undefined,
    body: q && single(raw.body) === "1" ? "1" : undefined,
  };
}

/** Builds an inbox URL that keeps the current filters — every inbox link goes through this. */
export function inboxHref(query: InboxQuery & { open?: string; cursor?: string }): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
  const search = params.toString();
  return search ? `/?${search}` : "/";
}
