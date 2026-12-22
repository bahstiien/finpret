import { expect, test } from "@playwright/test";
import { dbConfigured, signInFromLoginPage, uniqueEmail } from "./helpers/auth";
import { completeOnboarding } from "./helpers/onboarding";

// Tunnel « nouvelle semaine » : repas, garde-manger, revue du menu avec ajout d'une recette.
test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");
test.skip(({ isMobile }) => isMobile, "parcours joué sur le projet desktop");

test("tunnel : repas, garde-manger, menu proposé, ajout d'une recette", async ({ page }) => {
  test.setTimeout(120_000);
  const toast = page.getByTestId("toast");
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("tunnel"));
  await completeOnboarding(page, "Tunnel");

  // L'onglet Stock a disparu : /stock mène au tunnel.
  await page.goto("/stock");
  await expect(page).toHaveURL(/\/semaine\/nouvelle/);

  // Écran 1 : le mardi soir est décoché, le mercredi midi se cuisine le jour même.
  await expect(page.getByRole("heading", { name: "Quels repas prévoir ?" })).toBeVisible();
  await page.getByRole("button", { name: "mardi soir", exact: true }).click();
  await page.getByTestId("wiz-3-lunch").getByRole("button", { name: "Cuisiné le jour même" }).click();
  // Convives repliés par défaut : « Modifier » ouvre les compteurs du repas.
  await page
    .getByRole("button", { name: /^Modifier les convives : / })
    .first()
    .click();
  await expect(page.getByRole("button", { name: /Adultes : plus$/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Suivant" }).click();
  // Le focus passe au titre de l'étape.
  await expect(page.getByRole("heading", { name: "Qu'as-tu à finir ?" })).toBeFocused();

  // Écran 2 : un ingrédient au garde-manger.
  await expect(page.getByRole("heading", { name: "Qu'as-tu à finir ?" })).toBeVisible();
  await page.getByLabel("Ajouter un ingrédient").fill("riz");
  await page.getByRole("button", { name: /^\+ / }).first().click();
  await expect(page.getByTestId("pantry").getByRole("listitem")).toHaveCount(1, { timeout: 15_000 });
  await page.getByTestId("wizard-go").click();

  // Écran 3 : revue du menu, sans le repas décoché.
  await expect(page).toHaveURL(/\/semaine\?vue=organiser/);
  // Nouveau foyer : « Ta première semaine » est la seule progression, la revue ne compte pas ses propres étapes.
  await expect(page.getByTestId("checklist")).toBeVisible();
  await expect(page.getByTestId("menu-review")).not.toContainText("Étape 3 sur 3");

  // Supprimer un plat, puis en remplacer un autre par n'importe quelle recette : les courses suivent.
  const removable = page.getByTestId("dishes").getByRole("button", { name: /^Supprimer .* du menu$/ });
  const before = await removable.count();
  await removable.first().click();
  // Pas de confirmation : le plat part tout de suite, « Annuler » le remet.
  await expect(toast).toContainText("supprimé du menu");
  await expect(removable).toHaveCount(before - 1);
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(toast).toContainText("Repas remis");
  await expect(removable).toHaveCount(before);
  await removable.first().click();
  await expect(removable).toHaveCount(before - 1);
  await page
    .getByTestId("dishes")
    .getByRole("button", { name: /^Autre idée pour / })
    .first()
    .click();
  await page.getByRole("button", { name: "Toutes les recettes" }).click();
  await page.getByRole("dialog").getByRole("radio").first().check();
  await page.getByRole("button", { name: /à la place$/ }).click();
  await expect(toast).toContainText("remplacé par");

  // Ajouter une recette à la session : recherche, choix, repas.
  await page.getByTestId("add-recipe").click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("searchbox").fill("e");
  await sheet.getByRole("radio").first().check();
  await sheet.getByTestId("add-target").getByRole("radio").first().check();
  await sheet.getByRole("button", { name: /^Ajouter / }).click();
  await expect(toast).toContainText("prévu");
});

test("tunnel : un menu existe déjà, on le régénère sans rester bloqué", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("tunnel2"));
  await completeOnboarding(page, "Tunnel2");
  for (let i = 0; i < 2; i++) {
    await page.goto("/semaine/nouvelle");
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.getByTestId("wizard-go").click();
    await expect(page).toHaveURL(/\/semaine\?vue=organiser/, { timeout: 30_000 });
    await expect(page.getByTestId("menu-review")).toBeVisible();
  }
});

test("tunnel : clavier, focus et coupure réseau", async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("tunnel3"));
  await completeOnboarding(page, "Tunnel3");
  await page.goto("/semaine/nouvelle");

  // Ouvrir les convives place le focus sur leurs compteurs.
  const guests = page.getByRole("button", { name: /^Modifier les convives : lundi midi/ });
  await guests.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "lundi midi · Adultes : plus" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cuisiné le jour même : lundi midi" })).toBeVisible();
  await page.getByRole("button", { name: "Suivant" }).click();

  // « riz » propose le riz d'abord, et le champ garde le focus après l'ajout.
  const search = page.getByLabel("Ajouter un ingrédient");
  await search.fill("riz");
  await expect(page.getByRole("button", { name: /^\+ / }).first()).toHaveText(/^\+ riz/i);
  await page.getByRole("button", { name: /^\+ / }).first().click();
  await expect(page.getByTestId("pantry").getByRole("listitem")).toHaveCount(1, { timeout: 15_000 });
  await expect(search).toBeFocused();

  // Hors ligne : un message, le tunnel et la saisie restent en place, puis la génération aboutit.
  await context.setOffline(true);
  await page.getByTestId("wizard-go").click();
  await expect(page.getByText("Tes choix sont gardés")).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Retour" }).click();
  const slot = page.getByTestId("wiz-1-lunch");
  await expect(slot.getByRole("status").first()).toHaveText("3");
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByTestId("wizard-go").click();
  await expect(page.getByTestId("menu-review")).toBeVisible({ timeout: 30_000 });

  // Les flèches parcourent la liste des recettes sans que le focus saute au choix du repas.
  await page.getByTestId("add-recipe").click();
  const recipes = page.getByRole("dialog").locator("input[name=recipe]");
  await recipes.first().focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(recipes.nth(2)).toBeChecked();
  await expect(recipes.nth(2)).toBeFocused();
  await expect(page.getByTestId("add-target")).toBeInViewport();
});
