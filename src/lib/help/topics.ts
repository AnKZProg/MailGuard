import type { HelpAction } from "@/lib/help/diagnose";

export type HelpTopic = {
  id: string;
  question: string;
  /** Words a user would type, without accents. Matched loosely (plurals, typos). */
  keywords: string[];
  answer: string;
  steps?: string[];
  links?: { href: string; label: string }[];
  action?: HelpAction;
  /** Ids (or prefixes) of the live checks worth showing with this answer. */
  checks?: string[];
};

const QUARANTINE = { href: "/quarantine", label: "Ouvrir la quarantaine" };
const ACCOUNTS = { href: "/accounts", label: "Ouvrir Comptes" };
const SECURITY = { href: "/security", label: "Ouvrir Sécurité" };
const GOOGLE_ACCESS = { href: "https://myaccount.google.com/connections", label: "Accès accordés chez Google" };
const MICROSOFT_ACCESS = { href: "https://account.live.com/consent/Manage", label: "Accès accordés chez Microsoft" };

/** The big problems a user can run into. Written by hand: the assistant never invents an answer. */
export const TOPICS: HelpTopic[] = [
  {
    id: "lost-mail",
    question: "Un mail important a disparu",
    keywords: ["disparu", "perdu", "retrouver", "trouve", "introuvable", "important", "quarantaine", "restaurer", "recuperer", "legitime", "manque", "tort"],
    answer: "Il est probablement en quarantaine ou rangé ailleurs, pas effacé.",
    steps: [
      "Regarde dans la quarantaine et clique sur Restaurer.",
      "Sinon, cherche l'expéditeur dans la boîte unifiée : la recherche trouve aussi les mails rangés dans des dossiers.",
      "Sinon, regarde la corbeille de Gmail ou d'Outlook.",
      "Pour que l'expéditeur passe toujours, ouvre un de ses mails et clique sur Autoriser.",
    ],
    links: [QUARANTINE, { href: "/", label: "Ouvrir la boîte unifiée" }],
    checks: ["quarantine", "auto-empty-trash"],
  },
  {
    id: "restore-failed",
    question: "La restauration dit que le mail n'existe plus",
    keywords: ["restaurer", "restauration", "existe", "definitivement", "efface", "echec"],
    answer: "Le mail n'est plus nulle part dans la boîte : la corbeille a été vidée, par toi, par le fournisseur (30 jours) ou par l'ancien vidage automatique. MailGuard ne garde pas le contenu des mails, il ne peut donc pas le recréer.",
    steps: ["Pour Outlook, essaie vite « Récupérer les éléments supprimés » en haut du dossier Éléments supprimés.", "Sinon, demande à l'expéditeur de le renvoyer."],
    links: [{ href: "https://outlook.live.com/mail/0/deleteditems", label: "Corbeille Outlook" }],
    checks: ["auto-empty-trash"],
  },
  {
    id: "no-new-mail",
    question: "Les nouveaux mails n'arrivent pas",
    keywords: ["nouveau", "nouveaux", "arrive", "arrivent", "recois", "synchro", "synchronisation", "synchroniser", "bloque", "retard", "erreur", "marche", "fonctionne"],
    answer: "MailGuard relève toutes les boîtes toutes les 5 minutes, tant que le PC et Docker sont allumés.",
    steps: ["Lance une synchro maintenant.", "Si un compte demande une reconnexion, clique sur Reconnecter.", "Si tout échoue, vérifie ta connexion internet."],
    action: "sync",
    links: [ACCOUNTS],
    checks: ["reconnect", "error-", "stale-sync", "no-account"],
  },
  {
    id: "reconnect",
    question: "Un compte demande à être reconnecté",
    keywords: ["reconnecter", "reconnexion", "connexion", "connecter", "requise", "expire", "consentement", "autorisation", "refuse", "secret", "azure"],
    answer: "Google ou Microsoft a retiré l'accès, souvent après un changement de mot de passe. Reconnecter ne crée pas de doublon et ne perd rien.",
    steps: [
      "Page Comptes, bouton Reconnecter. Choisis la bonne adresse et coche toutes les autorisations.",
      "Si Google redemande tous les 7 jours : l'application est restée en mode Test dans Google Cloud, il faut la publier.",
      "Si tous les comptes Outlook échouent d'un coup : le secret client Azure a sans doute expiré. Crée-en un nouveau, mets-le dans .env.local et redémarre.",
    ],
    links: [ACCOUNTS],
    checks: ["reconnect", "error-"],
  },
  {
    id: "hacked",
    question: "Je pense que ma boîte mail est piratée",
    keywords: ["pirate", "piratage", "hack", "hacke", "compromis", "vole", "intrus", "transfert", "suspect", "securite", "connexion", "inconnue"],
    answer: "Agis dans cet ordre, depuis un appareil sûr.",
    steps: [
      "Change le mot de passe du compte, puis active la validation en deux étapes.",
      "Déconnecte tous les appareils depuis les réglages de sécurité du compte.",
      "Ouvre Sécurité ici : MailGuard y signale les transferts et réponses automatiques qu'un pirate laisse derrière lui. Supprime ceux que tu ne reconnais pas.",
      "Retire les applications inconnues qui ont accès au compte.",
      "Change aussi le mot de passe des comptes importants liés à cette adresse (banque, jeux, réseaux).",
    ],
    links: [SECURITY, { href: "https://myaccount.google.com/security", label: "Sécurité Google" }, { href: "https://account.microsoft.com/security", label: "Sécurité Microsoft" }],
    checks: ["security-findings"],
  },
  {
    id: "clicked-phishing",
    question: "J'ai cliqué sur un lien de phishing",
    keywords: ["clique", "lien", "phishing", "arnaque", "hameconnage", "mot", "passe", "carte", "bancaire", "piege", "faux", "ouvert", "piece", "jointe"],
    answer: "Ouvrir la page suffit rarement à causer un dégât. Ce qui compte, c'est ce que tu y as saisi ou téléchargé.",
    steps: [
      "Mot de passe saisi : change-le tout de suite, partout où tu l'utilises.",
      "Carte bancaire saisie : appelle ta banque pour faire opposition.",
      "Fichier ouvert : lance une analyse antivirus complète avant de te reconnecter à tes comptes.",
      "Dans MailGuard, corrige le verdict du mail en Phishing et bloque l'expéditeur.",
      "En France, 17Cyber t'aide gratuitement.",
    ],
    links: [{ href: "https://17cyber.gouv.fr", label: "17Cyber" }, SECURITY],
  },
  {
    id: "spam-passes",
    question: "Du spam passe encore",
    keywords: ["spam", "passe", "indesirable", "pub", "publicite", "trop", "encore", "bloquer", "filtrer", "trie", "rien"],
    answer: "MailGuard apprend de tes corrections.",
    steps: ["Ouvre le mail et corrige le verdict en Spam.", "Clique sur Bloquer pour écarter cet expéditeur pour de bon.", "Pour une boîte très polluée, la liste blanche ne laisse passer que les expéditeurs connus."],
    links: [{ href: "/blocked", label: "Voir les bloqués" }, ACCOUNTS],
    checks: ["shadow-mode", "unclassified"],
  },
  {
    id: "too-strict",
    question: "MailGuard bloque trop de mails",
    keywords: ["trop", "strict", "bloque", "faux", "positif", "legitime", "debloquer", "autoriser", "liste", "blanche"],
    answer: "Restaurer un mail lui apprend déjà qu'il s'est trompé.",
    steps: ["Restaure les mails légitimes.", "Ouvre-les et clique sur Autoriser.", "Vérifie que l'expéditeur n'est pas dans Bloqués et que la liste blanche n'est pas active sur cette boîte.", "Dans le doute, passe en mode observation : plus rien n'est déplacé."],
    links: [QUARANTINE, { href: "/blocked", label: "Voir les bloqués" }, ACCOUNTS],
    checks: ["quarantine"],
  },
  {
    id: "newsletters",
    question: "Où sont passées mes newsletters ?",
    keywords: ["newsletter", "newsletters", "lettre", "archive", "abonnement", "desabonner", "desabonnement", "desinscrire"],
    answer: "Elles sont archivées, pas supprimées : visibles dans l'onglet Newsletters, dans « Tous les messages » de Gmail et dans Archive d'Outlook.",
    steps: ["Pour en garder une dans la boîte, corrige son verdict en Légitime.", "« Tout désabonner » utilise le lien officiel de chaque newsletter. Certaines n'acceptent que par mail : fais-le alors à la main."],
    links: [{ href: "/?verdict=NEWSLETTER", label: "Voir les newsletters" }],
  },
  {
    id: "body-missing",
    question: "Le contenu d'un mail ne s'affiche pas",
    keywords: ["contenu", "affiche", "vide", "lire", "ouvrir", "charge", "image", "images", "texte"],
    answer: "Le texte est demandé à Google ou Microsoft au moment où tu ouvres le mail, il n'est pas stocké ici. S'il manque, c'est que la boîte est injoignable ou que le mail n'y est plus. Les images distantes sont bloquées exprès : elles servent à te pister.",
    steps: ["Réessaie dans une minute.", "Utilise « Ouvrir dans Gmail » ou « Ouvrir dans Outlook » en haut du mail."],
    checks: ["reconnect", "error-"],
  },
  {
    id: "trash",
    question: "Des mails sont supprimés définitivement",
    keywords: ["supprime", "supprimer", "definitivement", "corbeille", "vider", "vidage", "efface", "elements"],
    answer: "Une seule fonction efface pour de bon : le vidage automatique de la corbeille Outlook, désactivé par défaut. Il ne touche jamais un mail en quarantaine. Gmail vide sa corbeille lui-même après 30 jours.",
    links: [ACCOUNTS],
    checks: ["auto-empty-trash"],
  },
  {
    id: "backup",
    question: "Restaurer une sauvegarde ou changer de PC",
    keywords: ["sauvegarde", "sauvegarder", "backup", "restaurer", "ordinateur", "changer", "migrer", "base", "copie", "cle", "chiffrement"],
    answer: "Une copie est faite chaque jour dans data/backups, 7 sont gardées. Tes mails restent chez Google et Microsoft : la sauvegarde contient le tri, les réglages et les accès chiffrés.",
    steps: [
      "Garde ensemble une sauvegarde et ton fichier .env.local : sans la clé de chiffrement, il faut reconnecter chaque compte.",
      "Pour restaurer : arrête MailGuard, remplace mailguard.db par la copie, redémarre. Les commandes sont dans le README, partie Docker.",
    ],
    action: "backup",
    checks: ["no-backup", "old-backup"],
  },
  {
    id: "slow",
    question: "MailGuard est lent ou ne répond plus",
    keywords: ["lent", "lente", "rame", "bloque", "repond", "plante", "ouvre", "page", "docker", "demarrer", "redemarrer", "erreur"],
    answer: "Le plus souvent, le PC est très occupé (jeu, téléchargement, antivirus) ou Docker vient de démarrer.",
    steps: ["Attends une minute et recharge la page.", "Vérifie que Docker Desktop est lancé.", "Relance avec Lancer-MailGuard.bat : tes données ne risquent rien.", "Si ça continue, regarde le journal : docker compose logs --tail 50 mailguard."],
  },
  {
    id: "privacy",
    question: "Mes mails sont-ils envoyés quelque part ?",
    keywords: ["donnee", "donnees", "prive", "confidentialite", "envoye", "vie", "privee", "partage", "cloud", "ia"],
    answer: "Non. Tout reste sur ce PC. MailGuard ne parle qu'à Google et Microsoft, et au site d'un expéditeur quand tu demandes un désabonnement. Cet assistant ne contacte personne : ses réponses sont écrites d'avance.",
    links: [{ href: "/privacy", label: "Lire la confidentialité" }],
  },
  {
    id: "leave",
    question: "Déconnecter un compte ou arrêter MailGuard",
    keywords: ["deconnecter", "retirer", "enlever", "desinstaller", "arreter", "revoquer", "supprimer", "compte", "quitter"],
    answer: "Déconnecter un compte efface ses données ici, sans toucher à la boîte mail.",
    steps: ["Page Comptes, bouton Déconnecter.", "Retire ensuite l'accès chez le fournisseur."],
    links: [ACCOUNTS, GOOGLE_ACCESS, MICROSOFT_ACCESS],
  },
];
