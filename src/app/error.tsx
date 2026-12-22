"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div role="alert" className="flex max-w-sm flex-col items-center gap-3 text-center">
        <AlertTriangle className="h-6 w-6 text-verdict-newsletter" strokeWidth={1.5} aria-hidden />
        <h1 className="text-[14px] font-semibold text-text-primary">Cette action n&apos;a pas abouti</h1>
        <p className="text-[13px] leading-relaxed text-text-secondary">
          Souvent, Gmail ou Outlook n&apos;a pas répondu à temps. Réessaie. Si cela revient, l&apos;aide vérifie ce qui ne va pas.
        </p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex h-8 items-center rounded-md bg-accent px-3.5 text-[13px] font-medium text-accent-contrast transition-colors hover:bg-accent-strong"
          >
            Réessayer
          </button>
          <Link
            href="/aide"
            className="inline-flex h-8 items-center rounded-md border border-border-default px-3.5 text-[13px] font-medium text-text-primary transition-colors hover:bg-surface-2"
          >
            Ouvrir l&apos;aide
          </Link>
        </div>
      </div>
    </div>
  );
}
