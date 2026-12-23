import { expect, type Page, test } from "@playwright/test";
import { dbConfigured, signInFromLoginPage, uniqueEmail } from "./helpers/auth";
import { fillHousehold, finishOnboarding } from "./helpers/onboarding";

// Au clavier, l'élément actif reste visible : jamais entièrement sous une barre fixe (WCAG 2.4.11), avec un contour
// assez contrasté sur le fond qui l'entoure (WCAG 1.4.11).
// Sans défilement animé : sinon on mesurerait des positions de passage.
test.use({ launchOptions: { args: ["--disable-smooth-scrolling"] } });

async function tabThrough(page: Page, name: string) {
  const problems = new Set<string>();
  for (let i = 0; i < 45; i++) {
    await page.keyboard.press("Tab");
    const found = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return [];
      const name = (el.getAttribute("aria-label") || el.textContent || el.id).trim().slice(0, 50);

      // Case ou bouton radio masqué : c'est son libellé que l'on voit.
      const shown = el.matches("input:not(.input)") ? (el.closest("label") ?? el) : el;
      const box = shown.getBoundingClientRect();
      const points = [0.1, 0.5, 0.9].flatMap((x) => [0.1, 0.5, 0.9].map((y) => [x, y] as const));
      const hidden = points.every(([x, y]) => {
        const top = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y);
        if (!top) return true;
        for (let n: Element | null = top; n; n = n.parentElement)
          if (/fixed|sticky/.test(getComputedStyle(n).position)) return !n.contains(el);
        return false;
      });

      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const luminance = (c: number[]) => {
        const [r = 0, g = 0, b = 0] = c.map((v) =>
          v / 255 <= 0.03928 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ring = [el, el.nextElementSibling, el.closest("label")]
        .filter((n) => n !== null)
        .map((n) => getComputedStyle(n))
        .find((s) => s.outlineStyle === "solid" && parseFloat(s.outlineWidth) >= 2);
      let ground: number[] = [255, 255, 255];
      for (let n = shown.parentElement; n; n = n.parentElement) {
        const c = rgb(getComputedStyle(n).backgroundColor);
        if (c[3] === undefined || c[3] > 0.5) {
          ground = c.slice(0, 3);
          break;
        }
      }
      const [dark = 0, light = 0] = ring
        ? [luminance(rgb(ring.outlineColor).slice(0, 3)), luminance(ground)].sort((a, b) => a - b)
        : [];
      return [
        hidden && `« ${name} » caché sous une barre`,
        !ring && `« ${name} » sans contour`,
        ring &&
          (light + 0.05) / (dark + 0.05) < 3 &&
          `« ${name} » : contour invisible sur rgb(${ground.join()})`,
      ].filter((x) => typeof x === "string");
    });
    for (const p of found) problems.add(p);
  }
  expect([...problems], name).toEqual([]);
}

test("focus visible : page associations", async ({ page }) => {
  await page.goto("/associations");
  await tabThrough(page, "/associations");
});

test("focus visible : onboarding puis écrans de l'application", async ({ page }) => {
  test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");
  test.setTimeout(120_000);
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("focus"));
  await fillHousehold(page, "Clavier");
  for (const step of ["foyer", "envies", "restrictions"]) {
    await tabThrough(page, `onboarding, ${step}`);
    await page.getByRole("button", { name: "Continuer" }).click();
  }
  await tabThrough(page, "onboarding, rythme");
  await finishOnboarding(page);
  for (const path of ["/semaine", "/courses", "/session", "/progres", "/settings/household"]) {
    await page.goto(path);
    await tabThrough(page, path);
  }
  await page.goto("/session");
  await page.getByRole("button", { name: "Commencer ma session" }).click();
  await page.getByRole("button", { name: "Commencer", exact: true }).click();
  await expect(page.getByTestId("session-step")).toBeVisible();
  await tabThrough(page, "session en direct");
});
