"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { DatabaseBackup, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { backupNowAction } from "@/app/accounts/backup-actions";
import { cn } from "@/lib/cn";
import type { HelpAction } from "@/lib/help/diagnose";

async function syncNow(): Promise<string> {
  const response = await fetch("/api/sync", { method: "POST" });
  if (!response.ok) throw new Error("sync_failed");
  const { synced, failed } = (await response.json()) as { synced: number; failed: number };
  if (synced === 0 && failed > 0) throw new Error("sync_failed");
  return `${synced} compte(s) synchronisé(s)${failed ? `, ${failed} en échec` : ""}`;
}

async function backup(): Promise<string> {
  const { ok } = await backupNowAction();
  if (!ok) throw new Error("backup_failed");
  return "Sauvegarde faite";
}

const ACTIONS = {
  sync: { label: "Synchroniser maintenant", icon: RefreshCw, run: syncNow, error: "La synchronisation a échoué." },
  backup: { label: "Sauvegarder maintenant", icon: DatabaseBackup, run: backup, error: "La sauvegarde a échoué, rien n'a été modifié." },
};

export function HelpActionButton({ action }: { action: HelpAction }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { label, icon: Icon, run, error } = ACTIONS[action];

  function handleClick() {
    startTransition(async () => {
      try {
        toast.success(await run());
      } catch {
        toast.error(error);
      }
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-md border border-border-default bg-surface-0 px-3 text-[12.5px] font-medium text-text-primary transition-colors hover:bg-surface-2 disabled:opacity-60"
    >
      <Icon className={cn("h-3.5 w-3.5", isPending && "animate-spin")} strokeWidth={1.75} aria-hidden />
      {isPending ? "En cours…" : label}
    </button>
  );
}
