import { syncAllActiveAccounts } from "@/lib/sync/run-sync";
import { bootstrapLearnerOnce } from "@/lib/classify/learner/store";
import { backupNow } from "@/lib/backup/run-backup";
import { pruneSyncRuns } from "@/lib/maintenance/prune-sync-runs";

const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000;
const INITIAL_SYNC_DELAY_MS = 10 * 1000;

declare global {
  var __mailguardServerAutoSyncStarted: boolean | undefined;
}

let running = false;

/** A slow provider can make a sync outlast the interval: skip that tick rather than queue behind it. */
async function runSync(): Promise<void> {
  if (running) return;
  running = true;
  try {
    await syncAndMaintain();
  } finally {
    running = false;
  }
}

async function syncAndMaintain(): Promise<void> {
  const results = await syncAllActiveAccounts();
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed > 0) console.error(`[server-auto-sync] ${failed}/${results.length} compte(s) en échec`);
  // Same tick as the sync: the first run of each day leaves a snapshot, later runs find it and skip.
  await backupNow().catch((err) => console.error("[backup] sauvegarde quotidienne échouée", err));
  await pruneSyncRuns().catch((err) => console.error("[maintenance] nettoyage de l'historique de synchro échoué", err));
}

/**
 * Runs the periodic sync from the server process itself instead of relying
 * on the client-side AutoSync component's setInterval, which only fires
 * while a browser tab has the app open (and not until 5 minutes after that
 * tab was opened). Since MailGuard runs as a persistent local server
 * (Lancer-MailGuard.bat keeps `npm run start` running after the browser tab
 * closes), scheduling it here means new mail keeps getting classified and
 * quarantined/archived even when nobody is looking at the app.
 *
 * Guarded by a global flag because Next.js's instrumentation `register()`
 * can run more than once per process in some dev-mode reload scenarios —
 * without it, repeated calls would stack up duplicate intervals.
 */
export function startServerAutoSync(): void {
  if (globalThis.__mailguardServerAutoSyncStarted) return;
  globalThis.__mailguardServerAutoSyncStarted = true;

  setTimeout(() => {
    bootstrapLearnerOnce()
      .catch((err) => console.error("[learner] amorçage échoué, nouvel essai au prochain démarrage", err))
      .then(runSync)
      .catch((err) => console.error("[server-auto-sync] échec de la synchro initiale", err));
  }, INITIAL_SYNC_DELAY_MS);

  setInterval(() => {
    runSync().catch((err) => console.error("[server-auto-sync] échec de la synchro périodique", err));
  }, AUTO_SYNC_INTERVAL_MS);
}
