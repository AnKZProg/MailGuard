import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
const getGmailBody = vi.fn();
const getStoredMessageBody = vi.fn();
vi.mock("@/lib/db", () => ({ db: { message: { findUnique: (...args: unknown[]) => findUnique(...args) } } }));
vi.mock("@/lib/providers/token-manager", () => ({ getValidAccessToken: () => Promise.resolve("token") }));
vi.mock("@/lib/http/same-origin", () => ({ isSameOriginRequest: () => true }));
vi.mock("@/lib/providers/microsoft/stored-message", () => ({
  getStoredMessageBody: (...args: unknown[]) => getStoredMessageBody(...args),
}));
vi.mock("@/lib/providers/google/gmail-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/providers/google/gmail-client")>()),
  getMessageBody: (...args: unknown[]) => getGmailBody(...args),
}));

import { GmailApiError } from "@/lib/providers/google/gmail-client";
import { GraphApiError } from "@/lib/providers/microsoft/graph-client";
import { GET } from "./route";

const open = () =>
  GET(new Request("http://127.0.0.1:3000/api/messages/m1/body"), { params: Promise.resolve({ id: "m1" }) });
const storedAt = (provider: "GOOGLE" | "MICROSOFT") =>
  findUnique.mockResolvedValue({ id: "m1", accountId: "a1", providerMessageId: "p1", account: { provider } });

describe("opening a mail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("says an Outlook mail deleted from the mailbox is gone", async () => {
    storedAt("MICROSOFT");
    getStoredMessageBody.mockRejectedValue(new GraphApiError("not found", 404));
    const res = await open();
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({ error: "gone" });
  });

  it("says a Gmail mail deleted from the mailbox is gone", async () => {
    storedAt("GOOGLE");
    getGmailBody.mockRejectedValue(new GmailApiError("not found", 404));
    expect((await open()).status).toBe(410);
  });

  it("does not call a provider outage a deletion", async () => {
    storedAt("MICROSOFT");
    getStoredMessageBody.mockRejectedValue(new GraphApiError("unavailable", 503));
    expect((await open()).status).toBe(502);
  });
});
