import { describe, expect, it } from "vitest";
import { checkQuality, minutesIn, parseDuration } from "./quality";
import { rawSeed } from "./seed-files";
import { validateSeed } from "./validate";

describe("contrôle qualité du catalogue", () => {
  it("lit les durées des textes", () => {
    expect(minutesIn("Cuis 30 à 35 min, puis 1 h 30 de repos, en remuant toutes les 5 min.")).toEqual([
      35, 90,
    ]);
    expect(parseDuration("3 h dont 2 h de pousse")).toBe(180);
    expect(parseDuration("vite")).toBeNull();
  });

  it("signale un plat végétarien avec viande, une quantité nulle et une étape vide", () => {
    const seed = validateSeed(rawSeed).seed!;
    const bad = {
      ...seed.mains[0]!,
      id: "test_faux",
      p: "veg" as const,
      ing: { ...seed.mains[0]!.ing, poulet: 0 },
      prep: [""],
    };
    const found = checkQuality({ ...seed, mains: [bad], soups: [], simples: [], cakes: [] }, {}, new Set());
    const msgs = found.filter((f) => f.id === "test_faux" && f.sev === "critique").map((f) => f.msg);
    expect(msgs).toContain("poulet : quantité 0");
    expect(msgs).toContain("étape vide");
    expect(msgs.some((m) => m.startsWith("marqué végétarien"))).toBe(true);
  });

  // Parcourt les ~1 000 recettes deux à deux (doublons) : plusieurs secondes quand toute la suite tourne en parallèle.
  it("le seed n'a aucun constat critique", { timeout: 30_000 }, () => {
    const seed = validateSeed(rawSeed).seed!;
    expect(checkQuality(seed, {}, new Set()).filter((f) => f.sev === "critique")).toEqual([]);
  });
});
