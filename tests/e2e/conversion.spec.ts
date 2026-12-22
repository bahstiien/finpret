import { expect, test } from "@playwright/test";
import {
  adminDb,
  dbConfigured,
  householdIdOf,
  uniqueEmail,
  userIdOf,
  waitForMagicLink,
} from "./helpers/auth";
import { completeOnboarding } from "./helpers/onboarding";

test.skip(!dbConfigured, "DATABASE_URL n'est pas configurée (voir .env.example)");

test("d'une fiche recette à une première session courte qui garde cette recette", async ({ page }) => {
  test.setTimeout(240_000);
  // 1. Fiche recette → inscription, sans prénom, code d'association replié.
  await page.goto("/recettes");
  await page.locator('main a[href^="/recettes/"]').first().click();
  await expect(page).toHaveURL(/\/recettes\/[\w-]+$/, { timeout: 60_000 });
  const add = page.getByRole("link", { name: "Ajouter à ma semaine" }).first();
  const recipe = decodeURIComponent((await add.getAttribute("href"))!).split("recette=")[1]!;
  await add.click();
  await expect(page.getByRole("heading", { name: "Crée ton compte" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel("Prénom")).toHaveCount(0);
  await expect(page.getByLabel("Code de ton association")).toBeHidden();

  const email = uniqueEmail("conversion");
  const since = Date.now();
  await page
    .getByLabel(/e-mail/i)
    .first()
    .fill(email);
  await page.locator('input[name="password"]').fill(`Test-${crypto.randomUUID()}`);
  await page.getByTestId("terms").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();

  // 2. Le lien de confirmation garde la recette jusqu'au récapitulatif.
  await page.goto(await waitForMagicLink(email, since));
  await expect(page).toHaveURL(new RegExp(`/onboarding\\?recette=${recipe}$`), { timeout: 60_000 });
  await completeOnboarding(page, "Conversion");
  await expect(page.getByText(/ est dans ta semaine$/)).toBeVisible();

  // 3. Essai compté depuis le lundi du menu ; prénom repris de l'étape Foyer.
  const householdId = await householdIdOf(email);
  const plan = async () => {
    const rows = await adminDb()
      .selectFrom("weeks")
      .select(["start_date", "plan"])
      .where("household_id", "=", householdId)
      .execute();
    expect(rows).toHaveLength(1);
    return rows[0]!;
  };
  const full = await plan();
  const sub = await adminDb()
    .selectFrom("subscriptions")
    .select("trial_ends_at")
    .where("household_id", "=", householdId)
    .executeTakeFirstOrThrow();
  const days = (Date.parse(sub.trial_ends_at!) - Date.parse(full.start_date)) / 86_400_000;
  expect(days).toBeGreaterThan(13.8);
  expect(days).toBeLessThan(14);
  const profile = await adminDb()
    .selectFrom("profiles")
    .select("display_name")
    .where("user_id", "=", await userIdOf(email))
    .executeTakeFirstOrThrow();
  expect(profile.display_name).toBe("Camille");

  // 4. Session courte, puis retour à la semaine complète : la recette reste au menu.
  await page.getByRole("button", { name: "Choisir la session courte" }).click();
  await expect(page.getByText("Tu as choisi la session courte.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/ est dans ta semaine$/)).toBeVisible();
  const short = await plan();
  expect((short.plan as { groups: unknown[] }).groups).toHaveLength(2);
  expect(JSON.stringify(short.plan)).toContain(`"${recipe}"`);
  await page.getByRole("button", { name: "Revenir à la semaine complète" }).click();
  await expect(page.getByRole("button", { name: "Choisir la session courte" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/ est dans ta semaine$/)).toBeVisible();
});
