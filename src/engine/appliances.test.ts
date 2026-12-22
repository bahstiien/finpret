import { describe, expect, it } from "vitest";
import { libraryFromSeed } from "./catalog/library";
import { rawSeed } from "./catalog/seed-files";
import { validateSeed } from "./catalog/validate";
import { adaptFreeText, adaptRecipe } from "./appliances";
import { generateWeek } from "./compose";
import { createEnv } from "./env";
import { householdPortions } from "./portions";
import { totals } from "./quantities";
import { seededRandom } from "./random";
import { eligible } from "./season";
import { buildSession } from "./session";
import { DEFAULT_EQUIPMENT, DEFAULT_MENU_SETTINGS, type Equipment } from "./types";

const { seed } = validateSeed(rawSeed);
const lib = libraryFromSeed(seed!);
const all = [...lib.mains, ...lib.soups, ...lib.simples, ...lib.cakes];
/** Équipement par défaut des réglages : four, plaques, micro-ondes, congélateur. */
const BASIC: Equipment = { ...DEFAULT_EQUIPMENT, airfryer: false, blender: false, mixer: false, standMixer: false };

/** Tout ce que l'app affiche d'une recette, consignes comprises. */
const textsOf = (r: object): string[] =>
  Object.entries(r).flatMap(([k, v]) =>
    k === "id" || k === "ing" || k === "grp"
      ? []
      : typeof v === "string"
        ? [v]
        : v && typeof v === "object"
          ? textsOf(v)
          : [],
  );

const FORBIDDEN: [keyof Equipment, RegExp][] = [
  ["airfryer", /air ?fryer|panier/i],
  ["microwave", /micro-?ondes|^micro$/i],
  ["standMixer", /robot|vitesse lente|crochet/i],
  ["blender", /blender|soupe veloutée|première fournée/i],
  ["mixer", /mixeur/i],
];

const combos: Equipment[] = Array.from({ length: 32 }, (_, n) => ({
  ...DEFAULT_EQUIPMENT,
  ...Object.fromEntries(FORBIDDEN.map(([k], i) => [k, !(n & (1 << i))])),
}));

describe("appareils absents", () => {
  it("aucune consigne du catalogue ne cite un appareil absent, quelle que soit la combinaison", () => {
    const wrong: string[] = [];
    for (const eq of combos) {
      const banned = FORBIDDEN.filter(([k]) => !eq[k]).map(([, re]) => re);
      for (const r of all) {
        const { recipe } = adaptRecipe(r, eq);
        // « Épinards mixés » décrit le plat dans `d` ; ailleurs, c'est une consigne.
        const mixes = eq.mixer || eq.blender ? [] : textsOf({ ...recipe, d: "" }).filter((s) => /(?<!ne )\bmix(?!te)/i.test(s));
        for (const text of [...mixes, ...textsOf(recipe).filter((s) => banned.some((re) => re.test(s)))])
          wrong.push(`${r.id} : ${text}`);
      }
    }
    expect([...new Set(wrong)]).toEqual([]);
  }, 30_000);

  it("sans four, aucune recette proposée n'en demande un", () => {
    const env = createEnv({ lib, random: seededRandom(1), equipment: { ...BASIC, ovenRacks: 0 } });
    const offered = [...env.lib.mains, ...env.lib.soups, ...env.lib.simples, ...env.lib.cakes];
    const steps = offered.flatMap((r) => ("steps" in r ? r.steps : [...r.prep, ...r.blocks.flatMap((b) => b.a), r.jj]));
    expect(steps.filter((s) => /\b(au|le|du) four\b|enfourn/i.test(s))).toEqual([]);
    expect(offered.length).toBeGreaterThan(300);
  });

  it("tout équipé : le catalogue n'est pas modifié", () => {
    for (const r of all) expect(adaptRecipe(r, DEFAULT_EQUIPMENT)).toEqual({ recipe: r, missing: null });
  });

  it("garde les ingrédients cités dans les consignes", () => {
    const keys = (r: object) => new Set(textsOf(r).join(" ").match(/\{\w+\}/g) ?? []);
    const lost = [BASIC, { ...BASIC, microwave: false, ovenRacks: 0 }].flatMap((eq) =>
      all.filter((r) => [...keys(r)].join() !== [...keys(adaptRecipe(r, eq).recipe)].join()).map((r) => r.id),
    );
    expect(lost).toEqual([]);
  }, 30_000);

  it("convertit le texte et la durée ensemble", () => {
    const main = (id: string, eq: Equipment) => adaptRecipe(lib.mains.find((r) => r.id === id)!, eq).recipe;
    const boulettes = main("boulettes", BASIC).blocks[0]!;
    expect(boulettes).toMatchObject({ mode: "four", passive: 17 });
    expect(boulettes.a[0]).toBe("Cuis les boulettes 17 min à 200 °C au four, sans matière grasse.");
    // Deux fournées dans le panier, une seule au four.
    expect(main("et_parmigiana", BASIC).blocks[0]).toMatchObject({ mode: "four", passive: 14 });
    expect(main("cordon_bleu", BASIC).jj).toBe(
      "Réchauffe les cordons bleus 11 min au four pour qu'ils restent croustillants.",
    );
    const noMicro = { ...BASIC, microwave: false };
    expect(main("moussaka", noMicro).jj).toBe("Réchauffe au four.");
    expect(main("gratin_butternut", noMicro).blocks[0]).toMatchObject({ mode: "feu", passive: 20 });
  });

  it("blender chauffant : cuisson à la casserole, puis mixage à part", () => {
    const soup = adaptRecipe(lib.soups.find((r) => r.id === "veloute_butternut")!, { ...BASIC, mixer: true });
    expect(soup.missing).toBeNull();
    expect(soup.recipe.blocks.map((b) => [b.mode, b.passive])).toEqual([
      ["feu", 25],
      ["mixeur", 0],
    ]);
    expect(soup.recipe.blocks[0]!.a[0]).toContain("Dans une grande casserole : la butternut, l'oignon et les lentilles");
    // Une seule étape de mixage, même si une autre cuisson s'intercale.
    const modes = adaptRecipe(lib.soups.find((r) => r.id === "veloute_choufleur")!, { ...BASIC, mixer: true });
    expect(modes.recipe.blocks.map((b) => b.mode)).toEqual(["feu", "four", "mixeur"]);
  });

  it("sans rien pour mixer : écartée des choix, mais encore lisible dans un menu déjà créé", () => {
    const env = createEnv({ lib, random: seededRandom(1), equipment: BASIC });
    expect(env.missing.get("veloute_butternut")).toBe("mixing");
    expect(env.allowed.has("veloute_butternut")).toBe(false);
    expect(env.lib.soups.some((r) => r.id === "veloute_butternut")).toBe(false);
    expect(env.soupById.get("veloute_butternut")!.blocks[1]!.a[0]).toMatch(/^Écrase au presse-purée/);
    // Mixage partiel : un presse-purée suffit, la recette reste proposée.
    expect(env.allowed.has("v_soupe_lentilles_vertes")).toBe(true);
  });

  it("laisse assez de choix chaque mois, régime végétarien compris", () => {
    for (const diet of ["omnivore", "vegetarien"] as const) {
      const env = createEnv({
        lib,
        random: seededRandom(1),
        equipment: BASIC,
        diet: { diet, allergens: [], refused: [] },
      });
      for (let month = 1; month <= 12; month++) {
        const count = (list: Parameters<typeof eligible>[1][]) => list.filter((r) => eligible(env, r, month)).length;
        // Une soupe par semaine, sans répétition sur 3 semaines.
        expect(count(env.lib.soups), `soupes ${diet} ${month}`).toBeGreaterThanOrEqual(5);
        expect(count(env.lib.mains), `plats ${diet} ${month}`).toBeGreaterThanOrEqual(40);
        expect(count(env.lib.simples), `soirs simples ${diet} ${month}`).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it("semaines générées : la session d'un foyer peu équipé ne cite que ses appareils", () => {
    const pm = householdPortions({
      members: [{ id: "a", name: "A", kind: "adult" }],
      presence: [],
      weekStart: "2027-01-04",
    });
    for (let n = 1; n <= 8; n++) {
      const env = createEnv({ lib, random: seededRandom(n), equipment: BASIC });
      const start = ["2027-01-04", "2027-04-05", "2027-07-05", "2027-10-04"][n % 4]!;
      const res = generateWeek({ env, settings: DEFAULT_MENU_SETTINGS, start, previous: null, bank: [], history: [] });
      if (!res.ok) throw new Error("semaine non générée");
      const t = totals(env, res.week, pm, true);
      const { steps } = buildSession({ env, week: res.week, pm, pantry: {}, totals: t, equipment: BASIC });
      expect(JSON.stringify(steps)).not.toMatch(/blender|robot|air ?fryer|mixeur/i);
      expect(steps.every((s) => s.where)).toBe(true);
    }
  }, 30_000);

  it("petits-déjeuners : adaptés, ou écartés sans rien pour mixer", () => {
    expect(adaptFreeText("Pain de mie complet, 6 min à l'air fryer.", BASIC)).toBe("Pain de mie complet, 8 min au four.");
    expect(adaptFreeText("Au blender : banane, skyr, lait.", BASIC)).toBeNull();
  });
});
