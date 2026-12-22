import { beforeEach, describe, expect, it, vi } from "vitest";

const moveMessage = vi.fn();
const findMessageIdByInternetId = vi.fn();
const update = vi.fn();
const deleteMany = vi.fn();
vi.mock("@/lib/providers/microsoft/graph-client", () => ({
  moveMessage: (...args: unknown[]) => moveMessage(...args),
  findMessageIdByInternetId: (...args: unknown[]) => findMessageIdByInternetId(...args),
  getMessageBody: vi.fn(),
  GraphApiError: class extends Error {
    constructor(
      message: string,
      public readonly status: number,
    ) {
      super(message);
    }
  },
}));
vi.mock("@/lib/db", () => ({
  db: {
    message: { update: (...args: unknown[]) => update(...args), deleteMany: (...args: unknown[]) => deleteMany(...args) },
    $transaction: (operations: unknown[]) => Promise.all(operations),
  },
}));

import { moveStoredMessage, type StoredGraphMessage } from "./stored-message";

const STORED: StoredGraphMessage = {
  id: "row-1",
  accountId: "acc-1",
  providerMessageId: "OLD-ID",
  internetMessageId: "<mail@example.com>",
};

describe("moveStoredMessage keeps a moved Outlook message reachable", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("stores the new id Graph returns after a move", async () => {
    moveMessage.mockResolvedValueOnce("NEW-ID");
    await expect(moveStoredMessage("token", STORED, "deleteditems")).resolves.toBe("moved");
    expect(moveMessage).toHaveBeenCalledWith("token", "OLD-ID", "deleteditems");
    expect(update).toHaveBeenCalledWith({ where: { id: "row-1" }, data: { providerMessageId: "NEW-ID" } });
    expect(findMessageIdByInternetId).not.toHaveBeenCalled();
  });

  it("finds a stale id by Message-ID and moves that copy instead of reporting success", async () => {
    moveMessage.mockResolvedValueOnce(null).mockResolvedValueOnce("NEW-ID");
    findMessageIdByInternetId.mockResolvedValueOnce("CURRENT-ID");
    await expect(moveStoredMessage("token", STORED, "deleteditems")).resolves.toBe("moved");
    expect(findMessageIdByInternetId).toHaveBeenCalledWith("token", "<mail@example.com>");
    expect(moveMessage).toHaveBeenLastCalledWith("token", "CURRENT-ID", "deleteditems");
    expect(update).toHaveBeenCalledWith({ where: { id: "row-1" }, data: { providerMessageId: "NEW-ID" } });
  });

  it("reports gone when the mailbox no longer holds the message anywhere", async () => {
    moveMessage.mockResolvedValueOnce(null);
    findMessageIdByInternetId.mockResolvedValueOnce(null);
    await expect(moveStoredMessage("token", STORED, "inbox")).resolves.toBe("gone");
    expect(update).not.toHaveBeenCalled();
  });

  it("reports gone without a lookup when no Message-ID was stored", async () => {
    moveMessage.mockResolvedValueOnce(null);
    await expect(moveStoredMessage("token", { ...STORED, internetMessageId: null }, "inbox")).resolves.toBe("gone");
    expect(findMessageIdByInternetId).not.toHaveBeenCalled();
  });
});
