// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const askHelp = vi.fn();
vi.mock("@/app/aide/actions", () => ({ askHelp: (question: string) => askHelp(question) }));
vi.mock("@/app/accounts/backup-actions", () => ({ backupNowAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { HelpAssistant } from "./HelpAssistant";

const ANSWER = {
  title: "Un mail important a disparu",
  text: "Il est probablement en quarantaine.",
  steps: ["Clique sur Restaurer."],
  links: [{ href: "/quarantine", label: "Ouvrir la quarantaine" }],
  checks: [],
  suggestions: ["Du spam passe encore"],
};

describe("HelpAssistant", () => {
  beforeEach(() => {
    askHelp.mockReset();
    askHelp.mockResolvedValue(ANSWER);
  });

  it("answers a typed question with steps, a link and follow-ups", async () => {
    render(<HelpAssistant starters={["Départ"]} />);
    await userEvent.type(screen.getByRole("textbox", { name: "Ta question" }), "  mail perdu {Enter}");
    expect(askHelp).toHaveBeenCalledWith("mail perdu");
    expect(await screen.findByText("Clique sur Restaurer.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ouvrir la quarantaine" }).getAttribute("href")).toBe("/quarantine");
    expect(screen.getByRole("button", { name: "Du spam passe encore" })).toBeTruthy();
  });

  it("asks a suggested question in one click", async () => {
    render(<HelpAssistant starters={["Départ"]} />);
    await userEvent.click(screen.getByRole("button", { name: "Départ" }));
    expect(askHelp).toHaveBeenCalledWith("Départ");
  });

  it("says so when the server doesn't answer", async () => {
    askHelp.mockRejectedValue(new Error("réseau"));
    render(<HelpAssistant starters={["Départ"]} />);
    await userEvent.click(screen.getByRole("button", { name: "Départ" }));
    expect(await screen.findByText("Je n'ai pas pu vérifier")).toBeTruthy();
  });
});
