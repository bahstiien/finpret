import "server-only";
import { cache } from "react";
import type { Allergen } from "@/engine/catalog/allergens";
import type { Cake, Ingredient, Main, Pack, Simple, Soup } from "@/engine/catalog/schema";
import { unitPrice } from "@/engine/cost";
import type { Library } from "@/engine/types";
import type { Db } from "@/server/db";
import { withSession } from "@/server/session";

/** Recette du foyer : lien et nom du site d'origine (« Source : Marmiton »), null si saisie à la main. */
export type ImportedMeta = { sourceUrl: string | null; sourceName: string | null };

/** Bonus de tirage des recettes importées par le foyer (§8.8 : +0,3, un favori atténué). */
export const IMPORTED_BONUS = 0.3;

type IngredientRow = {
  key: string;
  label: string;
  unit: Ingredient["u"];
  aisle: string;
  forms: { n?: [string, string]; showN?: boolean; s?: string } | null;
  half: boolean;
  seasonal: boolean;
};

/**
 * Catalogue du moteur : catalogue global et recettes validées du foyer, au format du prototype.
 * Lu une fois par requête (React cache), sous la RLS de l'utilisateur.
 */
export const loadLibrary = cache(
  async (
    householdId: string,
    client?: Db,
  ): Promise<{ lib: Library; bonus: Record<string, number>; imported: Record<string, ImportedMeta> }> => {
    const read = async (db: Db) => ({
      aisles: await db
        .selectFrom("aisles")
        .select(["key", "label", "position"])
        .orderBy("position")
        .execute(),
      ingredients: await db
        .selectFrom("ingredients")
        .select(["key", "label", "unit", "aisle", "forms", "half", "seasonal"])
        .execute(),
      packs: await db.selectFrom("packs").select(["ingredient_key", "sizes", "label", "tolerance"]).execute(),
      prices: await db.selectFrom("ingredient_prices").select(["ingredient_key", "price", "per"]).execute(),
      recipes: await db
        .selectFrom("recipes")
        .select(["id", "kind", "data", "household_id", "status", "source_url", "source_name", "is_active"])
        // Catalogue global actif, et toutes les recettes du foyer (les supprimées restent lisibles par les semaines).
        .where((eb) =>
          eb.or([
            eb.and([eb("household_id", "is", null), eb("is_active", "=", true)]),
            eb("household_id", "=", householdId),
          ]),
        )
        .execute(),
      own: await db
        .selectFrom("household_ingredients")
        .select(["key", "label", "unit", "aisle", "allergens"])
        .where("household_id", "=", householdId)
        .execute(),
    });
    const { aisles, ingredients, packs, prices, recipes, own } = client
      ? await read(client)
      : await withSession(read);

    const ing: Record<string, Ingredient> = {};
    const notSeasonal: string[] = [];
    for (const row of ingredients as IngredientRow[]) {
      const f = row.forms ?? {};
      ing[row.key] = {
        l: row.label,
        u: row.unit,
        c: row.aisle,
        ...(f.n && { n: f.n }),
        ...(f.showN && { showN: f.showN }),
        ...(f.s && { s: f.s }),
        ...(row.half && { half: true }),
      };
      if (row.aisle === "legumes" && !row.seasonal) notSeasonal.push(row.key);
    }
    // Ingrédients créés par le foyer lors d'un import (§8.8) : non saisonniers, sans forme d'affichage.
    for (const row of own) {
      ing[row.key] = { l: row.label, u: row.unit, c: row.aisle, al: row.allergens as Allergen[] | null };
      if (row.aisle === "legumes") notSeasonal.push(row.key);
    }
    const packMap: Record<string, Pack> = {};
    for (const p of packs) {
      packMap[p.ingredient_key] = {
        s: p.sizes,
        l: p.label,
        ...(p.tolerance !== 0.2 && { tol: Number(p.tolerance) }),
      };
    }

    const lib: Library = {
      mains: [],
      soups: [],
      simples: [],
      cakes: [],
      ingredients: ing,
      packs: packMap,
      notSeasonal,
      aisles: aisles.filter((a) => a.key !== "base").map((a) => [a.key, a.label]),
      retired: [],
      prices: Object.fromEntries(prices.map((p) => [p.ingredient_key, unitPrice(Number(p.price), p.per)])),
    };
    const bonus: Record<string, number> = {};
    const imported: Record<string, ImportedMeta> = {};
    for (const r of recipes) {
      if (r.status !== "validated") continue;
      const recipe = { id: r.id, ...(r.data as object) };
      if (!r.is_active) lib.retired!.push(r.id);
      else if (r.household_id) {
        bonus[r.id] = IMPORTED_BONUS;
        imported[r.id] = { sourceUrl: r.source_url, sourceName: r.source_name };
      }
      if (r.kind === "main") lib.mains.push(recipe as Main);
      else if (r.kind === "soup") lib.soups.push(recipe as Soup);
      else if (r.kind === "simple") lib.simples.push(recipe as Simple);
      else if (r.kind === "cake") lib.cakes.push(recipe as Cake);
    }
    return { lib, bonus, imported };
  },
);
