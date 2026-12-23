import { expect, test } from "@playwright/test";
import { fillHousehold, finishOnboarding } from "./helpers/onboarding";
import { dbConfigured, signInFromLoginPage, uniqueEmail } from "./helpers/auth";

// §6 « Exclusion d'un allergène » et §8.2 Découvrir.
test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");
test.skip(({ isMobile }) => isMobile, "parcours joué sur le projet desktop");

test("un allergène coché masque ses recettes dans Découvrir, sauf avec « Afficher tout »", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("allergene"));
  await fillHousehold(page, "Arachides");
  // Foyer, Envies, puis l'allergène à l'étape Restrictions.
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Arachides", exact: true }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await finishOnboarding(page);

  await page.goto("/decouvrir");
  const search = page.getByRole("searchbox");
  await search.fill("cacahu");
  await expect(page.getByTestId("recipe-pad_thai")).toHaveCount(0);
  await expect(page.getByTestId("recipe-bowl")).toHaveCount(0);

  await page.getByRole("button", { name: "Afficher tout" }).click();
  await expect(page.getByTestId("recipe-pad_thai")).toBeVisible();
  await expect(page.getByTestId("recipe-pad_thai").getByTestId("excluded")).toContainText("Arachides");
  await expect(
    page.getByTestId("recipe-pad_thai").getByRole("button", { name: "Mettre au menu" }),
  ).toHaveCount(0);

  // Quantités et étapes : absentes de la liste, chargées à l'ouverture de la carte. Une coupure se dit et se rattrape.
  const padThai = page.getByTestId("recipe-pad_thai");
  await page.context().setOffline(true);
  await padThai.getByText("Ingrédients et étapes").click();
  await expect(padThai).toContainText("Impossible de charger cette recette");
  await page.context().setOffline(false);
  await padThai.getByRole("button", { name: "Réessayer" }).click();
  await expect(padThai).toContainText("Cacahuètes");
  await expect(padThai.getByRole("listitem").last()).toBeVisible();
  await expect(padThai).toContainText("Allergènes : ");

  // Mettre une recette autorisée au menu du samedi midi.
  await search.fill("");
  await page.getByRole("button", { name: "Afficher tout" }).click();
  const first = page.getByTestId("discover-list").getByRole("listitem").first();
  await first.getByRole("button", { name: "Mettre au menu" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("radio").first().check();
  await sheet.getByRole("button", { name: "Mettre au menu" }).click();
  await expect(page.getByTestId("toast")).toContainText("prévu samedi midi");
});
