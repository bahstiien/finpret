import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { dbConfigured, signInFromLoginPage, uniqueEmail } from "./helpers/auth";
import { completeOnboarding } from "./helpers/onboarding";

// M11 : accessibilité (WCAG 2.1 AA, contrastes compris) des écrans principaux (thème clair uniquement).
test.skip(({ isMobile }) => isMobile, "audit joué sur le projet desktop");

async function audit(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const summary = violations.map(
    (v) =>
      `${name} · ${v.id} (${v.impact}) : ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" "))
        .join(" | ")}`,
  );
  expect(summary).toEqual([]);
}

test("pages publiques", async ({ page }) => {
  for (const path of ["/", "/login", "/menu-de-la-semaine/cantine"]) {
    await page.goto(path);
    await audit(page, path);
  }
});

test("écrans de l'application", async ({ page }) => {
  test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");
  test.setTimeout(180_000);
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("a11y"));
  await completeOnboarding(page, "Accessible");
  const screens = [
    "/semaine",
    "/decouvrir",
    "/courses",
    "/semaine/nouvelle",
    "/session",
    "/progres",
    "/imprimer",
    "/decouvrir/import",
    "/settings/profile",
    "/settings/canteen",
  ];
  for (const path of screens) {
    await page.goto(path);
    // Pas de « networkidle » : le flux temps réel (SSE, /api/realtime) reste ouvert sur les écrans du foyer.
    await page.waitForLoadState("load");
    await page.locator("main").first().waitFor();
    await audit(page, path);
  }
});
