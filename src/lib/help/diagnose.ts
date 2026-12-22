/**
 * The help assistant's checks: pure rules over facts read from the local
 * database. Nothing here calls a provider or a model, so it works offline and
 * never sends the user's data anywhere.
 */

export type CheckLevel = "ok" | "info" | "warn" | "error";

export type HelpCheck = {
  id: string;
  level: CheckLevel;
  title: string;
  detail: string;
  href?: string;
  hrefLabel?: string;
  /** Something the assistant can do right there instead of linking to a page. */
  action?: HelpAction;
};

export type HelpAction = "sync" | "backup";

export type AccountFact = {
  id: string;
  emailAddress: string;
  provider: "GOOGLE" | "MICROSOFT";
  status: "ACTIVE" | "NEEDS_RECONSENT" | "ERROR";
  lastSyncAt: Date | null;
  /** Message of the most recent failed sync, if any. */
  lastError: string | null;
};

export type HelpFacts = {
  now: Date;
  accounts: AccountFact[];
  shadowMode: boolean;
  autoEmptyTrash: boolean;
  quarantined: number;
  criticalFindings: number;
  /** Hours since the newest backup, or null when there is none. */
  backupAgeHours: number | null;
  /** Inbox messages still waiting for classification (a failed attempt is retried on each sync). */
  unclassified: number;
};

export const STALE_SYNC_MINUTES = 30;
export const STALE_BACKUP_HOURS = 36;

const LEVEL_ORDER: Record<CheckLevel, number> = { error: 0, warn: 1, info: 2, ok: 3 };
const MINUTE_MS = 60_000;

function elapsedLabel(minutes: number): string {
  return minutes >= 60 ? `${Math.round(minutes / 60)} h` : `${Math.round(minutes)} min`;
}

/** What a sync error means for the user, from the technical message kept in the sync history. */
export function explainSyncError(error: string | null): string {
  if (!error) return "Cause inconnue. MailGuard réessaie toutes les 5 minutes.";
  if (/fetch failed|timeout|aborted|ENOTFOUND|ECONN/i.test(error)) {
    return "La connexion a été coupée. Rien à faire si internet fonctionne : MailGuard réessaie toutes les 5 minutes.";
  }
  if (/Rafraîchissement du token/i.test(error)) {
    return "Google ou Microsoft refuse les identifiants de l'application. Si le secret client a expiré ou changé, mets le nouveau dans .env.local puis redémarre MailGuard.";
  }
  if (/\b(429|403)\b|quota|rate/i.test(error)) return "Le fournisseur limite les demandes pour l'instant. Cela passe tout seul.";
  if (/\b5\d\d\b/.test(error)) return "Panne passagère chez Google ou Microsoft. Cela passe tout seul.";
  if (/\b401\b/.test(error)) return "L'accès n'est plus reconnu : reconnecte le compte.";
  return "Erreur inhabituelle. Si elle dure plus d'une heure, reconnecte le compte.";
}

const names = (accounts: AccountFact[]): string => accounts.map((a) => a.emailAddress).join(", ");
const accountsLink = { href: "/accounts", hrefLabel: "Ouvrir Comptes" };

/** One check per problem, not per box: an internet cut would otherwise repeat the same line a dozen times. */
function accountChecks(accounts: AccountFact[], now: Date): HelpCheck[] {
  if (accounts.length === 0) {
    return [
      { id: "no-account", level: "warn", title: "Aucun compte connecté", detail: "Connecte une boîte Gmail ou Outlook pour commencer.", ...accountsLink },
    ];
  }
  const checks: HelpCheck[] = [];

  const toReconnect = accounts.filter((a) => a.status === "NEEDS_RECONSENT");
  if (toReconnect.length > 0) {
    checks.push({
      id: "reconnect",
      level: "error",
      title: toReconnect.length === 1 ? "Un compte doit être reconnecté" : `${toReconnect.length} comptes doivent être reconnectés`,
      detail: `${names(toReconnect)}. L'accès a été retiré ou a expiré (souvent après un changement de mot de passe). Ces mails ne sont plus triés en attendant.`,
      ...accountsLink,
      hrefLabel: "Reconnecter",
    });
  }

  const failing = Map.groupBy(
    accounts.filter((a) => a.status === "ERROR"),
    (a) => explainSyncError(a.lastError),
  );
  for (const [explanation, group] of failing) {
    checks.push({ id: `error-${group[0].id}`, level: "warn", title: "Synchronisation en erreur", detail: `${names(group)}. ${explanation}`, ...accountsLink });
  }

  const active = accounts.filter((a) => a.status === "ACTIVE");
  const ageInMinutes = (a: AccountFact) => (a.lastSyncAt ? (now.getTime() - a.lastSyncAt.getTime()) / MINUTE_MS : Infinity);
  const stale = active.filter((a) => ageInMinutes(a) > STALE_SYNC_MINUTES);
  if (stale.length > 0) {
    const oldest = Math.max(...stale.map(ageInMinutes));
    checks.push({
      id: "stale-sync",
      level: "warn",
      title: oldest === Infinity ? "Boîte jamais synchronisée" : `Pas de synchro depuis ${elapsedLabel(oldest)}`,
      detail: `${stale.length === accounts.length && accounts.length > 1 ? "Toutes les boîtes" : names(stale)}. Normal si le PC était éteint ou en veille. Sinon, lance une synchro.`,
      action: "sync",
    });
  }
  return checks;
}

/** Every check that applies to the current state, most urgent first. */
export function diagnose(facts: HelpFacts): HelpCheck[] {
  const checks: HelpCheck[] = accountChecks(facts.accounts, facts.now);

  if (facts.criticalFindings > 0) {
    checks.push({
      id: "security-findings",
      level: "error",
      title: "Un réglage de transfert suspect est à vérifier",
      detail: "Un mail peut être transféré vers une autre adresse. Si tu ne l'as pas configuré toi-même, change le mot de passe du compte.",
      href: "/security",
      hrefLabel: "Ouvrir Sécurité",
    });
  }

  if (facts.backupAgeHours === null) {
    checks.push({
      id: "no-backup",
      level: "warn",
      title: "Aucune sauvegarde de la base",
      detail: "Une copie est censée être faite chaque jour. Lance-en une maintenant.",
      action: "backup",
    });
  } else if (facts.backupAgeHours > STALE_BACKUP_HOURS) {
    checks.push({
      id: "old-backup",
      level: "warn",
      title: `Dernière sauvegarde il y a ${Math.round(facts.backupAgeHours)} h`,
      detail: "Les sauvegardes quotidiennes ne se font plus. Vérifie que le conteneur tourne.",
      action: "backup",
    });
  }

  if (facts.unclassified > 0) {
    checks.push({
      id: "unclassified",
      level: "info",
      title: `${facts.unclassified} mail(s) attendent un classement`,
      detail: "MailGuard réessaie à chaque synchro. Rien à faire, sauf si le nombre ne baisse jamais.",
    });
  }

  if (facts.shadowMode) {
    checks.push({
      id: "shadow-mode",
      level: "info",
      title: "Mode observation actif",
      detail: "MailGuard note les verdicts sans rien déplacer. Désactive-le quand les verdicts te conviennent.",
      href: "/accounts",
      hrefLabel: "Voir le mode observation",
    });
  }

  if (facts.quarantined > 0) {
    checks.push({
      id: "quarantine",
      level: "info",
      title: `${facts.quarantined} mail(s) en quarantaine`,
      detail: "Un mail légitime peut être restauré en un clic, tant que ta boîte n'a pas vidé sa corbeille.",
      href: "/quarantine",
      hrefLabel: "Ouvrir la quarantaine",
    });
  }

  if (facts.autoEmptyTrash) {
    checks.push({
      id: "auto-empty-trash",
      level: "info",
      title: "Vidage automatique de la corbeille Outlook activé",
      detail: "Les mails supprimés dans Outlook sont effacés définitivement. Les mails en quarantaine ne sont jamais touchés.",
      href: "/accounts",
      hrefLabel: "Voir les comptes",
    });
  }

  const problems = checks.some((check) => check.level === "error" || check.level === "warn");
  if (!problems) {
    checks.unshift({
      id: "all-good",
      level: "ok",
      title: "Tout est en ordre",
      detail: "Comptes synchronisés, sauvegarde récente, aucun réglage suspect.",
    });
  }
  return checks.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}
