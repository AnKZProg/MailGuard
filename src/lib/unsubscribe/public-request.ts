import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { assertPublicHttpUrl, isPrivateIp } from "@/lib/unsubscribe/ssrf-guard";

export type PublicResponse = { status: number; location: string | null };

type PublicRequest = { method: "GET" | "POST"; headers: Record<string, string>; body?: string; timeoutMs: number };

/**
 * Name resolution for the connection itself. Checking a hostname beforehand
 * isn't enough: its DNS can answer a public address to the check and 127.0.0.1
 * a moment later to the request (DNS rebinding). Here the address checked is
 * the address connected to.
 */
export const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    if (addresses.length === 0 || addresses.some(({ address }) => isPrivateIp(address))) {
      return callback(new Error("cible réseau locale/privée non autorisée"), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/** One request to a public http(s) URL, redirects not followed. The body is never read: only the status matters. */
export async function requestPublicUrl(rawUrl: string, { method, headers, body, timeoutMs }: PublicRequest): Promise<PublicResponse> {
  await assertPublicHttpUrl(rawUrl); // literal addresses never go through the lookup
  const url = new URL(rawUrl);
  const client = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.request(
      url,
      {
        method,
        lookup: publicOnlyLookup,
        // No shared agent: a pooled connection would skip the lookup above.
        agent: false,
        signal: AbortSignal.timeout(timeoutMs),
        headers: { ...headers, ...(body ? { "Content-Length": String(Buffer.byteLength(body)) } : {}) },
      },
      (response) => {
        resolve({ status: response.statusCode ?? 0, location: response.headers.location ?? null });
        response.destroy();
      },
    );
    request.on("error", reject);
    request.end(body);
  });
}
