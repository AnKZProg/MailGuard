import { Archive } from "lucide-react";
import { db } from "@/lib/db";
import { EmptyState } from "@/components/ui/EmptyState";
import { QuarantineRow } from "@/components/quarantine/QuarantineRow";
import { QuarantineBulkActions } from "@/components/quarantine/QuarantineBulkActions";
import Link from "next/link";
import { connection } from "next/server";
import { single, type RawSearchParams } from "@/lib/queries/inbox-url";

const PAGE_SIZE = 50;

// Quarantine shows the same mails the purge job will act on — keep the count live, not from a cached build.
async function requestTime(): Promise<number> {
  await connection();
  return Date.now();
}

const ACTIVE = { restoredAt: null, purgedAt: null };

// Reads live quarantine state on every request — nothing here is safe to bake into
// a static build-time snapshot the way Next would otherwise try to.
export const dynamic = "force-dynamic";

export default async function QuarantinePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const now = await requestTime();
  const total = await db.quarantineItem.count({ where: ACTIVE });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const requested = Number.parseInt(single((await searchParams).page) ?? "1", 10) || 1;
  const page = Math.min(Math.max(1, requested), pageCount);
  const items = await db.quarantineItem.findMany({
    where: ACTIVE,
    include: { message: { include: { account: { select: { emailAddress: true } } } } },
    // Newest first: a mail wrongly set aside is almost always a recent one.
    orderBy: [{ quarantinedAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border-subtle px-4 py-3 sm:px-6">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[14px] font-semibold tracking-tight text-text-primary">Quarantaine</h1>
          <span className="text-[12px] tabular-nums text-text-tertiary">
            {total} mail{total > 1 ? "s" : ""}
          </span>
        </div>
        <QuarantineBulkActions itemCount={total} />
      </header>

      <p className="border-b border-border-subtle bg-surface-1 px-4 py-2 sm:px-6 text-[12px] text-text-tertiary">
        Ces mails sont dans la corbeille de ta boîte. MailGuard ne les efface jamais tant qu&apos;ils sont ici, mais Gmail et Outlook vident leur corbeille au bout d&apos;un moment.
      </p>

      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <EmptyState
            icon={Archive}
            title="Rien en quarantaine"
            description="Les mails suspects mis de côté par le moteur de tri apparaîtront ici, avec le temps qu'il leur reste dans cette liste."
          />
        </div>
      ) : (
        <div className="flex flex-col">
          {items.map((item) => (
            <QuarantineRow key={item.id} item={item} now={now} />
          ))}
          {pageCount > 1 && (
            <nav aria-label="Pages de la quarantaine" className="flex items-center justify-center gap-4 py-4 text-[12.5px] text-text-secondary">
              {page > 1 && <PageLink page={page - 1} label="Précédent" />}
              <span className="tabular-nums">
                Page {page} sur {pageCount}
              </span>
              {page < pageCount && <PageLink page={page + 1} label="Suivant" />}
            </nav>
          )}
        </div>
      )}
    </div>
  );
}

function PageLink({ page, label }: { page: number; label: string }) {
  return (
    <Link href={`/quarantine?page=${page}`} className="rounded-md border border-border-default px-3 py-1.5 font-medium text-text-primary hover:bg-surface-2">
      {label}
    </Link>
  );
}
