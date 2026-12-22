import { expect, test } from "@playwright/test";
import { dbConfigured, signInFromLoginPage, uniqueEmail } from "./helpers/auth";
import { FEATURES } from "../../src/lib/features";
import { completeOnboarding } from "./helpers/onboarding";

// Jalon M8 (§8.5) : session complète, minuteurs persistants entre les onglets, état partagé.
test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");
test.skip(({ isMobile }) => isMobile, "parcours joué sur le projet desktop");

test("session complète, minuteurs persistants, état partagé entre appareils", async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("session"));
  await completeOnboarding(page, "Session");

  // Même durée au récapitulatif d'inscription et à l'écran Session.
  const promised = (await page.getByText(/^\d+ h( \d+)?$/).first().innerText()).trim();
  await page.goto("/session");
  await expect(page.getByTestId("session-start")).toContainText("étapes");
  await expect(page.getByTestId("session-start")).toContainText(promised);
  await page.getByRole("button", { name: "Commencer ma session" }).click();
  // Avant de figer le menu : jour prévu et courses pas encore cochées, sans bloquer.
  await expect(page.getByTestId("session-freeze")).toContainText(/Session prévue\s: dimanche \d+/);
  await expect(page.getByTestId("session-freeze")).toContainText(/\d+ articles de courses ne sont pas cochés/);
  await page.getByRole("button", { name: "Commencer", exact: true }).click();
  const stepCard = page.getByTestId("session-step");
  await expect(stepCard).toBeVisible();

  // Session lancée : le menu de la semaine est figé, lisible mais sans boutons de modification.
  await page.goto("/semaine");
  await expect(page.getByTestId("week-board")).toBeVisible();
  // Plus d'invitation à lancer une session déjà lancée.
  await expect(page.getByTestId("week-summary")).toHaveCount(0);
  await expect(page.getByTestId("menu-mode")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Changer/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await expect(page.getByRole("button", { name: "Générer un nouveau menu" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goto("/session");
  await expect(stepCard).toBeVisible();
  const total = Number((await page.getByText(/^Étape 1 sur \d+$/).innerText()).split(" sur ")[1]);
  expect(total).toBeGreaterThan(6);

  // Un second appareil du même compte suit l'étape en cours.
  const other = await context.newPage();
  await other.goto("/session");
  await expect(other.getByText(`Étape 1 sur ${total}`)).toBeVisible();

  let timerLaunched = false;
  for (let i = 1; i <= total; i++) {
    await expect(page.getByText(`Étape ${i} sur ${total}`)).toBeVisible();
    const boxes = stepCard.getByRole("checkbox");
    // Dernière étape laissée sans coches : « Session terminée » clôture quand même.
    if (i < total) for (let j = 0; j < (await boxes.count()); j++) await boxes.nth(j).check();
    const next = page.getByRole("button", { name: /^Étape suivante/ });
    if (i < total) await expect(next).toHaveAttribute("data-ready", "true");

    const timer = stepCard.getByRole("button", { name: /^Lancer le minuteur de \d+ min$/ });
    if (!timerLaunched && (await timer.count())) {
      await timer.click();
      timerLaunched = true;
      await expect(page.getByTestId("timer-bar")).toBeVisible();
      // Le minuteur reste affiché sur les autres onglets.
      await page.getByRole("link", { name: "Menu" }).first().click();
      await expect(page).toHaveURL(/\/semaine$/);
      await expect(page.getByTestId("timer-bar")).toBeVisible();
      await page.goto("/courses");
      await expect(page.getByTestId("timer-bar")).toBeVisible();
      await page.goto("/session");
      await expect(page.getByText(`Étape ${i} sur ${total}`)).toBeVisible();
      // Le grand chiffre de l'étape décompte comme la barre.
      await expect(stepCard.locator("p.num-xl")).not.toHaveText(/:00$/);
    }
    if (i === 2 && FEATURES.sharedSession)
      await expect(other.getByText(`Étape 2 sur ${total}`)).toBeVisible({ timeout: 5_000 });
    if (i < total) await next.click();
  }
  expect(timerLaunched).toBe(true);

  // Dernière étape : ranger les restes au garde-manger.
  const finish = page.getByRole("button", { name: "Session terminée" });
  await expect(finish).toBeEnabled();
  await finish.click();
  await expect(finish).toBeDisabled();
  if (FEATURES.freezerAndLeftovers) {
    await page.getByRole("button", { name: "Mettre à jour le garde-manger" }).click();
    await expect(page.getByTestId("toast")).toContainText("Garde-manger mis à jour");
  }

  // Minuteur arrivé à échéance (horloge simulée) : pilule « prêt », puis OK.
  const clockPage = await context.newPage();
  await clockPage.clock.install();
  // Les recettes cuisinées ont pu rapporter des tampons : leur célébration s'ouvre sur /semaine, par-dessus le minuteur.
  await clockPage.addLocatorHandler(clockPage.getByRole("dialog"), async (dialog) => {
    // Deux « Fermer » : la croix de l'en-tête et le bouton du bas.
    await dialog.getByRole("button", { name: "Fermer" }).first().click();
  });
  await clockPage.goto("/semaine");
  await expect(clockPage.getByTestId("timer-bar")).toBeVisible();
  await clockPage.clock.fastForward("02:00:00");
  await expect(clockPage.getByTestId("timer-bar").getByText(/: prêt\s!$/)).toBeVisible();
  await clockPage.getByTestId("timer-bar").getByRole("button", { name: "OK" }).click();
  await expect(clockPage.getByTestId("timer-bar")).toHaveCount(0, { timeout: 10_000 });
});

test("coupure réseau : coche, étape et minuteur gardés au retour et après rechargement", async ({ page, context }) => {
  test.setTimeout(180_000);
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("session-coupure"));
  await completeOnboarding(page, "Coupure");
  await page.goto("/session");
  await page.getByRole("button", { name: "Commencer ma session" }).click();
  await page.getByRole("button", { name: "Commencer", exact: true }).click();
  const stepCard = page.getByTestId("session-step");
  await expect(stepCard).toBeVisible();
  const total = Number((await page.getByText(/^Étape 1 sur \d+$/).innerText()).split(" sur ")[1]);
  const timer = stepCard.getByRole("button", { name: /^Lancer le minuteur de \d+ min$/ });
  const next = page.getByRole("button", { name: /^Étape suivante/ });

  // Avance en ligne jusqu'à la veille d'une étape à minuteur, pour que la coupure porte sur les trois gestes.
  let at = 1;
  while (at < total && !(await timer.count())) {
    await next.click();
    await expect(page.getByText(`Étape ${++at} sur ${total}`)).toBeVisible();
  }
  await expect(timer.first()).toBeVisible();
  await page.getByRole("button", { name: "Étape précédente" }).click();
  await expect(page.getByText(`Étape ${at - 1} sur ${total}`)).toBeVisible();

  await context.setOffline(true);
  await next.click();
  await timer.first().click();
  await expect(page.getByTestId("timer-bar")).toBeVisible();
  const box = stepCard.getByRole("checkbox").first();
  await box.check();
  // Relecture tentée pendant la coupure.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(box).toBeChecked();

  await context.setOffline(false);
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("session-queue"))), {
      timeout: 20_000,
    })
    .toEqual([]);
  await page.reload();
  await expect(page.getByText(`Étape ${at} sur ${total}`)).toBeVisible();
  await expect(box).toBeChecked();
  await expect(page.getByTestId("timer-bar")).toBeVisible();
});
