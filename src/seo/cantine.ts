import { groupsOf } from "@/engine/canteen";
import { displayName, labelOf, RECIPES } from "./catalog";
import type { RecipePhoto } from "./images";

/**
 * Réserve de l'outil « dîners selon la cantine » : dîners express faciles, proposés toute l'année. Calculée au build et
 * passée en props au composant client, qui ne doit jamais importer `./catalog` (il embarquerait tout le seed).
 */
export type CantineDinner = { slug: string; name: string; groups: string[]; photo: RecipePhoto | null };

export const CANTINE_DINNERS: readonly CantineDinner[] = RECIPES.filter(
  (r) => r.kind === "simple" && r.months === null && r.difficulty <= 2,
).map((r) => ({
  slug: r.slug,
  name: displayName(r),
  // Même règle que l'alerte doublon (`recipeGroups`) : nom et libellés d'ingrédients.
  groups: groupsOf([r.name, ...Object.keys(r.raw).map(labelOf)].join(" ")),
  photo: r.photo,
}));
