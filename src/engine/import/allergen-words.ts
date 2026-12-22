import type { Allergen } from "../catalog/allergens";
import { normalize } from "./normalize";

/**
 * Allergènes que le nom d'un ingrédient laisse deviner. Deux usages, jamais une décision à la place du foyer :
 * refuser un rapprochement qui perdrait un allergène (« lait d'amande » → Lait), et préremplir la question posée
 * pour un ingrédient inconnu. Liste vide = on ne sait pas, pas « sans allergène ».
 */
const WORDS: Record<Allergen, string> = {
  gluten:
    "blé, froment, farine, semoule, boulgour, couscous, épeautre, orge, seigle, avoine, kamut, seitan, malt, pain, baguette, brioche, biscotte, biscuit, chapelure, panko, croûton, brick, filo, pâte, spaghetti, tagliatelle, penne, fusilli, macaroni, coquillette, farfalle, linguine, lasagne, ravioli, tortellini, orzo, nouille, vermicelle, udon, soba, ramen, gnocchi, tortilla, wrap, pita, naan, bière",
  crustaces: "crustacé, crevette, gambas, langoustine, langouste, homard, crabe, tourteau, écrevisse, surimi",
  oeufs: "œuf, mayonnaise, aïoli, meringue, surimi",
  poisson:
    "poisson, saumon, thon, cabillaud, colin, merlu, merlan, morue, haddock, lieu noir, lieu jaune, églefin, sardine, maquereau, hareng, truite, anchois, lotte, dorade, daurade, sole, bar, raie, espadon, flétan, tarama, nuoc mam, nuoc nam, worcestershire, surimi",
  arachides: "arachide, cacahuète, cacahouète, satay, saté",
  soja: "soja, soya, tofu, tempeh, edamame, miso, tamari, teriyaki",
  lait: "lait, lactose, crème, beurre, ghee, fromage, yaourt, yogourt, skyr, faisselle, mascarpone, ricotta, mozzarella, burrata, parmesan, grana, pecorino, emmental, gruyère, comté, beaufort, cantal, cheddar, gouda, mimolette, raclette, reblochon, camembert, brie, munster, maroilles, roquefort, gorgonzola, bleu auvergne, feta, halloumi, chèvre, béchamel",
  fruits_a_coque:
    "noix, amande, noisette, cajou, pistache, pécan, macadamia, pignon, praliné, pralin, gianduja, frangipane, nougat, massepain",
  celeri: "céleri",
  moutarde: "moutarde",
  sesame: "sésame, tahin, tahini, houmous, gomasio, zaatar",
  sulfites: "vin, vinaigre, sulfite",
  lupin: "lupin",
  mollusques:
    "mollusque, moule, huître, saint jacques, pétoncle, coque, palourde, bulot, calamar, encornet, seiche, poulpe, escargot",
};
const LOOKUP = (Object.entries(WORDS) as [Allergen, string][]).map(
  ([allergen, words]) => [allergen, words.split(",").map((w) => ` ${normalize(w)} `)] as const,
);

/**
 * « Lait d'amande », « farine de riz » : le premier mot annonce un allergène que le produit n'a pas.
 * Mots tels que `normalize` les rend : « noix » → « noi », « maïs » → « mai ».
 */
const PLANT =
  "amande|soja|soya|avoine|riz|coco|noisette|cajou|cacahuete|cacahouete|arachide|cacao|marron|chataigne|epeautre|sesame|pistache|vegetal|vegetale|vegan";
const MISLEADING: [RegExp, Allergen[]][] = [
  [new RegExp(` (?:lait|creme|beurre|yaourt|yogourt|fromage)(?= (?:${PLANT}) )`, "g"), ["lait"]],
  [
    / (?:farine|semoule)(?= (?:riz|mai|sarrasin|chataigne|coco|poi|lentille|manioc|soja|lupin|amande|teff|millet) )/g,
    ["gluten"],
  ],
  [
    / (?:pate|nouille|vermicelle|galette|feuille|spaghetti)(?= (?:riz|sarrasin|amande|tomate|curry|sesame|arachide|piment|miso|tartiner) )/g,
    ["gluten"],
  ],
  [/(?<= sucre) semoule(?= )/g, ["gluten"]],
  [/ noi(?= (?:muscade|coco|veau|boeuf|porc|jambon|beurre|saint) )/g, ["fruits_a_coque"]],
  [/(?<= haricot) beurre(?= )/g, ["lait"]],
  [/(?<= oeuf) coque(?= )/g, ["mollusques"]],
];

/** Lecture d'un nom d'ingrédient : allergènes annoncés, et allergènes annoncés à tort par son premier mot. */
export function readAllergens(label: string): { likely: Allergen[]; not: Allergen[] } {
  // « beurre pour le moule » : ce qui suit « pour » dit l'usage, pas l'ingrédient.
  let text = ` ${normalize(label.replace(/\spour\s.*$/i, ""))} `;
  const not: Allergen[] = [];
  for (const [re, allergens] of MISLEADING) {
    const next = text.replace(re, "");
    if (next !== text) not.push(...allergens);
    text = next;
  }
  const likely = LOOKUP.filter(([, words]) => words.some((w) => text.includes(w))).map(([a]) => a);
  return { likely, not: not.filter((a) => !likely.includes(a)) };
}

/**
 * Rapprochement à ne pas faire d'office : il perdrait un allergène, en garderait un que le produit n'a pas,
 * ou prendrait la matière pour le produit (« lait de riz » → Riz, alors que « lait de coco » → Lait de coco va bien).
 */
export function wrongMatch(label: string, name: string, allergens: readonly Allergen[]): boolean {
  const { likely, not } = readAllergens(label);
  const same = readAllergens(name).not;
  // « Noix de cajou » → Noix : même famille d'allergène, mais pas le bon achat.
  const nut = / (?:cajou|pecan|macadamia|bresil) /.exec(` ${normalize(label)} `);
  return (
    (!!nut && !` ${normalize(name)} `.includes(nut[0])) ||
    likely.some((a) => !allergens.includes(a)) ||
    not.some((a) => allergens.includes(a) || ((a === "lait" || a === "gluten") && !same.includes(a)))
  );
}

const SEASONING = new Set(
  "sel poivre eau fleur moulin noir blanc fin concasse et ou noix muscade piment espelette herbe provence thym laurier romarin persil basilic ciboulette coriandre menthe origan aneth estragon bouquet garni feuille brin pincee peu quelque"
    .split(" ")
    .map(normalize)
    .filter(Boolean),
);
/** « Sel, poivre du moulin » : assaisonnement sans allergène, laissé aux étapes (ni courses, ni question). */
export const isSeasoning = (label: string) =>
  !readAllergens(label).likely.length &&
  normalize(label)
    .split(" ")
    .every((w) => SEASONING.has(w));
