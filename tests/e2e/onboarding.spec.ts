import { expect, test } from "@playwright/test";
import { dbConfigured, signInFromLoginPage, uniqueEmail } from "./helpers/auth";
import { fillHousehold, finishOnboarding } from "./helpers/onboarding";

// Joué aussi sur téléphone : c'est là que le champ manquant sortait de l'écran.
test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");

test("un champ manquant prend le focus, et les réponses survivent à un rechargement", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("reprise"));
  await fillHousehold(page, "Reprise");
  await page.getByRole("button", { name: "Enfants : plus" }).click();
  await page.getByLabel("Prénom (Enfant 1)").fill("Léo");

  // Date de naissance oubliée : l'écran et le focus vont dessus.
  await page.getByRole("button", { name: "Continuer" }).click();
  const birth = page.locator("#member-2-birth");
  await expect(birth).toBeFocused();
  await expect(birth).toBeInViewport();
  await birth.fill("2018-05-04");

  // Foyer, Envies : on recharge à l'étape Restrictions, avec une allergie déjà cochée.
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Arachides", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Arachides", exact: true })).toHaveAttribute("aria-pressed", "true");
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Retour" }).click();
  await expect(page.getByLabel("Prénom (Enfant 1)")).toHaveValue("Léo");

  // Validé : prénoms et allergies ne restent pas dans l'onglet.
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Continuer" }).click();
  await finishOnboarding(page);
  expect(await page.evaluate(() => sessionStorage.getItem("fp:onboarding"))).toBeNull();
});
