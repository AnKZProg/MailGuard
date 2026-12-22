const PROVIDER_TIMEOUT_MS = 30_000;

/**
 * fetch() for every Google/Microsoft call, with a deadline. Without one, a
 * connection that hangs (Wi-Fi drop, provider incident) holds the account's
 * sync queue for minutes, and every later sync piles up behind it.
 */
export function providerFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  return fetch(input, { ...init, signal: init.signal ?? AbortSignal.timeout(PROVIDER_TIMEOUT_MS) });
}
