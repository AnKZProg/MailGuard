import { afterEach, describe, expect, it, vi } from "vitest";
import { providerFetch } from "./provider-fetch";

describe("providerFetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gives every provider call a deadline when the caller set none", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await providerFetch("https://graph.microsoft.com/v1.0/me");
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("keeps a signal the caller provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    await providerFetch("https://graph.microsoft.com/v1.0/me", { signal: controller.signal });
    expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);
  });
});
