import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { cantineFr } from "../../src/i18n/cantine";
import { home } from "../../src/i18n/landing";

const faq = { href: "/faq", label: home.faq.more };

test("pages légales et FAQ : liées depuis l'accueil et affichées", async ({ page }) => {
  for (const { href, label } of [...home.footer.legalLinks, faq]) {
    await page.goto("/");
    const link = page.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", href);
    const response = await page.request.get(href);
    expect(response.status(), href).toBe(200);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  // La FAQ affiche ses questions (26 au lancement).
  expect(await page.locator("details.faq").count()).toBeGreaterThan(10);
});

test("dîners selon la cantine : exemple, menu collé, autres idées, texte illisible", async ({ page }) => {
  const t = cantineFr.tool;
  await page.goto("/menu-de-la-semaine/cantine");
  const picks = page.locator('section[aria-labelledby="diners"] li');
  await expect(page.getByRole("heading", { name: t.exampleTitle })).toBeVisible();
  await expect(picks).toHaveCount(4);

  // Par rôle : la section « Où trouver le menu de la cantine » porte presque le même nom que le champ.
  const field = page.getByRole("textbox", { name: t.label });
  await field.fill("Lundi : colin, riz\nMardi : pizza");
  await page.getByRole("button", { name: t.submit }).click();
  await expect(page.getByRole("heading", { name: t.resultTitle })).toBeVisible();
  await expect(picks).toHaveCount(2);
  await expect(picks.first()).toContainText("riz, poisson");
  await expect(picks.first().getByRole("link")).toHaveAttribute("href", /^\/recettes\//);
  const first = await picks.allInnerTexts();
  await page.getByRole("button", { name: t.more }).click();
  await expect.poll(() => picks.allInnerTexts()).not.toEqual(first);

  await field.fill("Carottes, poulet, riz");
  await page.getByRole("button", { name: t.submit }).click();
  await expect(page.getByText(t.unreadable)).toBeVisible();
  await expect(picks).toHaveCount(4);
});

// Régression #63 : la règle :root des couleurs avait disparu du CSS minifié de production (fond, bordures, ombres).
test("le CSS de production applique les jetons de couleur sur l'accueil", async ({ page }) => {
  const bg = /--bg:\s*(#[0-9a-f]{6})/i.exec(readFileSync("src/styles/tokens.css", "utf8"))![1]!;
  const rgb = `rgb(${[1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16)).join(", ")})`;
  await page.goto("/");
  const css = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const button = document.querySelector("a.btn, button.btn");
    return {
      bgVar: root.getPropertyValue("--bg").trim(),
      body: getComputedStyle(document.body).backgroundColor,
      buttonBorder: button ? getComputedStyle(button).borderTopWidth : null,
    };
  });
  expect(css.bgVar.toLowerCase()).toBe(bg.toLowerCase());
  expect(css.body).toBe(rgb);
  expect(css.buttonBorder).not.toBe("0px");
  expect(css.buttonBorder).not.toBeNull();
});
