import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ APP_URL: "http://127.0.0.1:3000" }) }));

import { isSameOriginRequest } from "./same-origin";

const request = (headers: Record<string, string>) => new Request("http://127.0.0.1:3000/api/x", { headers });

describe("isSameOriginRequest", () => {
  it.each([
    [{ origin: "http://127.0.0.1:3000" }, true],
    [{ origin: "https://evil.example" }, false],
    [{ origin: "null" }, false],
    [{ referer: "https://evil.example/page" }, false],
    [{ referer: "pas une url" }, false],
    [{ "sec-fetch-site": "cross-site" }, false],
    [{ "sec-fetch-site": "same-site" }, false],
    [{ "sec-fetch-site": "same-origin" }, true],
    [{}, true],
  ])("%j → %s", (headers, expected) => {
    expect(isSameOriginRequest(request(headers as Record<string, string>))).toBe(expected);
  });
});
