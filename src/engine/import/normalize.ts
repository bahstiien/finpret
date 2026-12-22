/** Mots qui ne changent pas l'ingrédient acheté. */
const STOP = new Set([
  "de",
  "d",
  "du",
  "des",
  "la",
  "le",
  "les",
  "l",
  "a",
  "au",
  "aux",
  "en",
  "bio",
  "frais",
  "fraiche",
  "fraiches",
  "gros",
  "grosse",
  "petit",
  "petits",
  "petite",
  "bien",
  "mur",
  "murs",
  "mure",
  "mures",
  "entier",
  "entiers",
  "extra",
  "vierge",
  "surgele",
  "surgeles",
  "concasse",
  "concassee",
  "concasses",
  "concassees",
  "torrefie",
  "torrefiee",
  "torrefies",
  "torrefiees",
  "moulu",
  "moulue",
]);

export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .map((w) => (w.length > 3 ? w.replace(/(s|x)$/, "") : w))
    .join(" ")
    .trim();
}
