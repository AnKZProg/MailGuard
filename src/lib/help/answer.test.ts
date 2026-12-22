import { describe, expect, it } from "vitest";
import { answerQuestion, rankTopics } from "./answer";
import type { HelpCheck } from "./diagnose";
import { TOPICS } from "./topics";

const reconnect: HelpCheck = { id: "reconnect", level: "error", title: "Un compte doit être reconnecté", detail: "" };
const quarantine: HelpCheck = { id: "quarantine", level: "info", title: "3 mails", detail: "" };

describe("rankTopics", () => {
  it.each([
    ["j'ai perdu un mail important", "lost-mail"],
    ["Je ne retrouve pas un mail de ma banque", "lost-mail"],
    ["je reçois plus rien", "no-new-mail"],
    ["la syncronisation marche pas", "no-new-mail"],
    ["outlook me demande de me reconnecter", "reconnect"],
    ["on m'a piraté mon compte !!", "hacked"],
    ["j'ai cliqué sur un lien bizarre", "clicked-phishing"],
    ["j'ai donné ma carte bancaire à un faux site", "clicked-phishing"],
    ["trop de spam", "spam-passes"],
    ["où sont mes newsletters", "newsletters"],
    ["comment changer d'ordinateur", "backup"],
    ["c'est super lent", "slow"],
    ["le contenu du mail est vide", "body-missing"],
    ["mes données sont privées ?", "privacy"],
    ["désinstaller", "leave"],
  ])("« %s » → %s", (question, expected) => {
    expect(rankTopics(question)[0]?.id).toBe(expected);
  });

  it("answers every suggested question with its own topic", () => {
    for (const topic of TOPICS) expect(rankTopics(topic.question)[0].id).toBe(topic.id);
  });
});

describe("answerQuestion", () => {
  it("adds only the live state that concerns the question", () => {
    const answer = answerQuestion("les nouveaux mails n'arrivent pas", [reconnect, quarantine]);
    expect(answer.checks).toEqual([reconnect]);
    expect(answer.action).toBe("sync");
  });

  it("admits it doesn't know, and still reports current problems", () => {
    const answer = answerQuestion("quelle heure est-il à Tokyo", [reconnect, quarantine]);
    expect(answer.title).toMatch(/pas de réponse/);
    expect(answer.checks).toEqual([reconnect]);
    expect(answer.suggestions.length).toBeGreaterThan(0);
  });

  it("only links to pages of the app or to https sites", () => {
    for (const { href } of TOPICS.flatMap((t) => t.links ?? [])) expect(href).toMatch(/^(\/|https:\/\/)/);
  });
});
