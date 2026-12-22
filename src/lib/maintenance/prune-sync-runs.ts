import { db } from "@/lib/db";

const KEEP_DAYS = 30;
/** Small batches: a first clean-up of a large history must not lock the database for seconds. */
const BATCH_SIZE = 5_000;

/**
 * One row per account per sync adds up to over a million a year for a dozen
 * boxes. Only recent runs matter for diagnosis, so older ones go.
 */
export async function pruneSyncRuns(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000);
  const old = await db.syncRun.findMany({
    where: { startedAt: { lt: cutoff } },
    select: { id: true },
    take: BATCH_SIZE,
  });
  if (old.length === 0) return 0;
  const { count } = await db.syncRun.deleteMany({ where: { id: { in: old.map((run) => run.id) } } });
  return count;
}
