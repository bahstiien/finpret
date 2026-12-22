import { describe, expect, it } from "vitest";
import { LIB } from "../../tests/legacy/fixtures";
import { generateWeek, weekRecipeIds } from "./compose";
import { createEnv } from "./env";
import { seededRandom } from "./random";
import { isPlanned, pinRecipe, SHORT_MAINS, shortSkip, withoutWeekdayPicks } from "./starter";
import { type DietRules, DEFAULT_MENU_SETTINGS } from "./types";

function week(seed: number, skip: string[] = [], diet?: DietRules, short = false) {
  const env = createEnv({ lib: LIB, random: seededRandom(seed), diet });
  const res = generateWeek({
    env,
    settings: { ...DEFAULT_MENU_SETTINGS, skip, ...(short && { light: 0, comfort: 0 as const, pasta: 0 }) },
    start: "2027-01-04",
    previous: null,
    history: [],
    bank: [],
  });
  if (!res.ok) throw new Error("génération impossible");
  return { env, plan: res.week };
}
const slots = (meal: string) => [1, 2, 3, 4, 5].map((d) => `${d}-${meal}`);

describe("première session courte", () => {
  it("garde le début de semaine : 2 plats de batch, 4 repas, ni soupe ni soir simple", () => {
    const skip = shortSkip([], 2)!;
    for (let seed = 1; seed <= 5; seed++) {
      const { plan } = week(seed, skip, undefined, true);
      expect(plan.groups).toHaveLength(SHORT_MAINS);
      expect(plan.groups.flatMap((g) => g.meals)).toHaveLength(4);
      expect(plan.soup).toBeNull();
      expect(plan.simples).toEqual([]);
    }
  });

  it("respecte les créneaux déjà décochés par le foyer", () => {
    const skip = shortSkip(slots("lunch"), 2)!;
    expect(skip).toEqual(expect.arrayContaining(slots("lunch")));
    expect(week(1, skip, undefined, true).plan.groups).toHaveLength(2);
  });

  it("n'est pas proposée quand la semaine est déjà aussi courte", () => {
    expect(shortSkip([...slots("lunch"), "3-dinner", "4-dinner", "5-dinner"], 0)).toBeNull();
  });
});

describe("recette choisie avant l'inscription", () => {
  const planned = (id: string, diet?: DietRules) =>
    [1, 2, 3, 4, 5].map((seed) => {
      const { env, plan } = week(seed, [], diet);
      const w = pinRecipe(env, plan, id);
      return { plan, w, ids: weekRecipeIds(w) };
    });

  it("prend la place d'un plat du même type, une seule fois, et elle est gardée", () => {
    for (const { plan, w, ids } of planned("poulet_citron")) {
      expect(ids.filter((x) => x === "poulet_citron")).toHaveLength(1);
      expect(ids).toHaveLength(weekRecipeIds(plan).length);
      if (!weekRecipeIds(plan).includes("poulet_citron")) expect(w.kept).toContain("poulet_citron");
    }
  });

  it("vaut aussi pour une soupe, un soir simple et un goûter", () => {
    for (const { ids } of planned("veloute_poireau")) expect(ids).toContain("veloute_poireau");
    for (const { w } of planned("omelette")) {
      expect(isPlanned(w, "omelette")).toBe(true);
      // Cuisinée le jour même : le plat prévu ce soir-là est retiré, pas doublé.
      const [k] = Object.entries(w.weekend ?? {}).find(([, id]) => id === "omelette")!;
      expect(w.removed).toContain(k);
    }
    for (const { w } of planned("c_banane")) expect(w.cake).toBe("c_banane");
  });

  it("un nouveau tirage repart sans le plat du jour même, mais garde le week-end", () => {
    const { plan } = week(1);
    const w = withoutWeekdayPicks({ ...plan, weekend: { "5-dinner": "omelette", "6-lunch": "chili" } });
    expect(w.weekend).toEqual({ "6-lunch": "chili" });
  });

  it("laisse la semaine intacte si le régime l'exclut ou si elle n'existe pas", () => {
    const veg: DietRules = { diet: "vegetarien", allergens: [], refused: [] };
    for (const { plan, w } of planned("poulet_citron", veg)) expect(w).toBe(plan);
    for (const { plan, w } of planned("inconnue")) expect(w).toBe(plan);
  });
});
