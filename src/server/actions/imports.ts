"use server";

import { randomUUID } from "node:crypto";
import { type Insertable, sql } from "kysely";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Allergen } from "@/engine/catalog/allergens";
import { dietTags, recipeAllergens } from "@/engine/catalog/derive";
import { isSeasoning } from "@/engine/import/allergen-words";
import { buildDraft, type ImportDraft, quality } from "@/engine/import/classify";
import { BUILTIN_SYNONYMS, householdIngredientKey } from "@/engine/import/match";
import { type ImportForm, importFormSchema, toRecipe } from "@/engine/import/to-recipe";
import { siteName } from "@/engine/import/url";
import { fr } from "@/i18n/fr";
import { FEATURES } from "@/lib/features";
import { loadLibrary } from "@/server/catalog";
import { json } from "@/server/db";
import type { HouseholdIngredients } from "@/server/db.types";
import { can } from "@/server/entitlements";
import { importsUsed, loadOffer } from "@/server/entitlements-load";
import type { ActionResult } from "@/server/errors";
import { allow } from "@/server/rate-limit";
import { extractRecipe, extractWithModel, fetchRecipePage, rewriteSteps } from "@/server/recipe-fetch";
import { getUser, requireHousehold, withSession } from "@/server/session";

/** Import de recette par lien (§8.8) : analyse, puis enregistrement après validation par l'utilisateur. */

const t = fr.recipeImport;

/** Pages lues par heure et par foyer : freine les rafales, en plus de la limite du mois. */
const READS_PER_HOUR = 10;

async function editor() {
  if (!FEATURES.recipeImport) return null;
  const { household } = await requireHousehold("/decouvrir/import");
  return household.role === "viewer" ? null : household;
}

export type AnalyzeResult = ActionResult<{
  importId: string;
  draft: ImportDraft;
  method: "jsonld" | "microdata" | "llm";
  rewritten: boolean;
  quality: { matched: number; total: number };
}>;

export async function analyzeImport(rawUrl: string): Promise<AnalyzeResult> {
  const household = await editor();
  if (!household) return { ok: false, error: fr.errors.forbidden };
  const url = z.string().trim().min(1).max(2000).safeParse(rawUrl);
  if (!url.success) return { ok: false, error: t.errors.blocked };

  if (!allow(`import:${household.id}`, READS_PER_HOUR, 3_600_000))
    return { ok: false, error: t.errors.tooMany };

  // Place réservée avant de lire la page : un foyer à sa limite ne fait travailler ni le serveur ni l'IA.
  const offer = await loadOffer(household.id);
  const row = await withSession(async (db) => {
    await sql`select pg_advisory_xact_lock(hashtext(${`imports:${household.id}`}))`.execute(db);
    if (!can(offer, "recipe.import", { used: await importsUsed(db, household.id) })) return null;
    return db
      .insertInto("recipe_imports")
      .values({ household_id: household.id, url: url.data })
      .returning("id")
      .executeTakeFirstOrThrow();
  });
  if (!row) return { ok: false, error: t.errors.quota };
  const fail = async (key: keyof typeof t.errors) => {
    await withSession((db) =>
      db
        .updateTable("recipe_imports")
        .set({ status: "failed", error: key })
        .where("id", "=", row.id)
        .execute(),
    );
    return { ok: false as const, error: t.errors[key] };
  };
  // Un échec, lien refusé compris, ne compte pas dans le quota.
  const page = await fetchRecipePage(url.data);
  if (!page.ok) return fail(page.error);

  let method: "jsonld" | "microdata" | "llm";
  let recipe;
  let steps: string[] = [];
  const structured = extractRecipe(page.html);
  if (structured) {
    method = structured.method;
    recipe = structured.recipe;
    steps = await rewriteSteps(recipe.name, recipe.instructions);
  } else {
    const fromModel = await extractWithModel(page.html);
    if (!fromModel) return fail("no_recipe");
    method = "llm";
    recipe = fromModel.recipe;
    steps = fromModel.steps;
  }

  const { lib } = await loadLibrary(household.id);
  const { synonyms, own } = await withSession(async (db) => ({
    synonyms: await db.selectFrom("ingredient_synonyms").select(["synonym", "ingredient_key"]).execute(),
    own: await db
      .selectFrom("household_ingredients")
      .select(["key", "synonyms"])
      .where("household_id", "=", household.id)
      .execute(),
  }));
  const allSynonyms: Record<string, string> = { ...BUILTIN_SYNONYMS };
  for (const s of synonyms) allSynonyms[s.synonym] = s.ingredient_key;
  for (const h of own) for (const s of h.synonyms) allSynonyms[s] = h.key;

  const draft = buildDraft({
    recipe,
    url: page.finalUrl.toString(),
    sourceName: siteName(page.finalUrl, recipe.siteName),
    lib,
    synonyms: allSynonyms,
  });
  draft.steps = steps;
  await withSession((db) =>
    db
      .updateTable("recipe_imports")
      .set({ status: "parsed", method, raw_ingredients: recipe.ingredients.slice(0, 60) })
      .where("id", "=", row.id)
      .execute(),
  );
  return {
    ok: true,
    data: { importId: row.id, draft, method, rewritten: steps.length > 0, quality: quality(draft.lines) },
  };
}

const saveSchema = z.object({
  importId: z.uuid().nullable(),
  editId: z
    .string()
    .regex(/^imp_[a-z0-9]+$/)
    .nullable(),
  form: importFormSchema,
  plan: z.boolean(),
});

export type SaveResult = ActionResult<{ id: string; message: string }>;

export async function saveImport(input: {
  importId: string | null;
  editId: string | null;
  form: ImportForm;
  plan: boolean;
}): Promise<SaveResult> {
  const household = await editor();
  if (!household) return { ok: false, error: fr.errors.forbidden };
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.errors.invalid };
  const { importId, editId, form } = parsed.data;
  const { lib } = await loadLibrary(household.id);

  // Ingrédients sans équivalent au catalogue : créés pour le foyer (rayon deviné, modifiable à l'écran).
  const ingredients = { ...lib.ingredients };
  const created: Insertable<HouseholdIngredients>[] = [];
  const answered: { key: string; allergens: Allergen[] | null }[] = [];
  const keys = form.lines.map((line) => {
    const known = line.key && ingredients[line.key] ? line.key : null;
    if (!known && line.toTaste && isSeasoning(line.label)) return null;
    const key = known ?? householdIngredientKey(household.id, line.label);
    const { allergens } = line;
    const existing = ingredients[key];
    if (!existing) {
      const aisle = line.aisle === "base" ? "divers" : line.aisle;
      ingredients[key] = { l: line.label, u: line.unit, c: aisle, al: allergens };
      created.push({
        key,
        household_id: household.id,
        label: line.label,
        unit: line.unit,
        aisle,
        synonyms: line.original ? [line.label.toLowerCase()] : [],
        allergens,
      });
    } else if (existing.al !== undefined && (known || allergens)) {
      // Réponse donnée ou corrigée sur un ingrédient du foyer : elle vaut pour toutes ses recettes.
      ingredients[key] = { ...existing, al: allergens };
      answered.push({ key, allergens });
    }
    return key;
  });

  const { kind, data } = toRecipe(form, keys);
  const ingKeys = Object.keys(data.ing);
  if (!ingKeys.length) return { ok: false, error: t.errors.invalid };
  const row = {
    kind,
    data: json(data),
    origin: "o" in data ? data.o : null,
    protein: form.protein,
    months: data.months ?? null,
    diet_tags: dietTags(ingKeys, form.protein) as string[],
    allergens: recipeAllergens(ingKeys, ingredients) as string[],
    source_url: form.sourceUrl,
    source_name: form.sourceName,
    status: "validated" as const,
  };

  const id = editId ?? `imp_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const me = await getUser();
  // Une seule transaction : pas de recette enregistrée derrière un message d'erreur.
  let saved: boolean;
  try {
    saved = await withSession(async (db) => {
      if (created.length)
        await db
          .insertInto("household_ingredients")
          .values(created)
          .onConflict((oc) => oc.column("key").doNothing())
          .execute();
      for (const { key, allergens } of answered)
        await db.updateTable("household_ingredients").set({ allergens }).where("key", "=", key).execute();
      if (editId) {
        const updated = await db
          .updateTable("recipes")
          .set(row)
          .where("id", "=", editId)
          .where("household_id", "=", household.id)
          .returning("id")
          .execute();
        return updated.length > 0;
      }
      await db
        .insertInto("recipes")
        .values({ ...row, id, household_id: household.id, imported_by: me?.id ?? null })
        .execute();
      if (importId)
        await db
          .updateTable("recipe_imports")
          .set({ status: "validated", recipe_id: id })
          .where("id", "=", importId)
          .execute();
      else
        await db
          .insertInto("recipe_imports")
          .values({ household_id: household.id, url: "manual", status: "validated", method: "manual" })
          .execute();
      return true;
    });
  } catch {
    return { ok: false, error: fr.errors.generic };
  }
  if (!saved) return { ok: false, error: fr.errors.forbidden };
  revalidatePath("/semaine", "layout");
  return { ok: true, data: { id, message: editId ? t.updated : t.saved } };
}

export async function deleteImportedRecipe(id: string): Promise<ActionResult<{ message: string }>> {
  const household = await editor();
  if (!household) return { ok: false, error: fr.errors.forbidden };
  if (!/^imp_[a-z0-9]+$/.test(id)) return { ok: false, error: fr.errors.generic };
  // Retirée du pool sans casser les semaines qui la référencent : la ligne reste, inactive.
  const data = await withSession((db) =>
    db
      .updateTable("recipes")
      .set({ is_active: false })
      .where("id", "=", id)
      .where("household_id", "=", household.id)
      .returning("id")
      .execute(),
  ).catch(() => []);
  if (!data.length) return { ok: false, error: fr.errors.forbidden };
  revalidatePath("/semaine", "layout");
  return { ok: true, data: { message: fr.discover.removed } };
}
