import dns from "node:dns/promises";
import { isIPv4, isIPv6 } from "node:net";

/**
 * A List-Unsubscribe URL comes straight from a header on a real, attacker-
 * controlled email (any sender can put anything there) and this app runs on
 * 127.0.0.1, often alongside other local dev servers/services on the same
 * machine — without this check, a crafted unsubscribe link pointing at
 * `http://127.0.0.1:<other-port>/...` or a cloud metadata address would be
 * fetched automatically (with a real POST body, for the one-click case) the
 * moment the user clicks "Unsubscribe".
 */
/** Every IPv4 range that is not a public host: this network, private, carrier NAT, loopback, link-local (cloud metadata), benchmarking, multicast and reserved. */
function isPrivateIPv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

/** Only global unicast (2000::/3) is public. Loopback, unspecified, IPv4-mapped (they all start with "::" or "0:"), link-local, unique-local, multicast and the NAT64 prefix (which reaches IPv4 hosts) are refused. So are 6to4 (2002::/16) and Teredo (2001:0::/32), which carry an IPv4 address inside a public-looking one. */
function isPrivateIPv6(ip: string): boolean {
  if (!/^[23][0-9a-f]{3}:/i.test(ip)) return true;
  return /^2002:/i.test(ip) || /^2001:(:|0{1,4}:)/i.test(ip);
}

export function isPrivateIp(ip: string): boolean {
  if (isIPv4(ip)) return isPrivateIPv4(ip);
  if (isIPv6(ip)) return isPrivateIPv6(ip);
  return true; // unrecognized shape — fail closed
}

/** Resolves the URL's hostname and rejects it if it (or anything it resolves
 * to) is loopback/private/link-local. Throws on rejection — callers should
 * treat that the same as any other failed unsubscribe attempt. */
export async function assertPublicHttpUrl(rawUrl: string): Promise<void> {
  const url = new URL(rawUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("schéma d'URL non autorisé");
  }
  // WHATWG keeps the brackets around an IPv6 literal: the address itself is what must be checked.
  const host = url.hostname.replace(/^\[(.*)\]$/, "$1");
  if (host === "localhost" || host.endsWith(".localhost")) {
    throw new Error("cible locale non autorisée");
  }

  const isLiteral = isIPv4(host) || isIPv6(host);
  const addresses = isLiteral ? [host] : (await dns.lookup(host, { all: true })).map((a) => a.address);

  if (addresses.length === 0 || addresses.some(isPrivateIp)) {
    throw new Error("cible réseau locale/privée non autorisée");
  }
}
