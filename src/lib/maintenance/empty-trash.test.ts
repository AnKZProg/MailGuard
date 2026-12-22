import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/providers/token-manager", () => ({ getValidAccessToken: vi.fn() }));
vi.mock("@/lib/settings/app-settings", () => ({ isAutoEmptyTrashEnabled: vi.fn() }));
vi.mock("@/lib/providers/microsoft/graph-client", () => ({
  listDeletedItems: vi.fn(),
  permanentlyDeleteMessage: vi.fn(),
}));

import { deletableItems } from "./empty-trash";

describe("deletableItems never proposes a quarantined mail for permanent deletion", () => {
  it("keeps a quarantined mail that still has the id it was stored under", () => {
    const items = [{ id: "q-1", internetMessageId: "<q@x>" }, { id: "other", internetMessageId: "<o@x>" }];
    const quarantined = [{ providerMessageId: "q-1", internetMessageId: "<q@x>" }];
    expect(deletableItems(items, quarantined)).toEqual([{ id: "other", internetMessageId: "<o@x>" }]);
  });

  it("keeps a quarantined mail whose Outlook id changed, matched by Message-ID", () => {
    const items = [{ id: "moved-id", internetMessageId: "<q@x>" }];
    const quarantined = [{ providerMessageId: "old-id", internetMessageId: "<q@x>" }];
    expect(deletableItems(items, quarantined)).toEqual([]);
  });

  it("keeps everything when nothing is quarantined and nothing has a Message-ID", () => {
    const items = [{ id: "a" }, { id: "b" }];
    expect(deletableItems(items, [])).toEqual(items);
  });
});
