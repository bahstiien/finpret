import { type Env } from "./env";
import { setFresh, setGuests, suggestWeekend } from "./edit";
import type { Guests, Meal, WeekPlan } from "./types";
import { batchWeekend, WEEKEND_SLOTS } from "./week";

/** Un repas prévu dans le tunnel « nouvelle semaine » : convives et cuisine « le jour même ». */
export type WizardSlot = { a: number; c: number; fresh: boolean };
/** Créneaux cochés (`"3-dinner"`), les autres ne sont pas prévus. */
export type WizardInput = { slots: Record<string, WizardSlot>; defaults: Guests };

/** Créneaux décochés, à passer au générateur (`MenuSettings.skip`). */
export const skippedSlots = (slots: WizardInput["slots"]) =>
  Array.from({ length: 7 }, (_, d) => (["lunch", "dinner"] as const).map((m) => `${d + 1}-${m}`))
    .flat()
    .filter((k) => !slots[k]);

/**
 * Applique à la semaine tirée ce que le générateur ne prend pas en entrée : week-end coché (cuisiné le jour même),
 * convives par repas et plats « le jour même ». Les décochés de semaine sont déjà exclus du tirage (`skippedSlots`).
 */
export function applyWizard(env: Env, week: WeekPlan, input: WizardInput): WeekPlan {
  let w = week;
  // Week-end hors session : les créneaux cochés reçoivent une idée, les autres restent vides.
  if (!batchWeekend(w) && WEEKEND_SLOTS.some(([d, m]) => input.slots[`${d}-${m}`])) {
    w = suggestWeekend(env, w).week;
    w = structuredClone(w);
    for (const [d, m] of WEEKEND_SLOTS) if (!input.slots[`${d}-${m}`]) delete w.weekend?.[`${d}-${m}`];
  }
  const fresh: string[] = [];
  for (const [k, s] of Object.entries(input.slots)) {
    const [d, m] = k.split("-") as [string, Meal];
    if (s.a !== input.defaults.a || s.c !== input.defaults.c)
      w = setGuests(w, Number(d), m, { a: s.a, c: s.c });
    if (s.fresh) fresh.push(k);
  }
  return fresh.length ? setFresh(env, w, fresh, true) : w;
}
