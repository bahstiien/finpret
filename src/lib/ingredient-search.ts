export type IngredientOption = { key: string; label: string };

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Ingrédients qui contiennent `query` : d'abord ceux qui commencent par elle, puis un de leurs mots, puis le reste. */
export function searchIngredients(options: IngredientOption[], query: string, limit = 8): IngredientOption[] {
  const q = normalize(query.trim());
  if (!q) return [];
  const rank = (label: string) => {
    const l = normalize(label);
    if (l.startsWith(q)) return 0;
    if (l.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(q))) return 1;
    return l.includes(q) ? 2 : 3;
  };
  return options
    .map((o) => ({ o, r: rank(o.label) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r)
    .slice(0, limit)
    .map((x) => x.o);
}
