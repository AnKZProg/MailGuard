"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { restoreNow } from "@/app/actions/message-actions";
import { cn } from "@/lib/cn";

export function RestoreButton({ messageId, subject }: { messageId: string; subject: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      try {
        const result = await restoreNow(messageId);
        if (result.ok) toast.success("Mail restauré", { description: subject });
        else toast.error(result.message);
      } catch {
        toast.error("Restauration impossible pour l'instant, réessaie dans un instant.");
      }
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      className="flex h-7 items-center gap-1.5 rounded-md border border-border-default bg-surface-0 px-2.5 text-[12px] font-medium text-text-primary transition-colors hover:bg-surface-2 disabled:opacity-60"
    >
      <RotateCcw className={cn("h-3.5 w-3.5", isPending && "animate-spin")} strokeWidth={1.75} aria-hidden />
      Restaurer
    </button>
  );
}
