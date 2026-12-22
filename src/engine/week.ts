import type { Cake, Main, Simple, Soup } from "./catalog/schema";
import { anyRecipe, bankRecipe, type Env } from "./env";
import { monthOf } from "./compose";
import { mealPd, type PortionModel } from "./portions";
import { resolve } from "./season";
import type { Meal, Resolved, Slot, WeekPlan } from "./types";

/** Lecture d'une semaine : repas actifs, portions, dates (port de slotMap, activeMains, activeSoup, activeSimples, weekendItems). */

export const isRemoved = (w: Pick<WeekPlan, "removed">, day: number, meal: Meal) =>
  w.removed.includes(`${day}-${meal}`);

const DAY_MS = 86400000;
/** Date du jour `i` de la semaine (1 = lundi, 0 = dimanche de la session). */
export const dayDate = (w: Pick<WeekPlan, "start">, i: number) =>
  new Date(Date.parse(`${w.start}T12:00:00Z`) + (i - 1) * DAY_MS);
const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" });
/** « lundi » ; le jour 0 est le dimanche de la session. */
export const dayShort = (w: Pick<WeekPlan, "start">, i: number) =>
  i < 1 ? "dimanche" : weekday.format(dayDate(w, i));
export const mealLabel = (w: Pick<WeekPlan, "start">, m: Slot) =>
  `${dayShort(w, m.day)} ${m.meal === "lunch" ? "midi" : "soir"}`;

export type SlotEntry =
  | { kind: "main"; i: number; r: Resolved<Main> }
  | { kind: "soup"; r: Resolved<Soup> }
  | { kind: "simple"; i: number; r: Simple }
  | { kind: "bank"; i: number; r: Resolved<Main | Soup> };

/** Recette de chaque créneau préparé pendant la session (du lundi au vendredi, et le week-end s'il en fait partie). */
export function slotMap(env: Env, w: WeekPlan): Record<string, SlotEntry> {
  const m = monthOf(w.start);
  const map: Record<string, SlotEntry> = {};
  w.groups.forEach((g, i) => {
    const base = env.mainById.get(g.id);
    if (!base) return;
    const r = resolve(env, base, m);
    g.meals.forEach((x) => (map[`${x.day}-${x.meal}`] = { kind: "main", i, r }));
  });
  if (w.soup) {
    const base = env.soupById.get(w.soup.id);
    if (base) {
      const r = resolve(env, base, m);
      w.soup.days.forEach((d) => (map[`${d}-dinner`] = { kind: "soup", r }));
    }
  }
  w.simples.forEach((s, i) => {
    const r = env.simpleById.get(s.id);
    if (r) map[`${s.day}-dinner`] = { kind: "simple", i, r };
  });
  (w.bank ?? []).forEach((s, i) => {
    const r = bankRecipe(env, s.id);
    if (r) map[`${s.day}-${s.meal}`] = { kind: "bank", i, r };
  });
  return map;
}

export function activeMains(env: Env, w: WeekPlan, pm: PortionModel) {
  const m = monthOf(w.start);
  return w.groups.flatMap((g, i) => {
    const base = env.mainById.get(g.id);
    if (!base) return [];
    const meals = g.meals.filter((x) => !isRemoved(w, x.day, x.meal));
    const P = meals.reduce((s, x) => s + mealPd(w, pm, x.day, x.meal), 0);
    const doubled = (w.doubles ?? []).includes(i) && base.freeze;
    return [{ i, r: resolve(env, base, m), meals, allMeals: g.meals, P, doubled, cookP: doubled ? P * 2 : P }];
  });
}

export function activeSoup(env: Env, w: WeekPlan, pm: PortionModel) {
  if (!w.soup) return null;
  const base = env.soupById.get(w.soup.id);
  if (!base) return null;
  const days = w.soup.days.filter((d) => !isRemoved(w, d, "dinner"));
  return {
    r: resolve(env, base, monthOf(w.start)),
    days,
    P: days.reduce((s, d) => s + mealPd(w, pm, d, "dinner"), 0),
  };
}

export const activeSimples = (env: Env, w: WeekPlan) =>
  w.simples.flatMap((s, i) => {
    const r = env.simpleById.get(s.id);
    return r ? [{ i, day: s.day, r, on: !isRemoved(w, s.day, "dinner") }] : [];
  });

export const activeCake = (env: Env, w: WeekPlan, cakeOn: boolean): Cake | null =>
  cakeOn && w.cake && (env.allowed.has(w.cake) || env.missing.has(w.cake)) ? (env.cakeById.get(w.cake) ?? null) : null;

export const WEEKEND_SLOTS: [number, Meal][] = [
  [6, "lunch"],
  [6, "dinner"],
  [7, "lunch"],
  [7, "dinner"],
];

/** Tous les créneaux de la semaine, du lundi midi au dimanche soir. */
export const ALL_SLOTS: [number, Meal][] = [1, 2, 3, 4, 5, 6, 7].flatMap((d) =>
  (["lunch", "dinner"] as const).map((m): [number, Meal] => [d, m]),
);

/**
 * Créneau occupé par le batch (plat, soupe, soir simple, réserve ; le week-end aussi quand il est préparé pendant
 * la session) et non retiré : une recette choisie à la main ne peut pas s'y ajouter.
 */
export const batchBusy = (env: Env, w: WeekPlan, d: number, meal: Meal) =>
  !!slotMap(env, w)[`${d}-${meal}`] && !isRemoved(w, d, meal);

/** Le batch de la semaine couvre aussi samedi ou dimanche (option « week-end dans la session »). */
export const batchWeekend = (w: Pick<WeekPlan, "groups">) =>
  w.groups.some((g) => g.meals.some((m) => m.day > 5));

/**
 * Recettes cuisinées le jour même (`w.weekend`) : le week-end, ou un créneau de semaine vide ou retiré où la
 * recette a été choisie à la main. Un créneau repris par le batch entre-temps ignore la recette choisie.
 */
export function weekendItems(env: Env, w: WeekPlan) {
  const m = monthOf(w.start);
  return ALL_SLOTS.flatMap(([d, meal]) => {
    const id = w.weekend?.[`${d}-${meal}`];
    const base = id ? anyRecipe(env, id) : null;
    if (!base || batchBusy(env, w, d, meal)) return [];
    return [{ d, m: meal, k: `${d}-${meal}`, id: id!, r: resolve(env, base, m) }];
  });
}
