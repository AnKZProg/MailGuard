import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const update = vi.fn();
const updateMany = vi.fn();
const messageExists = vi.fn();
vi.mock("@/lib/providers/microsoft/graph-client", () => ({ messageExists: (...args: unknown[]) => messageExists(...args) }));
vi.mock("@/lib/db", () => ({
  db: {
    message: {
      findMany: (...args: unknown[]) => findMany(...args),
      update: (...args: unknown[]) => update(...args),
    },
    quarantineItem: { updateMany: (...args: unknown[]) => updateMany(...args) },
    $transaction: (operations: unknown[]) => Promise.all(operations),
  },
}));

import type { NormalizedMessage } from "@/lib/mail/types";
import { reattachMovedMessages } from "./follow-moved-messages";

function listed(providerMessageId: string, internetMessageId: string | null): NormalizedMessage {
  return { providerMessageId, internetMessageId, providerSpamFlag: false } as unknown as NormalizedMessage;
}

describe("reattachMovedMessages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    messageExists.mockResolvedValue(true);
  });

  it("re-attaches a stored mail the user moved back to the inbox under a new id", async () => {
    findMany.mockResolvedValue([{ id: "row-1", providerMessageId: "OLD", internetMessageId: "<a@x>" }]);
    await reattachMovedMessages("acc-1", "token", [listed("NEW", "<a@x>")]);
    expect(update).toHaveBeenCalledWith({
      where: { id: "row-1" },
      data: { providerMessageId: "NEW", state: "INBOX", providerSpamFlag: false },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { messageId: "row-1", restoredAt: null, purgedAt: null },
      data: { restoredAt: expect.any(Date) },
    });
  });

  it("leaves a mail alone when its stored id is the one listed", async () => {
    findMany.mockResolvedValue([{ id: "row-1", providerMessageId: "SAME", internetMessageId: "<a@x>" }]);
    await reattachMovedMessages("acc-1", "token", [listed("SAME", "<a@x>")]);
    expect(update).not.toHaveBeenCalled();
  });

  it("does nothing for a mail MailGuard has never stored", async () => {
    findMany.mockResolvedValue([]);
    await reattachMovedMessages("acc-1", "token", [listed("NEW", "<b@x>")]);
    expect(update).not.toHaveBeenCalled();
  });

  it("re-attaches at most one listed copy to a given row", async () => {
    findMany.mockResolvedValue([{ id: "row-1", providerMessageId: "OLD", internetMessageId: "<a@x>" }]);
    await reattachMovedMessages("acc-1", "token", [listed("NEW-1", "<a@x>"), listed("NEW-2", "<a@x>")]);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("skips the lookup entirely when nothing has a Message-ID", async () => {
    await reattachMovedMessages("acc-1", "token", [listed("NEW", null)]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("ignores an outdated listing of a mail quarantined while the sync was running", async () => {
    findMany.mockResolvedValue([{ id: "row-1", providerMessageId: "IN-TRASH", internetMessageId: "<a@x>" }]);
    messageExists.mockResolvedValue(false);
    await expect(reattachMovedMessages("acc-1", "token", [listed("BEFORE", "<a@x>")])).resolves.toEqual([]);
    expect(update).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });
});
