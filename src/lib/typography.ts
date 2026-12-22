const NBSP = " ";

const UNITS =
  "g|kg|ml|l|min|h|°C|%|repas|recettes?|cuisines?|parts?|portions?|minutes?|secondes?|personnes?|foyers?|comptes?";
const BEFORE_UNIT = new RegExp(`(\\d) +(?=(?:${UNITS})(?!\\p{L}))`, "gu");

/**
 * Typographie française (charte, section 5) : espace insécable avant « : ; ! ? » et dans
 * les guillemets, entre un nombre et son unité, et dans « 2 h 30 ».
 */
export function nb(text: string): string {
  return text
    .replace(/ +([:;!?»])/g, `${NBSP}$1`)
    .replace(/« +/g, `«${NBSP}`)
    .replace(/(\d) +h +(\d)/g, `$1${NBSP}h${NBSP}$2`)
    .replace(BEFORE_UNIT, `$1${NBSP}`);
}

/** Les textes d'un module en une fois : chaînes, listes, et résultats des fonctions. */
export function nbAll<T>(value: T): T {
  if (typeof value === "string") return nb(value) as T;
  if (typeof value === "function") return ((...args: unknown[]) => nbAll(value(...args))) as T;
  if (Array.isArray(value)) return value.map((v) => nbAll(v)) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, nbAll(v)])) as T;
  return value;
}
