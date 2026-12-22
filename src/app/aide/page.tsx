import { HelpAssistant } from "@/components/help/HelpAssistant";
import { HelpChecks } from "@/components/help/HelpChecks";
import { diagnose } from "@/lib/help/diagnose";
import { loadHelpFacts } from "@/lib/help/load-facts";
import { TOPICS } from "@/lib/help/topics";

export const dynamic = "force-dynamic";

export const metadata = { title: "Aide · MailGuard" };

const sectionTitle = "text-[11px] font-semibold uppercase tracking-wider text-text-tertiary";

export default async function AidePage() {
  const checks = diagnose(await loadHelpFacts());

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <header className="flex h-14 shrink-0 items-center border-b border-border-subtle px-4 sm:px-6">
        <h1 className="text-[14px] font-semibold tracking-tight text-text-primary">Aide</h1>
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 p-4 sm:p-6">
        <section aria-labelledby="state-title" className="flex flex-col gap-2">
          <h2 id="state-title" className={sectionTitle}>
            État en ce moment
          </h2>
          <HelpChecks checks={checks} />
        </section>

        <section aria-labelledby="ask-title" className="flex flex-col gap-3">
          <h2 id="ask-title" className={sectionTitle}>
            Quel est le problème ?
          </h2>
          <HelpAssistant starters={TOPICS.map((topic) => topic.question)} />
          <p className="text-[12px] text-text-tertiary">Les réponses sont préparées et vérifiées sur ce PC. Ta question n&apos;est envoyée nulle part.</p>
        </section>
      </div>
    </div>
  );
}
