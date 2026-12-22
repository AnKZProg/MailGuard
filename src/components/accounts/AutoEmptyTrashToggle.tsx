import { Trash2 } from "lucide-react";
import { toggleAutoEmptyTrash } from "@/app/accounts/actions";

/** Irreversible, so off by default: the only thing MailGuard does that deletes mail for good. */
export function AutoEmptyTrashToggle({ enabled }: { enabled: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle bg-surface-1 px-4 py-3">
      <div className="flex items-start gap-2.5">
        <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-text-tertiary" strokeWidth={1.5} />
        <div>
          <p className="text-[13px] font-medium text-text-primary">Vider la corbeille Outlook automatiquement</p>
          <p className="text-[12px] text-text-secondary">
            {enabled
              ? "Les mails supprimés dans Outlook sont effacés définitivement à chaque synchro. Les mails en quarantaine ne sont jamais touchés. Sans effet en mode observation."
              : "Désactivé : les mails supprimés restent dans Éléments supprimés d'Outlook, à toi de les vider."}
          </p>
        </div>
      </div>
      <form action={toggleAutoEmptyTrash}>
        <input type="hidden" name="enabled" value={String(!enabled)} />
        <button
          type="submit"
          className="shrink-0 rounded-md border border-border-default px-3 py-1.5 text-[12px] font-medium text-text-primary hover:bg-surface-2"
        >
          {enabled ? "Désactiver" : "Activer"}
        </button>
      </form>
    </div>
  );
}
