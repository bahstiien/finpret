import type { Env } from "./env";
import type { WeekPlan } from "./types";
import { ALL_SLOTS, isRemoved, slotMap, weekendItems } from "./week";

/**
 * Nutrition de la vue imprimable (§8.6) : totaux par jour et moyennes, par adulte, midi et soir, du lundi au
 * dimanche : repas du batch (week-end compris s'il est préparé pendant la session) et recettes cuisinées sur place.
 */

export type Macros = [kcal: number, protein: number, carbs: number, fat: number];

export const NUTRITION_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export type DayTotal = {
  m: Macros;
  /** Repas aux macros connues, comptés dans `m`. */
  meals: number;
  /** Repas sans valeurs nutritionnelles (import `mu`), absents de `m`. */
  unknown: number;
  /** Faux si un repas n'a que kcal et protéines (import : glucides et lipides enregistrés à 0). */
  full: boolean;
};

export function dayTotals(env: Env, w: WeekPlan): Record<number, DayTotal> {
  const map = slotMap(env, w);
  const fresh = new Map(weekendItems(env, w).map((x) => [x.k, x.r]));
  const tot: Record<number, DayTotal> = {};
  for (const d of NUTRITION_DAYS) tot[d] = { m: [0, 0, 0, 0], meals: 0, unknown: 0, full: true };
  for (const [d, meal] of ALL_SLOTS) {
    const k = `${d}-${meal}`;
    const s = map[k];
    const r = s && !isRemoved(w, d, meal) ? s.r : fresh.get(k);
    if (!r) continue;
    const day = tot[d]!;
    if (r.mu) {
      day.unknown++;
      continue;
    }
    day.meals++;
    if (r.m[2] === 0 && r.m[3] === 0) day.full = false;
    r.m.forEach((v, i) => (day.m[i] = (day.m[i] ?? 0) + v));
  }
  return tot;
}

/** Moyennes kcal et protéines par repas (un jour peut n'en avoir qu'un), sur les repas aux macros connues ; null s'il n'y en a aucun. */
export function mealAverages(env: Env, w: WeekPlan): { kcal: number; protein: number } | null {
  const days = Object.values(dayTotals(env, w));
  const meals = days.reduce((s, d) => s + d.meals, 0);
  if (!meals) return null;
  return {
    kcal: Math.round(days.reduce((s, d) => s + d.m[0], 0) / meals),
    protein: Math.round(days.reduce((s, d) => s + d.m[1], 0) / meals),
  };
}
