import { db } from "@/lib/db";
import { currentBackupStatus } from "@/lib/backup/run-backup";
import { getAutoEmptyTrashPreference, isShadowModeEnabled } from "@/lib/settings/app-settings";
import type { AccountFact, HelpFacts } from "@/lib/help/diagnose";

const HOUR_MS = 60 * 60 * 1000;

async function lastFailure(accountId: string): Promise<string | null> {
  const run = await db.syncRun.findFirst({
    where: { accountId, error: { not: null } },
    orderBy: { startedAt: "desc" },
    select: { error: true },
  });
  return run?.error ?? null;
}

/** Reads the state the help checks need, in a handful of indexed queries. */
export async function loadHelpFacts(now: Date = new Date()): Promise<HelpFacts> {
  const [rows, shadowMode, autoEmptyTrash, quarantined, criticalFindings, backup, unclassified] = await Promise.all([
    db.account.findMany({
      select: { id: true, emailAddress: true, provider: true, status: true, lastSyncAt: true },
      orderBy: { createdAt: "asc" },
    }),
    isShadowModeEnabled(),
    getAutoEmptyTrashPreference(),
    db.quarantineItem.count({ where: { restoredAt: null, purgedAt: null } }),
    db.securityFinding.count({ where: { resolvedAt: null, severity: "CRITICAL", acknowledgedAt: null } }),
    currentBackupStatus(),
    db.message.count({ where: { classifiedAt: null, state: "INBOX" } }),
  ]);

  const accounts: AccountFact[] = await Promise.all(
    rows.map(async (row) => ({ ...row, lastError: row.status === "ACTIVE" ? null : await lastFailure(row.id) })),
  );

  return {
    now,
    accounts,
    shadowMode,
    autoEmptyTrash,
    quarantined,
    criticalFindings,
    backupAgeHours: backup.latest ? (now.getTime() - backup.latest.at.getTime()) / HOUR_MS : null,
    unclassified,
  };
}
