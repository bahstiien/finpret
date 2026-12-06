import { describe, expect, it } from "vitest";
import { LIB } from "../../tests/legacy/fixtures";
import { generateWeek, pastaClash, weekRecipeIds, weekScore } from "./compose";
import { createEnv } from "./env";
import { seededRandom } from "./random";
import { DEFAULT_MENU_SETTINGS } from "./types";

function run(
  seed: number,
  best: number,
  start = "2027-03-01",
  history: string[][] = [],
  extra: Partial<Parameters<typeof createEnv>[0]> = {},
) {
  const env = createEnv({ lib: LIB, random: seededRandom(seed), ...extra });
  const res = generateWeek({
    env,
    settings: DEFAULT_MENU_SETTINGS,
    start,
    previous: null,
    history,
    bank: [],
    best,
  });
  if (!res.ok) throw new Error("génération impossible");
  return { env, week: res.week };
}

describe("meilleure semaine sur K", () => {
  it("à graine égale, ne fait jamais moins bien que la première semaine valide, et reste valide", () => {
    let better = 0;
    for (let seed = 1; seed <= 30; seed++) {
      for (const start of ["2027-03-01", "2027-07-05", "2027-11-01"]) {
        const first = run(seed, 1, start);
        const top = run(seed, 12, start);
        const a = weekScore(first.env, first.week);
        const b = weekScore(top.env, top.week);
        expect(b).toBeGreaterThanOrEqual(a);
        if (b > a) better++;
        expect(pastaClash(top.env, top.week)).toBe(false);
      }
    }
    expect(better).toBeGreaterThan(45);
  });

  it("garde de la variété d'une graine à l'autre", () => {
    const ids = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) for (const g of run(seed, 12).week.groups) ids.add(g.id);
    expect(ids.size).toBeGreaterThan(30);
  });

  it("évite les recettes servies il y a peu, même hors de la fenêtre d'exclusion", () => {
    let total = 0;
    let repeated = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const ids = weekRecipeIds(run(seed, 12).week);
      // Il y a 4 semaines : hors de la fenêtre stricte (3 semaines), seule la pénalité joue.
      const again = weekRecipeIds(run(seed, 12, "2027-03-01", [[], [], [], ids]).week);
      total += ids.length;
      repeated += again.filter((id) => ids.includes(id)).length;
    }
    expect(repeated).toBeLessThan(total * 0.3);
  });

  it("compte les retours du foyer : un plat à refaire rend la semaine plus intéressante", () => {
    const { env, week } = run(3, 12);
    const id = week.groups[0]!.id;
    const liked = createEnv({ lib: LIB, random: seededRandom(3), ratings: { [id]: 1 } });
    expect(weekScore(liked, week)).toBeGreaterThan(weekScore(env, week));
  });
});
