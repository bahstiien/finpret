import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { MEALIME_PATH, mealimeFr } from "@/i18n/mealime";
import { DESCRIPTION_MAX, TITLE_MAX } from "@/seo/meta";
import { can, type Feature, type HouseholdOffer } from "@/server/entitlements";

const free: HouseholdOffer = { plan: "free", status: "", trialEndsAt: null, associationId: null };

describe("page alternative à Mealime", () => {
  it("title et description dans les limites", () => {
    expect(mealimeFr.metaTitle.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(mealimeFr.metaDescription.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it("entre au sitemap", () => {
    expect(sitemap().map((e) => e.url)).toContain(`https://finpret.app${MEALIME_PATH}`);
  });

  it("dit vrai sur ce qui est gratuit et ce qui est payant", () => {
    const gratuit: Feature[] = ["menu.generate", "shopping", "session"];
    const payant: Feature[] = [
      "menu.move",
      "menu.guests",
      "pantry",
      "notifications.meals",
      "print",
      "canteen",
      "canteen.alert",
    ];
    for (const f of gratuit) expect(can(free, f), f).toBe(true);
    for (const f of payant) expect(can(free, f), f).toBe(false);
    expect(can({ ...free, associationId: "a" }, "canteen")).toBe(true);
  });
});
