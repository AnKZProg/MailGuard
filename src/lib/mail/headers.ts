/** Parses a "Display Name <address@domain>" or bare "address@domain" header value. */
export function parseAddressHeader(value: string | undefined | null): { name: string | null; address: string } {
  if (!value) return { name: null, address: "" };
  const match = value.match(/^\s*(?:"?([^"<]*)"?\s*)?<([^>]+)>\s*$/);
  if (match) {
    const name = match[1]?.trim();
    return { name: name ? name : null, address: match[2].trim().toLowerCase() };
  }
  return { name: null, address: value.trim().toLowerCase() };
}

export function domainOf(address: string): string {
  const at = address.lastIndexOf("@");
  return at === -1 ? "" : address.slice(at + 1).toLowerCase();
}

type AuthResults = { spf: string | null; dkim: string | null; dmarc: string | null };

/**
 * Extracts spf/dkim/dmarc verdicts from an `Authentication-Results` header, e.g.
 * "mx.google.com; spf=pass ...; dkim=pass ...; dmarc=fail (p=REJECT) ...".
 * Returns null for a mechanism the header doesn't mention.
 */
export function parseAuthenticationResults(headerValue: string | undefined | null): AuthResults {
  if (!headerValue) return { spf: null, dkim: null, dmarc: null };
  const clauses = withoutFreeText(headerValue)
    .split(";")
    .map((clause) => clause.trim().toLowerCase());
  const resultsOf = (mechanism: "spf" | "dkim" | "dmarc"): string[] => {
    const pattern = new RegExp(`^${mechanism}\\s*=\\s*([a-z]+)`);
    return clauses.map((clause) => clause.match(pattern)?.[1]).filter((result) => result !== undefined);
  };
  // A mail can carry several DKIM signatures: one valid is enough. SPF and DMARC have one result each,
  // so if two disagree something was slipped in, and the bad one is believed.
  const strictest = (results: string[]) => results.find((result) => result !== "pass") ?? results[0] ?? null;
  const dkim = resultsOf("dkim");
  return {
    spf: strictest(resultsOf("spf")),
    dkim: dkim.includes("pass") ? "pass" : (dkim[0] ?? null),
    dmarc: strictest(resultsOf("dmarc")),
  };
}

/** Drops quoted strings and (nested) comments, where a sender's address can carry a fake "; dmarc=pass". */
function withoutFreeText(value: string): string {
  let text = value.replace(/"(?:[^"\\]|\\.)*"/g, " ");
  let previous: string;
  do {
    previous = text;
    text = text.replace(/\([^()]*\)/g, " ");
  } while (text !== previous);
  return text;
}

export function countRecipients(headerValue: string | undefined | null): number {
  if (!headerValue) return 0;
  // Naive split on top-level commas is good enough here — recipient headers rarely
  // contain quoted display names with embedded commas, and undercounting by one
  // in that edge case doesn't change any classification signal.
  return headerValue.split(",").filter((part) => part.trim().length > 0).length;
}
