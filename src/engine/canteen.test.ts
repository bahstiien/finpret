import { describe, expect, it } from "vitest";
import { LIB } from "../../tests/legacy/fixtures";
import {
  canteenCourses,
  canteenDays,
  cleanMenus,
  duplicateGroups,
  gridMenus,
  groupsOf,
  plausibleMenus,
  recipeGroups,
  splitByDate,
  withoutMeat,
} from "./canteen";

describe("bases alimentaires (FOOD_GROUPS du prototype)", () => {
  it("détecte les bases par mots-clés", () => {
    expect(groupsOf("Coquillettes au jambon, yaourt")).toEqual(["pâtes", "porc"]);
    expect(groupsOf("Filet de colin, riz pilaf")).toEqual(["riz", "poisson"]);
    expect(groupsOf("Salade verte")).toEqual([]);
    expect(groupsOf(null)).toEqual([]);
  });

  it("ne reconnaît pas un mot-clé au milieu d'un autre mot", () => {
    expect(groupsOf("Sauté de bœuf")).toEqual(["bœuf"]);
    expect(groupsOf("Boeuf bourguignon, chorizo")).toEqual(["bœuf"]);
    expect(groupsOf("Œuf dur, l'omelette")).toEqual(["œufs"]);
  });

  it("lit les bases d'une recette par son nom et ses ingrédients", () => {
    const r = LIB.mains.find((m) => m.ing.patescompletes) ?? LIB.mains[0]!;
    expect(recipeGroups(LIB, r)).toContain("pâtes");
  });

  it("alerte quand la cantine et le dîner partagent une base", () => {
    const pastaDinner = { n: "Gratin de coquillettes", ing: { emmental: 100 } };
    expect(duplicateGroups(LIB, "Spaghetti bolognaise", pastaDinner)).toEqual(["pâtes"]);
    expect(duplicateGroups(LIB, "Poisson pané, purée", pastaDinner)).toEqual([]);
    expect(duplicateGroups(LIB, "Spaghetti", null)).toEqual([]);
  });
});

describe("jours de cantine", () => {
  const leo = { id: "leo", kind: "child" as const, archived: false };
  const lunchOff = (days: number[], parity: "all" | "A" | "B" = "all") =>
    days.map((d) => ({
      memberId: "leo",
      weekday: d,
      meal: "lunch" as const,
      present: false,
      weekParity: parity,
    }));

  it("midis de semaine où l'enfant est absent mais dîne à la maison", () => {
    expect(canteenDays(leo, lunchOff([1, 2, 4, 5]), "2026-10-19")).toEqual([1, 2, 4, 5]);
    expect(canteenDays({ ...leo, kind: "adult" }, lunchOff([1]), "2026-10-19")).toEqual([]);
  });

  it("garde alternée : pas de cantine la semaine chez l'autre parent", () => {
    const presence = [
      ...lunchOff([1, 2, 3, 4, 5], "A"),
      ...[1, 2, 3, 4, 5].flatMap((d) => [
        { memberId: "leo", weekday: d, meal: "lunch" as const, present: false, weekParity: "B" as const },
        { memberId: "leo", weekday: d, meal: "dinner" as const, present: false, weekParity: "B" as const },
      ]),
    ];
    expect(canteenDays(leo, presence, "2026-10-19", "2026-10-19")).toEqual([1, 2, 3, 4, 5]);
    expect(canteenDays(leo, presence, "2026-10-26", "2026-10-19")).toEqual([]);
  });
});

describe("découpage d'un menu par date", () => {
  it("lit les en-têtes « Lundi 19 octobre » et les jours fériés", () => {
    const text = `MENUS DU 19 AU 23 OCTOBRE
Lundi 19 octobre
Carottes râpées
Coquillettes bolognaise
Yaourt
Mardi 20 octobre
Filet de colin, riz
Mercredi 21 octobre : pas de cantine
Jeudi 22 octobre
Omelette, purée
Vendredi 23 octobre
Férié`;
    expect(splitByDate(text, "2026-10-20")).toEqual([
      { date: "2026-10-19", text: "Carottes râpées, Coquillettes bolognaise, Yaourt" },
      { date: "2026-10-20", text: "Filet de colin, riz" },
      { date: "2026-10-22", text: "Omelette, purée" },
    ]);
  });

  it("lit les dates numériques et choisit l'année la plus proche", () => {
    expect(splitByDate("lundi 4/01 : potage, lasagnes\nmardi 05/01 : poulet, frites", "2026-12-28")).toEqual([
      { date: "2027-01-04", text: "potage, lasagnes" },
      { date: "2027-01-05", text: "poulet, frites" },
    ]);
    expect(splitByDate("Le 12/10/2026 : pizza", "2026-10-01")).toEqual([
      { date: "2026-10-12", text: "pizza" },
    ]);
  });

  it("ignore les nombres qui ne sont pas des dates et les dates impossibles", () => {
    expect(splitByDate("2 œufs, 3 tomates", "2026-10-01")).toEqual([]);
    expect(splitByDate("lundi 31/02 : riz", "2026-10-01")).toEqual([]);
  });
});

describe("menu en grille (PDF lu d'après la position du texte)", () => {
  const item = (s: string, x: number, y: number, w = 100) => ({ s, x, y, w });
  it("une colonne par jour, lignes recollées, bandeaux et vacances écartés, goûter laissé de côté", () => {
    const page = [
      item("M e n u s d u 0 2 / 1 1 / 2 0 2 6 a u 0 4 / 1 1 / 2 0 2 6", 200, 545, 300),
      item("* * * M e n u 4 C * * *", 10, 410),
      item("Sauté de boeuf sauce", 10, 400),
      item("échalote", 30, 388, 60),
      item("Crêpe à l'emmental", 10, 376),
      item("Merlu sauce basquaise", 210, 400),
      item("* * * V a c a n c e s * * *", 410, 400),
      item("Riz au lait", 410, 380),
      item("Pain de mie", 210, 300),
      item("Appellation d'origine", 210, 40),
    ];
    expect(gridMenus([page])).toEqual([
      { date: "2026-11-02", text: "Sauté de boeuf sauce échalote, Crêpe à l'emmental" },
      { date: "2026-11-03", text: "Merlu sauce basquaise" },
    ]);
  });

  it("rien sans en-tête de semaine", () => {
    expect(gridMenus([[item("Lundi", 10, 400)]])).toEqual([]);
  });
});

describe("contrôles d'un import", () => {
  it("un découpage avec des jours fusionnés ou des dates lointaines n'est pas crédible", () => {
    expect(plausibleMenus([{ date: "2026-11-02", text: "Riz" }], "2026-11-01")).toBe(true);
    expect(plausibleMenus([{ date: "2026-11-02", text: "x".repeat(280) }], "2026-11-01")).toBe(false);
    expect(plausibleMenus([{ date: "2027-06-02", text: "Riz" }], "2026-11-01")).toBe(false);
    expect(plausibleMenus([], "2026-11-01")).toBe(false);
  });

  it("un jour en double est fusionné, une date impossible ou lointaine est écartée", () => {
    expect(
      cleanMenus(
        [
          { date: "2026-11-03", text: "Lasagnes" },
          { date: "2026-11-02", text: "Poulet rôti, Frites" },
          { date: "2026-11-02", text: "Omelette" },
          { date: "2026-11-02", text: "Omelette" },
          { date: "2026-02-30", text: "Riz" },
          { date: "2019-01-07", text: "Riz" },
          { date: "2026-11-04", text: "  " },
        ],
        "2026-11-01",
      ),
    ).toEqual([
      { date: "2026-11-02", text: "Poulet rôti, Frites, Omelette" },
      { date: "2026-11-03", text: "Lasagnes" },
    ]);
  });

  it("sans viande : retire les plats de viande, garde le poisson et les plats à virgule", () => {
    expect(
      withoutMeat(
        "Radis, Emincé de porc sauce oignon, cornichon et moutarde, Boulettes de sarrasin, Merlu pmd, Nuggets de blé",
      ),
    ).toBe("Radis, Boulettes de sarrasin, Merlu pmd, Nuggets de blé");
    expect(withoutMeat("Poulet rôti, Frites")).toBe("Frites");
    expect(withoutMeat("Poulet rôti")).toBe("Poulet rôti");
  });
});

describe("entrée, plat, dessert d'un menu de cantine", () => {
  it("range les plats, y compris plat de remplacement, fromage et accompagnement gratiné", () => {
    expect(
      canteenCourses(
        "Radis roses et beurre, Sauté de boeuf sauce échalote, Crêpe à l'emmental, Purée de potiron et pommes de terre, Yaourt nature, Moelleux parfum chocolat",
      ),
    ).toEqual({
      starter: ["Radis roses et beurre"],
      main: ["Sauté de boeuf sauce échalote", "Crêpe à l'emmental", "Purée de potiron et pommes de terre"],
      dessert: ["Yaourt nature", "Moelleux parfum chocolat"],
    });
    expect(
      canteenCourses("Filet de colin pané, Brocolis et emmental râpé, Camembert, Fruit de saison"),
    ).toEqual({
      starter: [],
      main: ["Filet de colin pané", "Brocolis et emmental râpé"],
      dessert: ["Camembert", "Fruit de saison"],
    });
  });

  it("un texte sans structure reste un plat", () => {
    expect(canteenCourses("carottes rapees coquillettes yaourt")).toEqual({
      starter: [],
      main: ["carottes rapees coquillettes yaourt"],
      dessert: [],
    });
  });
});
