import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { CheckLevel, HelpCheck } from "@/lib/help/diagnose";
import { HelpActionButton } from "./HelpActionButton";

const LEVEL_STYLE: Record<CheckLevel, { icon: LucideIcon; box: string; iconClass: string }> = {
  error: { icon: AlertTriangle, box: "border-verdict-phishing/30 bg-verdict-phishing-soft", iconClass: "text-verdict-phishing" },
  warn: { icon: AlertTriangle, box: "border-verdict-newsletter/30 bg-verdict-newsletter-soft", iconClass: "text-verdict-newsletter" },
  info: { icon: Info, box: "border-border-subtle bg-surface-1", iconClass: "text-text-tertiary" },
  ok: { icon: CheckCircle2, box: "border-verdict-legitimate/25 bg-verdict-legitimate-soft", iconClass: "text-verdict-legitimate" },
};

export function HelpChecks({ checks }: { checks: HelpCheck[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {checks.map((check) => {
        const { icon: Icon, box, iconClass } = LEVEL_STYLE[check.level];
        return (
          <li key={check.id} className={cn("flex items-start gap-3 rounded-lg border px-4 py-3", box)}>
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", iconClass)} strokeWidth={1.75} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-text-primary">{check.title}</p>
              <p className="mt-0.5 break-words text-[12.5px] leading-relaxed text-text-secondary">{check.detail}</p>
              {check.href && check.hrefLabel && (
                <Link href={check.href} className="mt-1.5 inline-block text-[12.5px] font-medium text-accent-strong hover:underline">
                  {check.hrefLabel}
                </Link>
              )}
              {check.action && <HelpActionButton action={check.action} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
