import { replaceDish, setWeekend, slotEntity, toggleMeal } from "./edit";
import type { Env } from "./env";
import { buildSlots } from "./slots";
import type { WeekPlan } from "./types";
import { isRemoved } from "./week";
import { weekRecipeIds } from "./compose";

/** Première semaine d'un foyer : recette de départ et session courte. TypeScript pur (CLAUDE.md, règle 2). */

/** Plats de batch au plus dans une première session courte. */
export const SHORT_MAINS = 2;

/**
 * Créneaux à ne pas prévoir pour une première session courte : les premiers jours de la semaine, tant que les repas
 * gardés tiennent en `SHORT_MAINS` plats de batch. `null` si la semaine du foyer est déjà aussi courte.
 */
export function shortSkip(skip: readonly string[], light: number): string[] | null {
  const upTo = (n: number) => [
    ...new Set([
      ...skip,
      ...[1, 2, 3, 4, 5].filter((d) => d > n).flatMap((d) => [`${d}-lunch`, `${d}-dinner`]),
    ]),
  ];
  const full = buildSlots(light, 0, skip);
  if (full.groups.length + (full.soupDays.length ? 1 : 0) <= SHORT_MAINS) return null;
  for (let n = 4; n >= 1; n--) {
    const { groups } = buildSlots(0, 0, upTo(n));
    if (groups.length && groups.length <= SHORT_MAINS) return upTo(n);
  }
  return null;
}

/** La recette est au menu : plat, soupe, soir simple, goûter ou plat du jour même. */
export const isPlanned = (week: WeekPlan, id: string) =>
  [...weekRecipeIds(week), week.cake, ...Object.values(week.weekend ?? {})].includes(id);

/**
 * Retire les plats « le jour même » du lundi au vendredi, gardés d'un tirage précédent : le nouveau tirage prévoit déjà
 * ces repas. Le week-end choisi est conservé.
 */
export const withoutWeekdayPicks = (week: WeekPlan): WeekPlan => ({
  ...week,
  weekend: Object.fromEntries(Object.entries(week.weekend ?? {}).filter(([k]) => Number(k[0]) > 5)),
});

/**
 * Met la recette choisie avant l'inscription au menu tiré, à la place d'un plat du même type, sans créer de conflit
 * (régime, allergènes, conservation, deux repas de pâtes le même jour). Sans plat du même type (pas de soir simple par
 * défaut), elle remplace un dîner et se cuisine le jour même. Sans place possible, la semaine reste telle quelle.
 */
export function pinRecipe(env: Env, week: WeekPlan, id: string): WeekPlan {
  if (!env.allowed.has(id) || isPlanned(week, id)) return week;
  if (env.cakeById.has(id)) return week.cake ? { ...week, cake: id } : week;
  const spots = [
    ...week.groups.map((_, i) => ["main", i] as const),
    ["soup", 0] as const,
    ...week.simples.map((_, i) => ["simple", i] as const),
  ];
  for (const [kind, i] of spots) {
    const res = replaceDish(env, week, kind, i, id);
    if (res.ok && !res.warnings.pasta && !res.warnings.tooLate)
      return { ...res.week, kept: [...new Set([...(res.week.kept ?? []), id])] };
  }
  for (const day of [5, 4, 3, 2, 1]) {
    const k = `${day}-dinner`;
    if (isRemoved(week, day, "dinner") || !slotEntity(env, week, k)) continue;
    const res = setWeekend(env, toggleMeal(week, day, "dinner"), k, id);
    if (!res.busy && !res.pastaClash) return res.week;
  }
  return week;
}
