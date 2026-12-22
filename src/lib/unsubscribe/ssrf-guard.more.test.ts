import { describe, expect, it, vi } from "vitest";
import { assertPublicHttpUrl } from "./ssrf-guard";

const lookupMock = vi.fn();
vi.mock("node:dns/promises", () => ({
  default: { lookup: (...args: unknown[]) => lookupMock(...args) },
  lookup: (...args: unknown[]) => lookupMock(...args),
}));

describe("assertPublicHttpUrl — non-public ranges", () => {
  it.each([
    "http://100.64.0.1/",
    "http://198.18.0.1/",
    "http://224.0.0.1/",
    "http://0.0.0.0/",
    "http://[::]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[64:ff9b::7f00:1]/",
    "http://[fc00::1]/",
    "http://[ff02::1]/",
    "http://[2002:7f00:1::]/",
    "http://[2001:0:4136:e378::1]/",
    "http://[2001::1]/",
  ])("rejects %s without a DNS lookup", async (url) => {
    lookupMock.mockClear();
    await expect(assertPublicHttpUrl(url)).rejects.toThrow();
    expect(lookupMock).not.toHaveBeenCalled();
  });

  it("accepts a public IPv6 literal", async () => {
    await expect(assertPublicHttpUrl("https://[2606:4700:4700::1111]/unsub")).resolves.toBeUndefined();
    await expect(assertPublicHttpUrl("https://[2001:4860:4860::8888]/")).resolves.toBeUndefined();
    expect(lookupMock).not.toHaveBeenCalled();
  });

  it("rejects a *.localhost name", async () => {
    await expect(assertPublicHttpUrl("http://evil.localhost/")).rejects.toThrow();
  });
});
