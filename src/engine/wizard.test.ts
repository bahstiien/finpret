import { describe, expect, it } from "vitest";
import { LIB } from "../../tests/legacy/fixtures";
import { generateWeek } from "./compose";
import { createEnv } from "./env";
import { seededRandom } from "./random";
import { DEFAULT_MENU_SETTINGS } from "./types";
import { removeDish, restoreDish } from "./edit";
import { applyWizard, skippedSlots, type WizardInput } from "./wizard";

const defaults = { a: 2, c: 2 };
const weekdays = Object.fromEntries(
  [1, 2, 3, 4, 5].flatMap((d) =>
    (["lunch", "dinner"] as const).map((m) => [`${d}-${m}`, { ...defaults, fresh: false }]),
  ),
);

function week(skip: string[] = []) {
  const env = createEnv({ lib: LIB, random: seededRandom(3) });
  const res = generateWeek({
    env,
    settings: { ...DEFAULT_MENU_SETTINGS, skip },
    start: "2027-03-01",
    previous: null,
    history: [],
    bank: [],
  });
  if (!res.ok) throw new Error("génération impossible");
  return { env, plan: res.week };
}

describe("tunnel nouvelle semaine", () => {
  it("les créneaux non cochés sont ceux à passer au générateur", () => {
    expect(skippedSlots(weekdays)).toEqual(["6-lunch", "6-dinner", "7-lunch", "7-dinner"]);
    expect(skippedSlots({ ...weekdays, "3-dinner": undefined } as never)).toContain("3-dinner");
  });

  it("des convives différents du foyer sont enregistrés, les autres non", () => {
    const { env, plan } = week();
    const input: WizardInput = { defaults, slots: { ...weekdays, "2-dinner": { a: 4, c: 0, fresh: false } } };
    const w = applyWizard(env, plan, input);
    expect(w.guests).toEqual({ "2-dinner": { a: 4, c: 0 } });
  });

  it("« le jour même » sort un plat de batch du créneau", () => {
    const { env, plan } = week();
    const g = plan.groups[0]!.meals[0]!;
    const k = `${g.day}-${g.meal}`;
    const w = applyWizard(env, plan, { defaults, slots: { ...weekdays, [k]: { ...defaults, fresh: true } } });
    expect(w.removed).toContain(k);
    expect(w.weekend?.[k]).toBe(plan.groups[0]!.id);
  });

  it("week-end : seuls les créneaux cochés reçoivent une idée", () => {
    const { env, plan } = week();
    const w = applyWizard(env, plan, {
      defaults,
      slots: { ...weekdays, "6-dinner": { ...defaults, fresh: false } },
    });
    expect(Object.keys(w.weekend ?? {}).filter((k) => /^[67]-/.test(k))).toEqual(["6-dinner"]);
  });

  it("aucun week-end coché : rien n'est ajouté", () => {
    const { env, plan } = week();
    expect(applyWizard(env, plan, { defaults, slots: weekdays }).weekend ?? {}).toEqual(plan.weekend ?? {});
  });

  it("supprimer un plat retire ses repas, une soupe ou un soir simple sort du plan", () => {
    const { plan } = week();
    const main = removeDish(plan, "main", 0)!;
    for (const m of plan.groups[0]!.meals) expect(main.removed).toContain(`${m.day}-${m.meal}`);
    expect(removeDish(plan, "soup", 0)!.soup).toBeNull();
    const withSimple = { ...plan, simples: [{ day: 2, id: "x" }, ...plan.simples] };
    expect(removeDish(withSimple, "simple", 0)!.simples).toHaveLength(plan.simples.length);
    expect(removeDish({ ...plan, simples: [] }, "simple", 0)).toBeNull();
    expect(removeDish(plan, "main", 99)).toBeNull();
  });

  it("annuler une suppression remet le menu à l'identique, sauf si le créneau est repris", () => {
    const { env, plan } = week();
    const full = {
      ...plan,
      simples: [{ day: 5, id: "x" }],
      kept: [plan.groups[0]!.id, plan.soup!.id],
      locked: [],
    };
    full.soup = { ...plan.soup!, days: [1] };
    full.groups = plan.groups.map((g) => ({
      ...g,
      meals: g.meals.filter((m) => m.meal === "lunch" || ![1, 5].includes(m.day)),
    }));
    const sorted = (p: typeof plan) => ({ ...p, kept: [...(p.kept ?? [])].sort() });
    for (const kind of ["main", "soup", "simple"] as const) {
      expect(sorted(restoreDish(env, removeDish(full, kind, 0)!)!), kind).toEqual(sorted(full));
    }
    const m = full.groups[0]!.meals[0]!;
    const gone = removeDish(full, "main", 0)!;
    expect(restoreDish(env, { ...gone, weekend: { [`${m.day}-${m.meal}`]: "y" } })).toBeNull();
    const noSoup = removeDish(full, "soup", 0)!;
    expect(restoreDish(env, { ...noSoup, simples: [...noSoup.simples, { day: 1, id: "x" }] })).toBeNull();
    expect(restoreDish(env, full)).toBeNull();
  });
});
