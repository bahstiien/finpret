import { describe, expect, it } from "vitest";
import { fr } from "@/i18n/fr";
import { PUBLIC_PATHS } from "@/app/sitemap";
import { faqFr } from "@/i18n/faq";
import { home } from "@/i18n/landing";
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

  it("le hero annonce la catégorie et le bénéfice : batch cooking en famille, ce soir déjà prêt", () => {
    const { sticker, h1, words } = home.hero;
    expect(sticker).toMatch(/batch cooking en famille/i);
    expect(h1).toMatch(/^batch cooking en famille/i);
    // Les mots géants (masqués aux lecteurs d'écran) disent la même chose que le h1.
    for (const [a, b] of [words.slice(0, 2), words.slice(2)]) expect(h1.toLowerCase()).toContain(`${a} ${b}`.toLowerCase());
  });

  it("JSON-LD : aucune note, avis ni prix", () => {
    const json = JSON.stringify(homeJsonLd(metaDescription));
    expect(json).not.toMatch(/aggregateRating|review|offers|price/i);
    expect(json).toContain("SoftwareApplication");
  });

  it("le pied de page lie les pages publiques du catalogue", () => {
    expect(home.footer.explore.map((l) => l.href)).toEqual(["/recettes", "/menus", "/batch-cooking", "/faq"]);
  });

  it("la FAQ a des sections et des questions uniques, et reprend celles de l'accueil", () => {
    const questions = faqFr.sections.flatMap((x) => x.items.map((f) => f.q));
    expect(new Set(questions).size).toBe(questions.length);
    expect(new Set(faqFr.sections.map((x) => x.id)).size).toBe(faqFr.sections.length);
    expect(questions).toEqual(expect.arrayContaining(home.faq.items.map((f) => f.q)));
    expect(PUBLIC_PATHS).toContain("/faq");
    expect(faqFr.metaTitle.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(faqFr.metaDescription.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });
});
