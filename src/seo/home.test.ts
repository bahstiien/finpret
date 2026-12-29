import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { fr } from "@/i18n/fr";
import { PUBLIC_PATHS } from "@/app/sitemap";
import { faqFr } from "@/i18n/faq";
import { home } from "@/i18n/landing";
import { SHARE_IMAGE } from "./config";
import { DESCRIPTION_MAX, TITLE_MAX } from "./meta";
import { homeJsonLd } from "./jsonld";

describe("accueil", () => {
  const { metaTitle, metaDescription } = fr.landing;

  it("title et description dans les limites et ciblent le produit", () => {
    expect(metaTitle.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(metaDescription.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(metaTitle).toMatch(/batch cooking/i);
    expect(metaTitle).toMatch(/familles/i);
  });

  it("le haut de page annonce la catégorie sous le titre", () => {
    expect(home.hero.lead.join(" ")).toMatch(/batch cooking en famille/i);
  });

  it("image de partage : aux dimensions annoncées, avec le titre actuel de l'accueil", async () => {
    const { width, height } = await sharp(`public${SHARE_IMAGE.url}`).metadata();
    expect([width, height]).toEqual([SHARE_IMAGE.width, SHARE_IMAGE.height]);
    // Échec ici après un changement de titre : refaire aussi l'image, qui porte ce texte.
    expect(SHARE_IMAGE.alt).toContain(home.hero.h1.flat().join(" "));
  });

  it("JSON-LD : aucune note, avis ni prix", () => {
    const json = JSON.stringify(homeJsonLd(metaDescription));
    expect(json).not.toMatch(/aggregateRating|review|offers|price/i);
    expect(json).toContain("SoftwareApplication");
  });

  it("le pied de page lie les pages publiques du catalogue", () => {
    expect(home.footer.explore.map((l) => l.href)).toEqual([
      "/recettes",
      "/menus",
      "/batch-cooking",
      "/menu-de-la-semaine/cantine",
    ]);
  });

  it("la FAQ a des sections et des questions uniques", () => {
    const questions = faqFr.sections.flatMap((x) => x.items.map((f) => f.q));
    expect(new Set(questions).size).toBe(questions.length);
    expect(new Set(faqFr.sections.map((x) => x.id)).size).toBe(faqFr.sections.length);
    expect(PUBLIC_PATHS).toContain("/faq");
    expect(faqFr.metaTitle.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(faqFr.metaDescription.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });
});
