import { expect, test } from "@playwright/test";

test("l'assistant répond à une question tapée et propose l'action", async ({ page }) => {
  await page.goto("/aide");
  await page.waitForLoadState("networkidle");
  await page.getByRole("textbox", { name: "Ta question" }).fill("j'ai perdu un mail important");
  await page.getByRole("button", { name: "Envoyer" }).click();
  const conversation = page.getByRole("list", { name: "Conversation" });
  await expect(conversation.getByText("Un mail important a disparu")).toBeVisible();
  await conversation.getByRole("link", { name: "Ouvrir la quarantaine" }).first().click();
  await expect(page).toHaveURL(/\/quarantine$/);
});

test("une adresse inconnue donne une page en français", async ({ page }) => {
  const response = await page.goto("/nimporte-quoi");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Page introuvable")).toBeVisible();
});

test("une restauration impossible l'explique au lieu de réussir en silence", async ({ page }) => {
  await page.goto("/quarantine");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Restaurer" }).click();
  await expect(page.getByText(/Restauration impossible/)).toBeVisible();
  await expect(page.getByText("ALERTE SYSTÈME : PROTECTION INACTIVE")).toBeVisible();
});

test("les actions d'un mail sont accessibles au clavier", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("option").filter({ hasText: "Réunion de jeudi" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Quarantaine (e)");
  await expect(page.locator(":focus")).toBeVisible();
});
