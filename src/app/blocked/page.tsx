import { Ban, Search } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { BlockedSendersList } from "@/components/blocked/BlockedSendersList";
import { listBlockedSenders, toClientPolicies } from "@/lib/queries/blocked-senders";
import { single, type RawSearchParams } from "@/lib/queries/inbox-url";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<RawSearchParams>;
};

export default async function BlockedPage({ searchParams }: Props) {
  const params = await searchParams;
  const cursor = single(params.cursor);
  const q = single(params.q);
  const { policies, nextCursor } = await listBlockedSenders(cursor, q);
  const hasSearch = Boolean(q?.trim());

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border-subtle px-4 py-3 sm:px-6">
        <h1 className="text-[14px] font-semibold tracking-tight text-text-primary">Bloqués</h1>
        {(policies.length > 0 || hasSearch) && (
          <form action="/blocked" className="flex w-full items-center sm:ml-auto sm:w-auto">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-tertiary" strokeWidth={1.75} />
              <input
                type="search"
                name="q"
                defaultValue={q ?? ""}
                placeholder="Rechercher une adresse ou un domaine…"
                className="h-8 w-full rounded-md sm:w-72 border border-border-default bg-surface-1 pl-8 pr-3 text-[12.5px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
          </form>
        )}
      </header>

      {policies.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6">
          {hasSearch ? (
            <EmptyState
              icon={Search}
              title="Aucun résultat"
              description={`Aucun expéditeur bloqué ne correspond à « ${q?.trim()} ».`}
            />
          ) : (
            <EmptyState
              icon={Ban}
              title="Aucun expéditeur bloqué"
              description="Les adresses et domaines que tu bloques depuis la boîte unifiée ou la quarantaine apparaissent ici, avec une option pour les débloquer."
            />
          )}
        </div>
      ) : (
        <BlockedSendersList initialPolicies={toClientPolicies(policies)} initialNextCursor={nextCursor} query={q} />
      )}
    </div>
  );
}
