import { daysLeft, isUrgent } from "@/engine/antigaspi";
import { fmtQ, fmtRaw } from "@/engine/format";
import { pantryStep } from "@/engine/stock";
import type { Env } from "@/engine/env";
import type { HouseholdContext } from "@/server/household-context";

/** Lignes du garde-manger pour l'écran « Qu'as-tu à utiliser ? » : dates courtes d'abord. */
export function pantryRows(ctx: HouseholdContext, env: Env, today: string) {
  const lib = env.lib;
  const qtyText = (k: string, q: number) => {
    const u = lib.ingredients[k]?.u;
    return u === "g" || u === "ml" ? fmtRaw(lib, k, q) : fmtQ(lib, k, q);
  };
  return Object.entries(ctx.pantry)
    .filter(([k]) => lib.ingredients[k])
    .map(([k, qty]) => {
      const g = lib.ingredients[k]!;
      const useBy = ctx.useBy[k] ?? null;
      const left = useBy ? daysLeft(useBy, today) : null;
      return {
        key: k,
        label: g.l,
        unit: g.u,
        qty,
        step: pantryStep(g, qty ?? 0),
        display: qty === null ? null : qtyText(k, qty),
        useBy,
        // Jours restants (négatif si dépassée) ; null sans date ou si elle est lointaine.
        daysLeft: useBy && isUrgent(useBy, today) ? left : null,
      };
    })
    .sort(
      (a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || a.label.localeCompare(b.label, "fr"),
    );
}

/** Ingrédients encore absents du garde-manger, pour le sélecteur d'ajout. */
export function pantryChoices(ctx: HouseholdContext, env: Env) {
  return Object.entries(env.lib.ingredients)
    .filter(([k]) => !(k in ctx.pantry))
    .map(([key, g]) => ({ key, label: g.l }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
}
