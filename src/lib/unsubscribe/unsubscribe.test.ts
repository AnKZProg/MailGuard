import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("./public-request", () => ({ requestPublicUrl: (...args: unknown[]) => fetchMock(...args) }));

import { attemptUnsubscribe } from "./unsubscribe";

const answer = (status: number, location: string | null = null) => ({ status, location });

describe("attemptUnsubscribe", () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it("returns unsupported when only a mailto: target is offered", async () => {
    const result = await attemptUnsubscribe("<mailto:unsub@example.com>", null);
    expect(result.result).toBe("unsupported");
  });

  it("POSTs the one-click body when List-Unsubscribe-Post declares support", async () => {
    fetchMock.mockResolvedValue(answer(200));

    const result = await attemptUnsubscribe("<https://list.example.com/unsub?id=1>", "List-Unsubscribe=One-Click");

    expect(result.result).toBe("success");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://list.example.com/unsub?id=1",
      expect.objectContaining({ method: "POST", body: "List-Unsubscribe=One-Click" }),
    );
  });

  it("falls back to a GET when one-click isn't declared", async () => {
    fetchMock.mockResolvedValue(answer(200));

    const result = await attemptUnsubscribe("<https://list.example.com/unsub?id=1>", null);

    expect(result.result).toBe("success");
    expect(fetchMock).toHaveBeenCalledWith("https://list.example.com/unsub?id=1", expect.objectContaining({ method: "GET" }));
  });

  it("prefers the https target when both mailto and https are offered", async () => {
    fetchMock.mockResolvedValue(answer(200));

    await attemptUnsubscribe("<mailto:unsub@example.com>, <https://list.example.com/unsub>", null);

    expect(fetchMock).toHaveBeenCalledWith("https://list.example.com/unsub", expect.anything());
  });

  it("reports failed on a non-2xx response", async () => {
    fetchMock.mockResolvedValue(answer(500));
    const result = await attemptUnsubscribe("<https://list.example.com/unsub>", null);
    expect(result.result).toBe("failed");
  });

  it("reports failed on a network error", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    const result = await attemptUnsubscribe("<https://list.example.com/unsub>", null);
    expect(result.result).toBe("failed");
  });

  it("retries with POST when the default GET is rejected with 405", async () => {
    fetchMock
      .mockResolvedValueOnce(answer(405))
      .mockResolvedValueOnce(answer(200));

    const result = await attemptUnsubscribe("<https://list.example.com/unsub>", null);

    expect(result.result).toBe("success");
    expect(fetchMock).toHaveBeenNthCalledWith(1, "https://list.example.com/unsub", expect.objectContaining({ method: "GET" }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, "https://list.example.com/unsub", expect.objectContaining({ method: "POST" }));
  });

  it("retries with GET when a declared one-click POST is rejected with 405", async () => {
    fetchMock
      .mockResolvedValueOnce(answer(405))
      .mockResolvedValueOnce(answer(200));

    const result = await attemptUnsubscribe("<https://list.example.com/unsub>", "List-Unsubscribe=One-Click");

    expect(result.result).toBe("success");
    expect(fetchMock).toHaveBeenNthCalledWith(1, "https://list.example.com/unsub", expect.objectContaining({ method: "POST" }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, "https://list.example.com/unsub", expect.objectContaining({ method: "GET" }));
  });

  it("does not retry a second time if the fallback also fails", async () => {
    fetchMock.mockResolvedValue(answer(405));

    const result = await attemptUnsubscribe("<https://list.example.com/unsub>", null);

    expect(result.result).toBe("failed");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("follows a redirect through the same guarded request", async () => {
    fetchMock.mockResolvedValueOnce(answer(302, "/done")).mockResolvedValueOnce(answer(200));
    const result = await attemptUnsubscribe("<https://list.example.com/unsub>", null);
    expect(result.result).toBe("success");
    expect(fetchMock).toHaveBeenLastCalledWith("https://list.example.com/done", expect.anything());
  });
});
