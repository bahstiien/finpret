import { describe, expect, it } from "vitest";
import { LIB } from "../../tests/legacy/fixtures";
import { generateWeek } from "./compose";
import { createEnv } from "./env";
import { dayTotals, mealAverages } from "./nutrition";
import { seededRandom } from "./random";
import { DEFAULT_MENU_SETTINGS } from "./types";

const week = (weekendBatch: boolean) => {
  const env = createEnv({ lib: LIB, random: seededRandom(4) });
  const res = generateWeek({
    env,
    settings: { ...DEFAULT_MENU_SETTINGS, weekendBatch },
    start: "2027-03-01",
    previous: null,
    history: [],
    bank: [],
  });
  if (!res.ok) throw new Error("génération impossible");
  return { env, w: res.week };
};

describe("nutrition de la semaine imprimable", () => {
  it("compte samedi et dimanche quand le week-end est préparé pendant la session", () => {
    const { env, w } = week(true);
    const tot = dayTotals(env, w);
    expect(tot[6]!.meals).toBeGreaterThan(0);
    expect(tot[7]!.meals).toBeGreaterThan(0);
    expect(mealAverages(env, w)!.kcal).toBeGreaterThan(300);
  });

  it("compte les recettes du week-end cuisinées sur place", () => {
    const { env, w } = week(false);
    expect(dayTotals(env, w)[6]!.m[0]).toBe(0);
    const simple = LIB.simples[0]!;
    const withFresh = { ...w, weekend: { "6-dinner": simple.id } };
    expect(dayTotals(env, withFresh)[6]!.m[0]).toBe(simple.m[0]);
  });

  it("moyenne par repas : un jour à un seul repas ne la fait pas baisser", () => {
    const { env, w } = week(false);
    const simple = LIB.simples[0]!;
    const only = { ...w, groups: [], soup: null, simples: [], bank: [], weekend: { "6-dinner": simple.id } };
    expect(mealAverages(env, only)).toEqual({ kcal: simple.m[0], protein: simple.m[1] });
    expect(mealAverages(env, { ...only, weekend: {} })).toBeNull();
  });

  it("signale les recettes importées aux macros absentes ou incomplètes", () => {
    const { env, w } = week(false);
    const [a, b] = LIB.simples;
    const only = {
      ...w,
      groups: [],
      soup: null,
      simples: [],
      bank: [],
      weekend: { "6-lunch": a!.id, "6-dinner": b!.id },
    };
    env.simpleById.set(b!.id, { ...b!, m: [0, 0, 0, 0], mu: true });
    expect(dayTotals(env, only)[6]).toEqual({ m: a!.m, meals: 1, unknown: 1, full: true });
    expect(mealAverages(env, only)!.kcal).toBe(a!.m[0]);
    env.simpleById.set(b!.id, { ...b!, m: [500, 30, 0, 0] });
    expect(dayTotals(env, only)[6]).toMatchObject({ meals: 2, unknown: 0, full: false });
  });
});
