/** Matériel d'une recette : modes de cuisson du catalogue, puis ustensiles nommés dans ses étapes. */

export const MODE_LABEL: Record<string, string> = {
  feu: "plaques de cuisson",
  four: "four",
  airfryer: "airfryer",
  micro: "micro-ondes",
  blender: "blender chauffant",
  mixeur: "mixeur plongeant",
  robot: "robot de cuisine",
  plan: "plan de travail",
};
export const MODE_ORDER = ["feu", "four", "airfryer", "micro", "blender", "mixeur", "robot"];

// shortcut: mots-clés dans le texte des étapes ; à remplacer par un champ `tools` du catalogue s'il apparaît.
const TOOLS: [RegExp, string][] = [
  [/\bfour\b|au four|enfourn/, "four"],
  [/air ?fryer/, "airfryer"],
  [/micro-ondes/, "micro-ondes"],
  [/\bpo[êe]le/, "poêle"],
  [/\bcasserole|eau (bouillante|salée)/, "casserole"],
  [/\bsauteuse/, "sauteuse"],
  [/\bcocotte/, "cocotte"],
  [/\bwok\b/, "wok"],
  [/\b(un|le|du|au) moule\b/, "moule"],
  [/plat à gratin|plat allant au four|lasagnes|\b(un|le|du) (grand )?plat\b/, "plat à gratin"],
  [/\bplaques?\b(?! de cuisson)/, "plaque du four"],
  [/ramequin/, "ramequins"],
  [/\bsaladier/, "saladier"],
  [/\bfouet/, "fouet"],
  [/\br[âa]pe\b/, "râpe"],
  // Pas de \b devant une lettre accentuée : en JS, \b ne connaît que [A-Za-z0-9_].
  [/égoutt|\bpassoire/, "passoire"],
  [/papier cuisson|papillote/, "papier cuisson"],
  // Chocolat ou beurre fondu, sauf au micro-ondes.
  [/fais fondre \{(chocolat|beurre)\}(?![^.]*micro-ondes)/, "casserole"],
  [/\bmixe|\bmixeur/, "mixeur plongeant"],
  [/\brobot\b/, "robot de cuisine"],
  [/\bblender\b/, "blender"],
  [/gaufrier/, "gaufrier"],
  [/grille-pain/, "grille-pain"],
  // Féculent cuit à l'eau : « Cuis {riz} de riz », « cuis les pâtes ».
  [
    /\bcuis \{(pates\w*|riz\w*|lentilles\w*|quinoa|boulgour|nouilles\w*|vermicelles|gnocchis|poiscasses)\}|\bcuis les (pâtes|vermicelles|nouilles)/,
    "casserole",
  ],
  [
    /porte\b[^.]*ébullition|béchamel|à frémir|\bchauffe \{(creme|lait)\}|réchauffe \{haricots\w*\}|fais cuire \{beurre\}|\bcuis (le quinoa|les lentilles|lentilles|\{(oeufs|haricotsverts|petitspois|pommedeterre|carotte|brocoli|epinards|edamame|feves)\})/,
    "casserole",
  ],
];
const PAN = ["poêle", "sauteuse", "cocotte", "wok"];

export function equipmentOf(modes: string[], texts: string[]): string[] {
  const out = MODE_ORDER.filter((m) => modes.includes(m)).map((m) => MODE_LABEL[m]!);
  const text = texts.join(" ").toLowerCase();
  for (const [re, label] of TOOLS) if (re.test(text) && !out.includes(label)) out.push(label);
  // « Fais revenir », « saisis »… sans récipient nommé : une poêle.
  if (
    !out.some((x) => PAN.includes(x)) &&
    /fais (revenir|dorer|sauter|suer|blondir)|fais(-les)? fondre (l'|les?\b|la\b)|\bsaisis|\bsaute\b|\bbrouille|\bdore (l'|les?\b|la\b)/.test(
      text,
    )
  )
    out.push("poêle");
  return out;
}
