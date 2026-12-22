"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ArrowUp, ExternalLink } from "lucide-react";
import { askHelp } from "@/app/aide/actions";
import type { HelpAnswer } from "@/lib/help/answer";
import { HelpActionButton } from "./HelpActionButton";
import { HelpChecks } from "./HelpChecks";

type Exchange = { id: number; question: string; answer: HelpAnswer | null };

const FAILED: HelpAnswer = {
  title: "Je n'ai pas pu vérifier",
  text: "MailGuard ne répond pas. Recharge la page, ou relance Lancer-MailGuard.bat.",
  steps: [],
  links: [],
  checks: [],
  suggestions: [],
};

export function HelpAssistant({ starters }: { starters: string[] }) {
  const [thread, setThread] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState("");
  const [isPending, startTransition] = useTransition();
  const lastRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    lastRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [thread]);

  function ask(raw: string) {
    const question = raw.trim();
    if (!question || isPending) return;
    const id = thread.length;
    setDraft("");
    setThread((current) => [...current, { id, question, answer: null }]);
    startTransition(async () => {
      const answer = await askHelp(question).catch(() => FAILED);
      setThread((current) => current.map((exchange) => (exchange.id === id ? { ...exchange, answer } : exchange)));
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    ask(draft);
  }

  const suggestions = thread.at(-1)?.answer?.suggestions ?? (thread.length === 0 ? starters : []);

  return (
    <div className="flex flex-col gap-4">
      {thread.length > 0 && (
        <ol aria-live="polite" aria-label="Conversation" className="flex flex-col gap-5">
          {thread.map(({ id, question, answer }, index) => (
            <li key={id} ref={index === thread.length - 1 ? lastRef : undefined} className="flex flex-col gap-2.5">
              <p className="ml-auto max-w-[85%] break-words rounded-lg bg-accent-soft px-3.5 py-2 text-[13px] text-text-primary">{question}</p>
              {answer ? <Answer answer={answer} /> : <p className="text-[13px] text-text-tertiary">Je vérifie…</p>}
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={200}
          aria-label="Ta question"
          placeholder="Décris ton problème, par exemple : un mail a disparu"
          className="h-10 min-w-0 flex-1 rounded-md border border-border-default bg-surface-1 px-3.5 text-[13px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-1 focus:ring-accent"
        />
        <button
          type="submit"
          disabled={isPending || !draft.trim()}
          aria-label="Envoyer"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-contrast transition-colors hover:bg-accent-strong disabled:opacity-50"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
      </form>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => ask(suggestion)}
              disabled={isPending}
              className="rounded-full border border-border-default px-3 py-1.5 text-left text-[12.5px] text-text-secondary transition-colors hover:bg-surface-2 hover:text-text-primary disabled:opacity-60"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Answer({ answer }: { answer: HelpAnswer }) {
  return (
    <div className="flex max-w-[95%] flex-col gap-2.5 text-[13px] leading-relaxed text-text-secondary">
      <p className="font-semibold text-text-primary">{answer.title}</p>
      <p>{answer.text}</p>
      {answer.checks.length > 0 && <HelpChecks checks={answer.checks} />}
      {answer.steps.length > 0 && (
        <ol className="list-decimal space-y-1 pl-5">
          {answer.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {(answer.links.length > 0 || answer.action) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {answer.links.map(({ href, label }) => (
            <HelpLink key={href} href={href} label={label} />
          ))}
          {answer.action && !answer.checks.some((check) => check.action === answer.action) && <HelpActionButton action={answer.action} />}
        </div>
      )}
    </div>
  );
}

function HelpLink({ href, label }: { href: string; label: string }) {
  const className = "inline-flex items-center gap-1 font-medium text-accent-strong hover:underline";
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className}>
        {label}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {label}
      <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden />
    </a>
  );
}
