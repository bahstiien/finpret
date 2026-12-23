"use server";

import { ALLERGENS } from "@/engine/catalog/allergens";
import { allIngredientKeys, recipeAllergens, unknownAllergens } from "@/engine/catalog/derive";
import { fill, fmtQ } from "@/engine/format";
import { fr } from "@/i18n/fr";
import type { ActionResult } from "@/server/errors";
import { loadHouseholdContext } from "@/server/household-context";
import { requireHousehold } from "@/server/session";
import { engineEnvFor } from "@/server/weeks";

export type RecipeDetails = {
  /** Pour 4 portions, ex. « Riz : 240 g ». */
  ingredients: string[];
  steps: string[];
  allergens: string[];
  /** Ingrédients du foyer dont on ignore les allergènes. */
  unverifiedAllergens: string[];
};

/** Contenu d'une carte de Découvrir, lu à son ouverture : catalogue et recettes du foyer, consignes adaptées à ses appareils. */
export async function recipeDetailsAction(id: string): Promise<ActionResult<RecipeDetails>> {
  const { household } = await requireHousehold("/decouvrir");
  const env = await engineEnvFor(await loadHouseholdContext(household.id));
  const r = env.mainById.get(id) ?? env.soupById.get(id) ?? env.simpleById.get(id) ?? env.cakeById.get(id);
  if (!r) return { ok: false, error: fr.errors.generic };
  const keys = allIngredientKeys(r);
  const steps = "steps" in r ? r.steps : [...r.prep, ...r.blocks.flatMap((b) => b.a)];
  return {
    ok: true,
    data: {
      ingredients: Object.keys(r.ing).map(
        (k) => `${env.lib.ingredients[k]?.l ?? k} : ${fmtQ(env.lib, k, r.ing[k]!)}`,
      ),
      steps: steps.map((s) => fill(env.lib, s, r.ing, 1)),
      allergens: recipeAllergens(keys, env.lib.ingredients).map((a) => ALLERGENS[a]),
      unverifiedAllergens: unknownAllergens(keys, env.lib.ingredients).map(
        (k) => env.lib.ingredients[k]?.l ?? k,
      ),
    },
  };
}
