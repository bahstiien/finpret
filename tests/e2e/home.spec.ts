import { expect, test } from "@playwright/test";
import { home } from "../../src/i18n/landing";
import { FEATURES } from "../../src/lib/features";

test("la page d'accueil s'affiche en français", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/^Fin Prêt/);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(home.hero.h1.flat().join(" "));
  await expect(page.getByRole("banner").locator('a[href^="/login"]:visible').first()).toBeVisible();
});

test("aucun défilement horizontal", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("le manifest PWA est servi", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({ lang: "fr", display: "standalone", short_name: "Fin Prêt" });
  expect(manifest.icons).toEqual(
    expect.arrayContaining([expect.objectContaining({ sizes: "512x512", purpose: "maskable" })]),
  );
  // Cible de partage de l'import de recettes : seulement quand la fonction (REPORTÉE) est activée.
  if (FEATURES.recipeImport) expect(manifest.share_target.action).toBe("/decouvrir/import");
  else expect(manifest.share_target).toBeUndefined();
  for (const icon of manifest.icons) {
    expect((await request.get(icon.src)).ok()).toBe(true);
  }
});

test("le service worker s'enregistre", async ({ page }) => {
  await page.goto("/");
  const scope = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.scope;
  });
  expect(scope).toMatch(/\/$/);
});

test("les offres et le parcours associations sont ouverts sur la landing", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Prochainement")).toHaveCount(0);
  await expect(page.getByRole("link", { name: home.footer.links[0].label })).toHaveAttribute("href", "/associations");
});

// Régression : en grand écran, les lettres du logo géant du pied de page captaient les clics des liens légaux.
test("tous les liens de l'accueil sont cliquables, jusqu'en grand écran", async ({ page, isMobile }) => {
  // Semaine rangée d'emblée : ses liens ne sont découverts qu'au fil du défilement.
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const size of isMobile ? [null] : [null, { width: 1920, height: 1080 }]) {
    if (size) await page.setViewportSize(size);
    await page.goto("/");
    const blocked = await page.evaluate(async () => {
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>("header a, main a, footer a")) {
        el.scrollIntoView({ block: "center" });
        await new Promise((r) => setTimeout(r, 100));
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (top && top !== el && !el.contains(top)) out.push(`${el.textContent?.trim()} ← ${top.className}`);
      }
      return out;
    });
    expect(blocked, `${size?.width ?? "taille du projet"} px`).toEqual([]);
  }
});

test("la semaine d'exemple se range au défilement et mène aux recettes", async ({ page }) => {
  await page.goto("/");
  const friday = page.getByRole("link", { name: /^Soir.*agneau confit$/ });
  await page.evaluate(() => {
    const week = document.querySelector<HTMLElement>(".haut")!;
    window.scrollTo({ top: week.offsetHeight - innerHeight, behavior: "instant" });
  });
  await friday.click();
  await expect(page).toHaveURL(/\/recettes\/x2-an-agneau-confit-pommes-de-terre$/);
});
