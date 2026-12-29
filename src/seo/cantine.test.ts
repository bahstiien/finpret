import { describe, expect, it } from "vitest";
import { dinnersFor, readCanteenWeek } from "@/engine/canteen-dinners";
import { cantineFr } from "@/i18n/cantine";
import { CANTINE_DINNERS } from "./cantine";
import { DESCRIPTION_MAX, fitTitle, TITLE_MAX } from "./meta";
import { seoPaths } from "./paths";

describe("page « dîners selon la cantine »", () => {
  it("a une réserve de dîners assez large, sans doublon", () => {
    expect(CANTINE_DINNERS.length).toBeGreaterThan(100);
    expect(new Set(CANTINE_DINNERS.map((d) => d.slug)).size).toBe(CANTINE_DINNERS.length);
    expect(new Set(CANTINE_DINNERS.map((d) => d.name)).size).toBe(CANTINE_DINNERS.length);
  });

  it("propose un dîner pour chaque midi de l'exemple", () => {
    const week = readCanteenWeek(cantineFr.tool.example, "2027-01-04");
    expect(week.map((l) => l.day)).toEqual([1, 2, 4, 5]);
    for (const pick of dinnersFor(week, CANTINE_DINNERS)) {
      expect(pick.groups.length).toBeGreaterThan(0);
      expect(pick.dinner).not.toBeNull();
    }
  });

  it("respecte les longueurs et entre au sitemap", () => {
    expect(fitTitle(cantineFr.metaTitle).length).toBeLessThanOrEqual(TITLE_MAX);
    expect(cantineFr.metaDescription.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(seoPaths().map((p) => p.path)).toContain("/menu-de-la-semaine/cantine");
  });
});
