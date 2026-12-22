import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const update = vi.fn();
const create = vi.fn();
const transaction = vi.fn();
vi.mock("@/lib/db", () => ({
  db: {
    quarantineItem: { findMany: (...args: unknown[]) => findMany(...args), update: (...args: unknown[]) => update(...args) },
    message: { update: (...args: unknown[]) => update(...args) },
    auditLog: { create: (...args: unknown[]) => create(...args) },
    $transaction: (operations: unknown[]) => transaction(operations),
  },
}));

import { purgeAllActiveItems, purgeDueItems } from "./purge";

const DUE_ITEM = { id: "item-1", messageId: "msg-1", accountId: "acc-1" };

describe("purge closes quarantine items without asking the provider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findMany.mockResolvedValue([DUE_ITEM]);
    transaction.mockResolvedValue([]);
  });

  it("closes only the items past their retention date", async () => {
    await expect(purgeDueItems()).resolves.toEqual({ purged: 1, failed: 0 });
    const { where } = findMany.mock.calls[0][0];
    expect(where.purgeAfter).toEqual({ lte: expect.any(Date) });
    expect(where.restoredAt).toBeNull();
    expect(where.purgedAt).toBeNull();
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it("closes every active item, regardless of the countdown, for the user's action", async () => {
    await expect(purgeAllActiveItems()).resolves.toEqual({ purged: 1, failed: 0 });
    const { where } = findMany.mock.calls[0][0];
    expect(where.purgeAfter).toBeUndefined();
  });

  it("counts an item as failed when its update fails, and keeps going", async () => {
    findMany.mockResolvedValue([DUE_ITEM, { ...DUE_ITEM, id: "item-2" }]);
    transaction.mockRejectedValueOnce(new Error("disque plein")).mockResolvedValueOnce([]);
    await expect(purgeAllActiveItems()).resolves.toEqual({ purged: 1, failed: 1 });
  });
});
