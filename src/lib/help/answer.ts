import { levenshteinDistance } from "@/lib/classify/levenshtein";
import type { HelpAction, HelpCheck } from "@/lib/help/diagnose";
import { TOPICS, type HelpTopic } from "@/lib/help/topics";

export type HelpAnswer = {
  title: string;
  text: string;
  steps: string[];
  links: { href: string; label: string }[];
  action?: HelpAction;
  /** Live state relevant to the question: what makes the answer about *this* install. */
  checks: HelpCheck[];
  /** Other questions to offer next. */
  suggestions: string[];
};

const STOPWORDS = new Set(
  "a ai alors au aux avec ca ce ces cette comment dans de des du elle en est et etre fait faire faut il ils j je l la le les leur ma mail mailguard mails mes moi mon ne nos notre on ou par pas pour pourquoi qu que quel quelle qui quoi sa se ses si sont sur ta te tes toi ton tout tous toute tu un une vos votre y suis peux dois veux plus".split(" "),
);
/** Words found in any question: they break a tie, but never pick the topic by themselves. */
const GENERIC = new Set(["compte", "comptes", "boite", "boites", "page"]);
const MIN_PREFIX = 4;
const TYPO_MIN_LENGTH = 6;
const SUGGESTION_COUNT = 3;

export function tokenize(text: string): string[] {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return plain.split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !STOPWORDS.has(word));
}

function closeness(word: string, keyword: string): number {
  if (word === keyword) return 3;
  const [short, long] = word.length < keyword.length ? [word, keyword] : [keyword, word];
  if (short.length >= MIN_PREFIX && long.startsWith(short)) return 2;
  if (short.length >= TYPO_MIN_LENGTH && levenshteinDistance(word, keyword) === 1) return 2;
  return 0;
}

function score(words: string[], topic: HelpTopic): number {
  const titleWords = tokenize(topic.question);
  return words.reduce((sum, word) => {
    const best = Math.max(0, ...topic.keywords.map((k) => closeness(word, k)), ...titleWords.map((t) => closeness(word, t) + (t === word ? 1 : 0)));
    return sum + (GENERIC.has(word) ? Math.min(best, 1) : best);
  }, 0);
}

export function rankTopics(question: string): HelpTopic[] {
  const words = [...new Set(tokenize(question))];
  return TOPICS.map((topic) => ({ topic, points: score(words, topic) }))
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points)
    .map(({ topic }) => topic);
}

const isProblem = (check: HelpCheck) => check.level === "error" || check.level === "warn";

/** Picks the written answer that fits best and completes it with the current state. Unknown question → says so, never guesses. */
export function answerQuestion(question: string, checks: HelpCheck[]): HelpAnswer {
  const [best, ...others] = rankTopics(question);
  if (!best) {
    const problems = checks.filter(isProblem);
    return {
      title: "Je n'ai pas de réponse toute prête à ça",
      text: problems.length > 0 ? "Voici en tout cas ce qui ne va pas en ce moment." : "Tout fonctionne normalement de mon côté. Essaie avec d'autres mots, ou choisis un sujet.",
      steps: [],
      links: [],
      checks: problems,
      suggestions: TOPICS.slice(0, SUGGESTION_COUNT).map((t) => t.question),
    };
  }
  return {
    title: best.question,
    text: best.answer,
    steps: best.steps ?? [],
    links: best.links ?? [],
    action: best.action,
    checks: checks.filter((check) => best.checks?.some((id) => check.id === id || (id.endsWith("-") && check.id.startsWith(id)))),
    suggestions: others.slice(0, SUGGESTION_COUNT).map((t) => t.question),
  };
}
