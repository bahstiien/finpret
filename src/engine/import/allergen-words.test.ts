import { describe, expect, it } from "vitest";
import { LIB } from "../../../tests/legacy/fixtures";
import { type Allergen, INGREDIENT_ALLERGENS } from "../catalog/allergens";
import { isSeasoning, readAllergens, wrongMatch } from "./allergen-words";
import { buildDraft } from "./classify";
import type { ExtractedRecipe } from "./jsonld";
import { BUILTIN_SYNONYMS } from "./match";

const line = (text: string) =>
  buildDraft({
    recipe: { name: "Plat", ingredients: [text], instructions: [] } as unknown as ExtractedRecipe,
    url: "",
    sourceName: "",
    lib: LIB,
  }).lines[0]!;

describe("rapprochement et allergènes", () => {
  it("les noms du catalogue et les synonymes ne se contredisent pas eux-mêmes", () => {
    const wrong = [
      ...Object.entries(LIB.ingredients).map(([key, g]) => [g.l, key] as const),
      ...Object.entries(BUILTIN_SYNONYMS),
    ].filter(([label, key]) => wrongMatch(label, label, INGREDIENT_ALLERGENS[key]!));
    expect(wrong).toEqual([]);
  });

  // Chaque ligne : soit l'ingrédient reconnu porte l'allergène, soit c'est un nouvel ingrédient et la question est posée.
  it.each<[string, Allergen[]]>([
    ["2 c. à soupe de beurre de cacahuète", ["arachides"]],
    ["100 g de cacahuètes", ["arachides"]],
    ["1 c. à soupe d'huile d'arachide", ["arachides"]],
    ["50 g de noix de cajou", ["fruits_a_coque"]],
    ["40 g de pistaches", ["fruits_a_coque"]],
    ["20 cl de lait d'amande", ["fruits_a_coque"]],
    ["100 g de beurre d'amande", ["fruits_a_coque"]],
    ["100 g de chocolat praliné", ["fruits_a_coque"]],
    ["2 tranches de pain aux noix", ["gluten", "fruits_a_coque"]],
    ["1 c. à soupe de pesto rosso", ["fruits_a_coque"]],
    ["20 cl de lait de soja", ["soja"]],
    ["20 cl de crème de soja", ["soja"]],
    ["2 yaourts au soja", ["soja"]],
    ["400 g de steaks de soja", ["soja"]],
    ["1 l de lait d'avoine", ["gluten"]],
    ["200 g de pâtes aux œufs", ["gluten", "oeufs"]],
    ["3 feuilles de brick", ["gluten"]],
    ["200 g de seitan", ["gluten"]],
    ["150 g de nouilles soba", ["gluten"]],
    ["1 pâte sablée", ["gluten"]],
    ["farine de lupin 50 g", ["lupin"]],
    ["2 c. à soupe d'huile de sésame", ["sesame"]],
    ["200 g de queues de langoustines", ["crustaces"]],
    ["200 g de noix de Saint-Jacques", ["mollusques"]],
    ["2 c. à soupe de sauce d'huître", ["mollusques"]],
    ["1 c. à soupe de nuoc-mâm", ["poisson"]],
    ["1 c. à soupe de sauce Worcestershire", ["poisson"]],
    ["100 g de surimi", ["poisson", "crustaces", "oeufs"]],
    ["100 g de mascarpone", ["lait"]],
    ["200 g de comté", ["lait"]],
    ["50 g de roquefort", ["lait"]],
    ["100 g de chocolat au lait", ["lait"]],
    ["3 c. à soupe de mayonnaise", ["oeufs"]],
    ["2 branches de céleri", ["celeri"]],
    ["10 cl de vin blanc", ["sulfites"]],
    ["quelques cacahuètes concassées pour servir", ["arachides"]],
  ])("%s", (text, expected) => {
    const l = line(text);
    const known = l.key ? INGREDIENT_ALLERGENS[l.key]! : readAllergens(l.label).likely;
    expect(known).toEqual(expect.arrayContaining(expected));
    if (!l.key) expect(l.uncertain).toBe(true);
  });

  it.each([
    ["1 noix de beurre pour le moule", "beurre"],
    ["20 g de beurre pour le moule", "beurre"],
    ["25 cl de lait de coco", "laitcoco"],
    ["25 cl de lait de coco allégé", "laitcoco"],
    ["100 g de sucre semoule", "sucre"],
    ["20 cl de lait demi-écrémé", "lait"],
    ["500 g de haricots verts", "haricotsverts"],
    ["2 œufs", "oeufs"],
    ["quelques cacahuètes concassées pour servir", "cacahuetes"],
  ])("garde un bon rapprochement : %s", (text, key) => {
    expect(line(text).key).toBe(key);
  });

  it.each([
    "50 g de farine de sarrasin",
    "20 cl de lait de riz",
    "100 g de crème de marrons",
    "50 g de noix de cajou",
  ])("ne prend pas un ingrédient pour un autre : %s", (text) => {
    expect(line(text).key).toBeNull();
  });

  it("n'interroge pas sur le sel, le poivre et la muscade, mais sur le reste « au goût »", () => {
    for (const s of [
      "sel, poivre",
      "Sel et poivre du moulin",
      "noix de muscade",
      "quelques feuilles de basilic",
    ])
      expect(isSeasoning(s), s).toBe(true);
    for (const s of ["noix", "cacahuètes concassées", "éclats de pralin", "croûtons"])
      expect(isSeasoning(s), s).toBe(false);
    expect(line("1 pincée de muscade")).toMatchObject({ key: null, toTaste: true, uncertain: false });
    expect(line("quelques éclats de pralin")).toMatchObject({ key: null, toTaste: true, uncertain: true });
  });
});
