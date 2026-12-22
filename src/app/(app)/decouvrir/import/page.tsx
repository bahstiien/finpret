import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ImportScreen } from "@/components/discover/ImportScreen";
import { ingredientAllergens } from "@/engine/catalog/derive";
import { fromRecipe } from "@/engine/import/to-recipe";
import { urlFromShare } from "@/engine/import/url";
import { ORIGINS } from "@/engine/origins";
import { fr } from "@/i18n/fr";
import { FEATURES } from "@/lib/features";
import { toDietRules } from "@/lib/settings";
import { loadLibrary } from "@/server/catalog";
import { IMPORT_LIMIT, tierOf } from "@/server/entitlements";
import { importsUsed, loadOffer } from "@/server/entitlements-load";
import { loadHouseholdContext } from "@/server/household-context";
import { requireHousehold, withSession } from "@/server/session";

export const metadata: Metadata = { title: fr.recipeImport.title };

type Params = { url?: string; text?: string; title?: string; edit?: string };

/** Import d'une recette par lien (§8.8) ; aussi cible de partage du téléphone (`share_target`) et modification. */
export default async function ImportPage({ searchParams }: { searchParams: Promise<Params> }) {
  if (!FEATURES.recipeImport) notFound();
  const params = await searchParams;
  const { household } = await requireHousehold("/decouvrir/import");
  if (household.role === "viewer") redirect("/decouvrir");
  const { lib } = await loadLibrary(household.id);
  const { settings } = await loadHouseholdContext(household.id);
  const tier = tierOf(await loadOffer(household.id));
  const used = await withSession((db) => importsUsed(db, household.id));

  let edit: { id: string; form: ReturnType<typeof fromRecipe> } | null = null;
  if (params.edit) {
    const editId = params.edit;
    const data = await withSession((db) =>
      db
        .selectFrom("recipes")
        .select(["id", "kind", "data", "source_url", "source_name"])
        .where("id", "=", editId)
        .where("household_id", "=", household.id)
        .executeTakeFirst(),
    );
    if (!data || data.kind === "breakfast") redirect("/decouvrir");
    edit = {
      id: data.id,
      form: fromRecipe(
        data.kind,
        data.data as Record<string, unknown>,
        { url: data.source_url, name: data.source_name },
        lib.ingredients,
      ),
    };
  }

  const ingredients = Object.entries(lib.ingredients)
    .map(([key, g]) => ({
      key,
      label: g.l,
      unit: g.u,
      aisle: g.c,
      own: g.al !== undefined,
      allergens: ingredientAllergens(key, lib.ingredients),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));

  return (
    <ImportScreen
      initialUrl={edit ? "" : urlFromShare(params)}
      edit={edit}
      quota={{
        left: Math.max(0, IMPORT_LIMIT[tier] - used),
        limit: IMPORT_LIMIT[tier],
        upgradeTo: tier === "free" ? IMPORT_LIMIT.subscribed : null,
      }}
      householdAllergens={toDietRules(settings).allergens}
      ingredients={ingredients}
      aisles={[...lib.aisles, ["base", fr.recipeImport.toTaste]]}
      origins={Object.entries(ORIGINS).map(([code, o]) => [code, `${o.flag} ${o.name}`])}
    />
  );
}
