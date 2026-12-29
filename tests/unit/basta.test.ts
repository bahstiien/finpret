import { describe, expect, it } from "vitest";
import cakes from "../../seed/cakes.json";
import mains from "../../seed/mains.json";
import simples from "../../seed/simples.json";
import soups from "../../seed/soups.json";
import sitemap from "@/app/sitemap";
import { subscriptionFr } from "@/i18n/asso";
import { BASTA_PATH, bastaFr } from "@/i18n/basta";
import { home } from "@/i18n/landing";
import { DESCRIPTION_MAX, TITLE_MAX } from "@/seo/meta";

/** Comparer sans tenir compte des espaces insécables. */
const flat = (s: string) => s.replace(/\u00a0/g, " ");
const amount = (s: string) => Number(flat(s).replace(" €", "").replace(",", "."));

describe("page alternative à Basta Batchcooking", () => {
  it("title et description dans les limites", () => {
    expect(bastaFr.metaTitle.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(bastaFr.metaDescription.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it("entre au sitemap", () => {
    expect(sitemap().map((e) => e.url)).toContain(`https://finpret.app${BASTA_PATH}`);
  });

  it("annonce un nombre de recettes que le catalogue tient", () => {
    expect(mains.length + soups.length + simples.length).toBeGreaterThan(800);
    expect(cakes.length).toBeGreaterThanOrEqual(170);
    expect(mains.length + soups.length + simples.length + cakes.length).toBeGreaterThan(1000);
  });

  it("affiche les prix de Fin Prêt du code, et ceux de l'accueil", () => {
    const [monthlyRow, yearlyRow] = bastaFr.compare.rows;
    const monthly = flat(monthlyRow!.finpret);
    const yearly = flat(yearlyRow!.finpret);
    expect(monthly).toBe(subscriptionFr.firstChargeAmounts.monthly);
    expect(yearly).toBe(subscriptionFr.firstChargeAmounts.yearly);
    expect(home.pricing.plans.map((p) => flat(p.price))).toEqual(["0 €", monthly, yearly]);
  });

  it("calcule juste le coût de douze mensualités, des deux côtés", () => {
    const [monthlyRow] = bastaFr.compare.rows;
    const [, twelveRow] = bastaFr.cost.rows;
    expect(amount(twelveRow![1]!)).toBeCloseTo(12 * amount(monthlyRow!.finpret), 2);
    expect(amount(twelveRow![2]!)).toBeCloseTo(12 * amount(monthlyRow!.basta), 2);
  });
});
