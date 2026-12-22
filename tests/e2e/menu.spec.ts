import { expect, test } from "@playwright/test";
import { dbConfigured, signInFromLoginPage, uniqueEmail } from "./helpers/auth";
import { completeOnboarding } from "./helpers/onboarding";

// Jalon M5 (§8.1, §8.7) : Générer, Changer, Déplacer, Retirer, Convives et Week-end.
test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");
test.describe.configure({ mode: "parallel" });

test("écran Menu : générer, changer, retirer, déplacer, convives, week-end", async ({ page, isMobile }) => {
  test.skip(isMobile, "parcours joué sur le projet desktop");
  test.setTimeout(120_000);
  const toast = page.getByTestId("toast");
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("menu"));
  await completeOnboarding(page, "Menu");
  await page.getByRole("link", { name: "Ouvrir ma semaine" }).click();
  await expect(page.getByTestId("summary-meals")).toHaveText("10");

  // Semaine pas encore commencée : la vue « Organiser » (grille et plats) s'ouvre d'office.
  await expect(page.getByTestId("menu-mode").getByRole("button", { name: "Organiser" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Générer un nouveau menu (menu ••• de l'en-tête) : tunnel repas, garde-manger, puis revue.
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Générer un nouveau menu" }).click();
  await expect(page.getByRole("heading", { name: "Quels repas prévoir ?" })).toBeVisible();
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByTestId("wizard-go").click();
  await expect(page).toHaveURL(/\/semaine\?vue=organiser/);

  // Toucher un plat ouvre sa fiche : ingrédients, matériel, étapes.
  const firstDish = page.getByTestId("dishes").getByRole("listitem").first();
  await firstDish.getByRole("button", { name: /^Voir la recette/ }).click();
  const recipe = page.getByTestId("recipe-sheet");
  await expect(recipe.getByRole("heading", { name: "Ingrédients" })).toBeVisible();
  await expect(recipe.getByRole("heading", { name: "Étapes" })).toBeVisible();
  // Pas de retours sur un plat pas encore mangé.
  await expect(recipe.getByRole("button", { name: /^À refaire/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Revue du menu proposé : garder un plat, en remplacer un autre par une des idées proposées.
  // Nouveau foyer : pas de compteur « Plats choisis », la checklist est la seule progression ; on compte les plats gardés.
  const kept = page.getByTestId("dishes").getByRole("button", { name: /^Garder /, pressed: true });
  await expect(page.getByTestId("review-progress")).toHaveCount(0);
  await expect(kept).toHaveCount(0);
  await page
    .getByTestId("dishes")
    .getByRole("button", { name: /^Garder / })
    .nth(1)
    .click();
  await expect(toast).toContainText("reste au menu");
  await expect(kept).toHaveCount(1);
  const other = firstDish.getByRole("button", { name: /^Autre idée pour / });
  const before = (await other.getAttribute("aria-label"))!.replace("Autre idée pour ", "");
  await other.click();
  const alts = page.getByTestId("alternatives");
  await expect(alts.getByRole("radio")).toHaveCount(3);
  await alts.getByRole("radio").first().check();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Mettre .+ au menu$/ })
    .click();
  await expect(toast).toContainText(`${before} remplacé par`);
  await expect(
    page.getByTestId("dishes").getByRole("button", { name: `Autre idée pour ${before}` }),
  ).toHaveCount(0);
  // Le plat choisi compte comme gardé.
  await expect(kept).toHaveCount(2);
  // Annuler depuis le toast remet le plat d'origine.
  await toast.getByRole("button", { name: "Annuler" }).click();
  await expect(
    page.getByTestId("dishes").getByRole("button", { name: `Autre idée pour ${before}` }),
  ).toHaveCount(1);

  // Retirer puis remettre le dîner du lundi depuis la grille.
  await page.getByRole("button", { name: /^lundi soir : .+à table/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Ne rien prévoir" }).click();
  await expect(toast).toContainText("Rien de prévu lundi soir");
  await expect(page.getByTestId("summary-meals")).toHaveText("9");
  await page.getByRole("button", { name: /^lundi soir : plat du batch retiré/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remettre le plat du batch" }).click();
  await expect(toast).toContainText("Repas de nouveau prévu lundi soir");
  await expect(page.getByTestId("summary-meals")).toHaveText("10");

  // Déplacer le dîner du lundi vers un créneau autorisé.
  await page.getByRole("button", { name: /^lundi soir : .+à table/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Déplacer ce repas" }).click();
  const moveSheet = page.getByRole("dialog");
  await expect(moveSheet.getByRole("radio").first()).toBeVisible();
  await moveSheet.getByRole("radio", { disabled: false }).first().check();
  await moveSheet.getByRole("button", { name: "Déplacer ici" }).click();
  await expect(toast).toContainText("Repas échangés");

  // Qui est à table ? Un adulte de plus au déjeuner du lundi.
  await page.getByRole("button", { name: /^lundi midi : .+à table/ }).click();
  const guests = page.getByRole("dialog");
  // Le plat du créneau est rappelé en tête de la feuille (relu tant que l'échange précédent s'affiche ; `\s` : espaces insécables).
  await expect(async () => {
    const label = await page.locator('[data-slot="1-lunch"]').getAttribute("aria-label");
    await expect(guests).toContainText(label!.replace(/^lundi\smidi\s:\s(.+),\s\d+\sà\stable.*$/, "$1"), {
      timeout: 500,
    });
  }).toPass({ timeout: 10_000 });
  await guests.getByRole("button", { name: "Adultes : plus" }).click();
  await guests.getByRole("button", { name: /^Valider · 3 parts$/ }).click();
  await expect(toast).toContainText("Convives enregistrés");
  await expect(page.getByRole("button", { name: /^lundi midi : .+, 3 à table/ })).toBeVisible();

  // « Cette semaine » : le carrousel en lecture, une carte de repas ouvre la même fiche.
  await page.getByTestId("menu-mode").getByRole("button", { name: "Au jour le jour" }).click();
  await page.getByTestId("meal-1-dinner").click();
  await expect(page.getByTestId("recipe-sheet").getByRole("heading", { name: "Étapes" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByTestId("menu-mode").getByRole("button", { name: "Organiser" }).click();

  // Week-end : suggestions, puis choix d'une recette à la main pour le samedi soir.
  await page.getByRole("button", { name: "Suggérer des idées" }).click();
  await expect(toast).toContainText("pour le week-end");
  await expect(page.getByTestId("summary-meals")).toHaveText("14");
  await page.getByRole("button", { name: /^samedi soir : .+Touche pour changer/ }).click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("button", { name: "Toutes" }).click();
  await picker.getByRole("radio").nth(2).check();
  await picker.getByRole("button", { name: /^Mettre .+ samedi soir$/ }).click();
  await expect(toast).toContainText("prévu samedi soir");

  // Glisser-déposer : le déjeuner du mardi lâché sur celui du mercredi échange les deux repas.
  const from = page.locator('[data-slot="2-lunch"]');
  const to = page.locator('[data-slot="3-lunch"]');
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  // Le menu est tiré au hasard : l'échange peut être refusé s'il met deux repas de pâtes le même jour.
  await expect(toast).toContainText(/Repas échangés entre mardi midi et mercredi midi|deux repas de pâtes/);
  // Le lâcher n'ouvre pas la feuille de la case.
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Valider le menu : la revue disparaît, le toast mène aux courses.
  await page.getByTestId("validate-menu").click();
  await expect(toast).toContainText("Menu validé");
  await expect(page.getByTestId("menu-review")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Changer / }).first()).toBeVisible();
  await toast.getByRole("button", { name: "Voir les courses" }).click();
  await expect(page).toHaveURL(/\/courses/, { timeout: 30_000 });
});

test.describe("mobile", () => {
  test.skip(({ isMobile }) => !isMobile, "vérification de mise en page mobile");
  test("l'écran Menu ne déborde pas horizontalement et salue le membre lié au compte", async ({ page }) => {
    test.skip(!dbConfigured, "Postgres n'est pas configuré");
    test.setTimeout(90_000);
    await page.goto("/login");
    await signInFromLoginPage(page, uniqueEmail("mobile-un-nom-de-compte-tres-long-sans-espace"));
    await completeOnboarding(page, "Mobile");
    await page.getByRole("link", { name: "Ouvrir ma semaine" }).click();
    await page.getByTestId("week-title").waitFor();
    await page.getByTestId("menu-greeting").filter({ hasText: "Camille" }).waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Menu « Plus » : entièrement dans l'écran, et il mène au garde-manger.
    await page.getByRole("button", { name: "Plus d'actions" }).click();
    const pantry = page.getByRole("link", { name: "Garde-manger" });
    await expect(pantry).toBeInViewport({ ratio: 1 });
    await pantry.click();
    await expect(page).toHaveURL(/\/semaine\/garde-manger$/, { timeout: 30_000 });
  });
});

test("plat choisi sur un créneau de semaine : dans la session par défaut, bascule « le jour même »", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "parcours joué sur le projet desktop");
  test.setTimeout(120_000);
  const toast = page.getByTestId("toast");
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("jour-meme"));
  await completeOnboarding(page, "Jour");
  await page.getByRole("link", { name: "Ouvrir ma semaine" }).click();

  // Retirer le dîner du lundi puis y choisir un plat (un soir simple, lui, reste cuisiné le jour même).
  await page.getByRole("button", { name: /^lundi soir : .+à table/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Ne rien prévoir" }).click();
  await expect(toast).toContainText("Rien de prévu lundi soir");
  await page.getByRole("button", { name: /^lundi soir : plat du batch retiré/ }).click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("button", { name: "Toutes" }).click();
  await picker.getByRole("searchbox").fill("Chili de dinde et patate douce");
  await picker.getByRole("radio").first().check();
  await picker.getByRole("button", { name: /^Mettre .+ lundi soir$/ }).click();
  await expect(toast).toContainText(/ prévu lundi soir\.$/);

  // Le plat rejoint la session : il est dans « Plats de la semaine », hors « le jour même ».
  const name = (await toast.innerText()).replace(/ prévu lundi soir\.$/, "").trim();
  const row = page.getByTestId("dishes").getByRole("listitem").filter({ hasText: name });
  // Pendant la revue, les bascules sont repliées sous « Plus d'options ».
  await row.locator("summary").click();
  await row.getByRole("button", { name: /le jour même/ }).click();
  await expect(toast).toContainText("cuisiné le jour même");
  const freshRow = page
    .getByTestId("dishes")
    .getByRole("listitem")
    .filter({ hasText: "À cuisiner lundi soir, hors session" });
  await expect(freshRow).toHaveCount(1);
  // Une seule ligne pour ce plat : il a quitté la session.
  await expect(page.getByTestId("dishes").getByRole("listitem").filter({ hasText: name })).toHaveCount(1);

  await freshRow.getByRole("button", { name: /pendant la session/ }).click();
  await expect(toast).toContainText("préparé pendant la session");
  await expect(page.getByTestId("dishes").getByText("À cuisiner lundi soir, hors session")).toHaveCount(0);
  await row.locator("summary").click();
  await expect(row.getByRole("button", { name: /le jour même/ })).toBeVisible();
});
