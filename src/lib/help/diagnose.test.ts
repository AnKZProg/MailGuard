import { describe, expect, it } from "vitest";
import { diagnose, explainSyncError, type HelpFacts } from "./diagnose";

const NOW = new Date("2026-12-22T12:00:00Z");
const healthyAccount = { id: "a1", emailAddress: "me@example.com", provider: "GOOGLE" as const, status: "ACTIVE" as const, lastSyncAt: new Date(NOW.getTime() - 60_000), lastError: null };

function facts(overrides: Partial<HelpFacts> = {}): HelpFacts {
  return {
    now: NOW,
    accounts: [healthyAccount],
    shadowMode: false,
    autoEmptyTrash: false,
    quarantined: 0,
    criticalFindings: 0,
    backupAgeHours: 2,
    unclassified: 0,
    ...overrides,
  };
}

describe("diagnose", () => {
  it("says everything is fine when nothing needs attention", () => {
    expect(diagnose(facts()).map((c) => c.id)).toEqual(["all-good"]);
  });

  it("puts an account that must be reconnected first, with a way to fix it", () => {
    const checks = diagnose(facts({ accounts: [{ ...healthyAccount, status: "NEEDS_RECONSENT" }], quarantined: 3 }));
    expect(checks[0]).toMatchObject({ level: "error", href: "/accounts" });
    expect(checks[0].detail).toContain("me@example.com");
  });

  it("flags a sync that has not happened for a while", () => {
    const stale = new Date(NOW.getTime() - 3 * 60 * 60 * 1000);
    const checks = diagnose(facts({ accounts: [{ ...healthyAccount, lastSyncAt: stale }] }));
    expect(checks.find((c) => c.id === "stale-sync")).toMatchObject({ level: "warn", title: expect.stringContaining("3 h") });
  });

  it("flags a box that was never synced", () => {
    const checks = diagnose(facts({ accounts: [{ ...healthyAccount, lastSyncAt: null }] }));
    expect(checks.some((c) => c.id === "stale-sync")).toBe(true);
  });

  it("warns when there is no backup, and when the last one is old", () => {
    expect(diagnose(facts({ backupAgeHours: null })).some((c) => c.id === "no-backup")).toBe(true);
    expect(diagnose(facts({ backupAgeHours: 50 })).some((c) => c.id === "old-backup")).toBe(true);
    expect(diagnose(facts({ backupAgeHours: 20 })).some((c) => c.level === "warn")).toBe(false);
  });

  it("explains observation mode and the automatic trash setting without alarming", () => {
    const checks = diagnose(facts({ shadowMode: true, autoEmptyTrash: true }));
    expect(checks.find((c) => c.id === "shadow-mode")?.level).toBe("info");
    expect(checks.find((c) => c.id === "auto-empty-trash")?.level).toBe("info");
    expect(checks.some((c) => c.level === "warn" || c.level === "error")).toBe(false);
  });

  it("orders checks from most to least urgent", () => {
    const checks = diagnose(
      facts({
        accounts: [{ ...healthyAccount, status: "ERROR", lastError: "fetch failed" }],
        criticalFindings: 1,
        quarantined: 4,
        shadowMode: true,
      }),
    );
    const levels = checks.map((c) => c.level);
    expect(levels).toEqual([...levels].sort((a, b) => ["error", "warn", "info", "ok"].indexOf(a) - ["error", "warn", "info", "ok"].indexOf(b)));
    expect(checks[0].level).toBe("error");
  });
});

describe("grouping and causes", () => {
  it("says once that every box is behind, instead of once per box", () => {
    const stale = new Date(NOW.getTime() - 2 * 60 * 60 * 1000);
    const accounts = ["a1", "a2", "a3"].map((id) => ({ ...healthyAccount, id, lastSyncAt: stale }));
    const checks = diagnose(facts({ accounts })).filter((c) => c.level === "warn");
    expect(checks).toHaveLength(1);
    expect(checks[0].detail).toContain("Toutes les boîtes");
  });

  it("invites a new install to connect a mailbox", () => {
    expect(diagnose(facts({ accounts: [] }))[0].id).toBe("no-account");
  });

  it.each([
    ["fetch failed", "connexion"],
    ["Rafraîchissement du token Microsoft échoué (401)", "secret client"],
    ["Requête Gmail échouée: /messages (403)", "limite"],
    ["Requête Graph échouée (503)", "Panne passagère"],
    [null, "Cause inconnue"],
  ])("explains « %s »", (error, expected) => {
    expect(explainSyncError(error)).toContain(expected);
  });
});
