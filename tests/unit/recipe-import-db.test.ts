import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCatalogRows, validateSeed } from "@/engine/catalog";
import { rawSeed } from "@/engine/catalog/seed-files";
import { createTestDb, type TestDb } from "./pglite-db";

let testDb: TestDb;
let user = { id: "" };
let householdId = "";
const reads: string[] = [];
let page: { ok: true; html: string; finalUrl: URL } | { ok: false; error: "http" };

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/features", async (orig) => {
  const mod = await orig<typeof import("@/lib/features")>();
  return { FEATURES: { ...mod.FEATURES, onlinePayment: true, recipeImport: true } };
});
vi.mock("@/server/rate-limit", () => ({ allow: () => true }));
vi.mock("@/server/session", () => ({
  requireHousehold: async () => ({ user, household: { id: householdId, role: "admin" } }),
  getUser: async () => user,
  withSession: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));
vi.mock("@/server/recipe-fetch", async (orig) => ({
  extractRecipe: (await orig<typeof import("@/server/recipe-fetch")>()).extractRecipe,
  extractWithModel: async () => null,
  rewriteSteps: async () => ["Couper le poulet.", "Cuire le poulet 15 min dans l'huile."],
  fetchRecipePage: async (url: string) => {
    reads.push(url);
    return page;
  },
}));

import { createEnv } from "@/engine/env";
import { draftToForm, fromRecipe, type ImportForm } from "@/engine/import/to-recipe";
import { seededRandom } from "@/engine/random";
import { fr } from "@/i18n/fr";
import { analyzeImport, saveImport } from "@/server/actions/imports";
import { loadLibrary } from "@/server/catalog";
import { json } from "@/server/db";

const rows = buildCatalogRows(validateSeed(rawSeed).seed!);
const recipe = {
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "Wok de poulet aux cacahuètes",
  recipeYield: "4 portions",
  prepTime: "PT15M",
  cookTime: "PT15M",
  recipeIngredient: [
    "600 g de blanc de poulet",
    "2 c. à soupe d'huile d'arachide",
    "200 g de noix de cajou",
    "Sel, poivre",
  ],
  recipeInstructions: ["Couper le poulet.", "Cuire 15 min."],
};
const readable = {
  ok: true as const,
  html: `<html><head><script type="application/ld+json">${JSON.stringify(recipe)}</script></head><body></body></html>`,
  finalUrl: new URL("https://cuisine.exemple/wok"),
};

const setOffer = (plan: "free" | "monthly") =>
  testDb.admin((db) =>
    db
      .insertInto("subscriptions")
      .values({ household_id: householdId, plan, status: plan === "free" ? "canceled" : "active" })
      .onConflict((oc) =>
        oc.column("household_id").doUpdateSet({ plan, status: plan === "free" ? "canceled" : "active" }),
      )
      .execute(),
  );
const clear = () =>
  testDb.admin(async (db) => {
    await db.deleteFrom("recipe_imports").execute();
    await db.deleteFrom("recipes").where("household_id", "is not", null).execute();
    await db.deleteFrom("household_ingredients").execute();
  });
const answer = (form: ImportForm, label: RegExp, allergens: ImportForm["lines"][number]["allergens"]) => ({
  ...form,
  lines: form.lines.map((l) => (label.test(l.label) ? { ...l, allergens } : l)),
});
const read = async () => {
  const res = await analyzeImport("https://cuisine.exemple/wok");
  if (!res.ok) throw new Error(res.error);
  return res.data;
};
/** Recettes proposées à un foyer allergique (le même filtre sert au menu et à Découvrir). */
const proposed = async (allergens: string[]) => {
  const { lib } = await loadLibrary(householdId);
  const env = createEnv({ lib, random: seededRandom(1), diet: { diet: "omnivore", allergens, refused: [] } });
  return [...env.lib.mains, ...env.lib.simples].some((r) => r.n.startsWith("Wok de poulet"));
};

beforeAll(async () => {
  testDb = await createTestDb();
  await testDb.admin(async (db) => {
    const u = await db
      .insertInto("auth.users")
      .values({ email: "import@test.local" })
      .returning("id")
      .executeTakeFirstOrThrow();
    user = { id: u.id };
    const h = await db
      .insertInto("households")
      .values({ name: "Foyer test", created_by: u.id })
      .returning("id")
      .executeTakeFirstOrThrow();
    householdId = h.id;
    await db.insertInto("aisles").values(rows.aisles).execute();
    await db
      .insertInto("ingredients")
      .values(rows.ingredients.map((i) => ({ ...i, unit: i.unit as "g", forms: json(i.forms) })))
      .execute();
  });
}, 60_000);
afterAll(() => testDb.close());
beforeEach(async () => {
  await clear();
  reads.length = 0;
  page = readable;
});

describe("quota d'imports", { timeout: 20_000 }, () => {
  it("offre gratuite : 5 pages lues par mois, la 6e n'est pas ouverte ; l'abonnement va jusqu'à 30", async () => {
    await setOffer("free");
    for (let i = 0; i < 5; i++) expect((await analyzeImport("https://cuisine.exemple/wok")).ok).toBe(true);
    expect(await analyzeImport("https://cuisine.exemple/wok")).toEqual({
      ok: false,
      error: fr.recipeImport.errors.quota,
    });
    expect(reads).toHaveLength(5);

    // 24 autres pages lues ce mois-ci : la 30e passe, la 31e non.
    await setOffer("monthly");
    await testDb.admin((db) =>
      db
        .insertInto("recipe_imports")
        .values(
          Array.from({ length: 24 }, () => ({
            household_id: householdId,
            url: "https://cuisine.exemple/wok",
            status: "parsed" as const,
          })),
        )
        .execute(),
    );
    expect((await analyzeImport("https://cuisine.exemple/wok")).ok).toBe(true);
    expect((await analyzeImport("https://cuisine.exemple/wok")).ok).toBe(false);
    expect(reads).toHaveLength(6);
  });

  it("un lien illisible ne coûte rien", async () => {
    await setOffer("free");
    page = { ok: false, error: "http" };
    for (let i = 0; i < 7; i++) await analyzeImport("https://cuisine.exemple/wok");
    page = readable;
    expect((await analyzeImport("https://cuisine.exemple/wok")).ok).toBe(true);
  });

  it("deux lectures en même temps ne dépassent pas la limite", async () => {
    await setOffer("free");
    const all = await Promise.all(
      Array.from({ length: 8 }, () => analyzeImport("https://cuisine.exemple/wok")),
    );
    expect(all.filter((r) => r.ok)).toHaveLength(5);
  });

  it("à la limite, la saisie à la main reste possible et ne laisse pas de recette derrière une erreur", async () => {
    await setOffer("free");
    const { draft } = await read();
    for (let i = 0; i < 4; i++) await read();
    const form = draftToForm(draft);
    const res = await saveImport({ importId: null, editId: null, form, plan: false });
    expect(res.ok).toBe(true);
    // Foyer disparu entre-temps : le journal échoue, la recette n'est pas gardée.
    const before = (await testDb.rows("recipes")).length;
    const id = householdId;
    householdId = "00000000-0000-4000-8000-000000000000";
    expect((await saveImport({ importId: null, editId: null, form, plan: false })).ok).toBe(false);
    householdId = id;
    expect(await testDb.rows("recipes")).toHaveLength(before);
  });
});

describe("allergènes d'une recette importée", { timeout: 20_000 }, () => {
  it("sans réponse, la recette n'est jamais proposée à un foyer allergique, quelle que soit l'allergie", async () => {
    const { importId, draft } = await read();
    expect(draft.lines.map((l) => [l.key, l.uncertain])).toEqual([
      ["poulet", false],
      [null, true],
      [null, true],
      [null, false],
    ]);
    const res = await saveImport({ importId, editId: null, form: draftToForm(draft), plan: false });
    expect(res.ok).toBe(true);
    expect(await proposed([])).toBe(true);
    expect(await proposed(["arachides"])).toBe(false);
    expect(await proposed(["lait"])).toBe(false);
    // Le sel et le poivre ne deviennent pas des ingrédients.
    expect((await testDb.rows("household_ingredients")).map((r) => r.label)).toEqual([
      expect.stringMatching(/huile d'arachide/i),
      expect.stringMatching(/noix de cajou/i),
    ]);
  });

  it("avec les réponses, seules les allergies concernées écartent la recette ; une correction vaut ensuite partout", async () => {
    const { importId, draft } = await read();
    let form = answer(draftToForm(draft), /arachide/i, ["arachides"]);
    form = answer(form, /cajou/i, []);
    const res = await saveImport({ importId, editId: null, form, plan: false });
    if (!res.ok) throw new Error(res.error);
    expect(await proposed(["arachides"])).toBe(false);
    expect(await proposed(["lait"])).toBe(true);
    expect(await proposed(["fruits_a_coque"])).toBe(true);

    // Modifier la recette : le formulaire reprend les réponses, on corrige l'oubli.
    const { lib } = await loadLibrary(householdId);
    const saved = (await testDb.rows("recipes")).find((r) => r.id === res.data.id)!;
    const edit = fromRecipe(
      saved.kind as "main",
      saved.data as Record<string, unknown>,
      { url: null, name: null },
      lib.ingredients,
    );
    const given = Object.fromEntries(edit.lines.map((l) => [l.label.toLowerCase(), l.allergens]));
    expect(given).toEqual({
      "blanc de poulet": null,
      "huile d'arachide": ["arachides"],
      "noix de cajou": [],
    });
    const fixed = answer(edit, /cajou/i, ["fruits_a_coque"]);
    expect((await saveImport({ importId: null, editId: res.data.id, form: fixed, plan: false })).ok).toBe(
      true,
    );
    expect(await proposed(["fruits_a_coque"])).toBe(false);

    // Deuxième lecture : l'ingrédient est reconnu avec ses allergènes.
    const again = await read();
    expect(again.draft.lines.find((l) => /cajou/i.test(l.label))).toMatchObject({
      key: expect.stringMatching(/^h_/),
      allergens: ["fruits_a_coque"],
    });
  });
});
