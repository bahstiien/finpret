import { describe, expect, it } from "vitest";
import { defaultSettings, toDietRules, toEquipment, toMenuSettings } from "@/lib/settings";
import { libraryFromSeed } from "./catalog/library";
import { rawSeed } from "./catalog/seed-files";
import { validateSeed } from "./catalog/validate";
import { generateWeek, weekRecipeIds } from "./compose";
import { swap } from "./edit";
import { createEnv } from "./env";
import { legacyPortions } from "./portions";
import { seededRandom } from "./random";
import type { DietRules, WeekPlan } from "./types";

/**
 * Régimes stricts : le moteur ne doit jamais chercher plus de plats de pâtes ou réconfort qu'il n'en existe
 * pour le foyer. Sinon il épuise tous ses essais avant d'assouplir : plusieurs secondes de calcul, pendant
 * lesquelles le serveur ne répond à personne.
 */

const LIB = libraryFromSeed(validateSeed(rawSeed).seed!);

/**
 * Plafond de tirages aléatoires d'un calcul, mesure du travail fait indépendante de la machine (une
 * génération normale en consomme moins de 100 000). Au-delà, le test s'arrête tout de suite.
 */
const MAX_DRAWS = 400_000;

function household(diet: Partial<DietRules>, seed = 1) {
  const s = defaultSettings();
  Object.assign(s.diet, diet);
  const random = seededRandom(seed);
  let draws = 0;
  const env = createEnv({
    lib: LIB,
    random: () => {
      if (++draws > MAX_DRAWS) throw new Error("calcul beaucoup trop long");
      return random();
    },
    diet: toDietRules(s),
    cakeTypes: s.menu.cake.types,
    equipment: toEquipment(s),
  });
  return { env, settings: toMenuSettings(s), resetDraws: () => (draws = 0) };
}

const PROFILES: [string, Partial<DietRules>][] = [
  ["sans gluten", { allergens: ["gluten"] }],
  ["sans lait", { allergens: ["lait"] }],
  ["sans gluten ni lait", { allergens: ["gluten", "lait"] }],
  ["végétarien sans lait", { diet: "vegetarien", allergens: ["lait"] }],
];
const SEASONS = ["2027-01-04", "2027-04-05", "2027-07-05", "2027-10-04"];

function generate(diet: Partial<DietRules>, start: string) {
  const { env, settings } = household(diet);
  const res = generateWeek({
    env,
    settings,
    start,
    previous: null,
    history: [],
    bank: [],
    portions: legacyPortions(),
    best: 12,
  });
  if (!res.ok) throw new Error("génération impossible");
  return { env, settings, res };
}

describe("génération pour les régimes stricts", () => {
  it.each(PROFILES)("%s : une semaine en peu d'essais, à chaque saison", (_, diet) => {
    for (const start of SEASONS) {
      const { env, res } = generate(diet, start);
      expect(res.dislikesIgnored).toBe(false);
      for (const g of res.week.groups) expect(env.allowed.has(g.id)).toBe(true);
    }
  });

  it("reste rapide quand l'historique ne laisse que des plats qui se gardent peu", () => {
    for (const first of SEASONS) {
      const { env, settings, resetDraws } = household({ diet: "vegetarien", allergens: ["lait"] }, 3);
      const history: string[][] = [];
      let previous: WeekPlan | null = null;
      for (let w = 0; w < 8; w++) {
        resetDraws();
        const start = new Date(Date.parse(first) + w * 7 * 86_400_000).toISOString().slice(0, 10);
        const res = generateWeek({
          env,
          settings: { ...settings, noRepeatWeeks: 6 },
          start,
          previous,
          history,
          bank: [],
          portions: legacyPortions(),
          best: 12,
        });
        if (!res.ok) throw new Error("génération impossible");
        previous = res.week;
        history.unshift(weekRecipeIds(res.week));
      }
    }
  });

  it("« Changer » reste rapide quand la semaine visait plus de pâtes que le régime n'en permet", () => {
    const { env, settings, res } = generate({ allergens: ["gluten"] }, SEASONS[0]!);
    // Semaine composée avant le passage au sans gluten : elle demande encore 2 plats de pâtes.
    const week: WeekPlan = { ...res.week, pastaNeed: 2 };
    for (let i = 0; i < week.groups.length; i++) expect(swap(env, week, settings, "main", i).ok).toBe(true);
  });
});
