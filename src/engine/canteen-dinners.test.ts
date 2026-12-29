import { describe, expect, it } from "vitest";
import { dinnersFor, readCanteenWeek } from "./canteen-dinners";

const TODAY = "2026-12-29"; // mardi

describe("lecture d'une semaine de cantine collée", () => {
  it("lit les jours sans date, sans prendre le numéro du jour pour un plat", () => {
    expect(readCanteenWeek("Lundi 4 : Carottes, Rôti de dinde\nMARDI\nSalade\nColin, riz\nMercredi :\nJeudi - Pizza", TODAY)).toEqual([
      { day: 1, text: "Carottes, Rôti de dinde" },
      { day: 2, text: "Salade, Colin, riz" },
      { day: 4, text: "Pizza" },
    ]);
  });

  it("garde une seule semaine d'un menu daté : la première qui n'est pas passée", () => {
    const month = "Lundi 14 décembre : Steak\nLundi 4 janvier : Poulet\nMardi 5 janvier : Colin\nLundi 11 janvier : Pizza";
    expect(readCanteenWeek(month, TODAY)).toEqual([
      { day: 1, text: "Poulet" },
      { day: 2, text: "Colin" },
    ]);
    // Le samedi, la semaine qui se termine n'intéresse plus personne.
    expect(readCanteenWeek("Vendredi 8 janvier : Colin\nLundi 11 janvier : Pizza", "2027-01-09")).toEqual([
      { day: 1, text: "Pizza" },
    ]);
    // Rien à venir : la dernière semaine connue plutôt que rien.
    expect(readCanteenWeek("Jeudi 10 décembre : Steak\nLundi 14 décembre : Colin", TODAY)).toEqual([{ day: 1, text: "Colin" }]);
  });

  it("ne prend pas « 1/2 pomelo » pour une date", () => {
    const week = [
      { day: 1, text: "½ pomelo, Steak haché" },
      { day: 2, text: "Colin" },
    ];
    expect(readCanteenWeek("Lundi : 1/2 pomelo, Steak haché\nMardi : Colin", TODAY)).toEqual(week);
    expect(readCanteenWeek("Lundi 04/01 : 1/2 pomelo, Steak haché\nMardi 05/01 : Colin", TODAY)).toEqual(week);
    expect(readCanteenWeek("Lundi 1/2 : Steak\nMardi 2/2 : Colin", "2027-01-30")).toHaveLength(2);
  });

  it("ne renvoie rien sans jour reconnaissable", () => {
    expect(readCanteenWeek("", TODAY)).toEqual([]);
    expect(readCanteenWeek("Carottes râpées, poulet, riz", TODAY)).toEqual([]);
  });
});

describe("dîners sans doublon", () => {
  const options = [
    { slug: "pates-thon", groups: ["pâtes", "poisson"] },
    { slug: "riz-poulet", groups: ["riz", "volaille"] },
    { slug: "omelette", groups: ["œufs"] },
    { slug: "soupe", groups: [] },
  ];

  it("n'a jamais de base commune avec le midi, ni deux fois le même dîner", () => {
    const lunches = [
      { day: 1, text: "Poulet, pâtes" },
      { day: 2, text: "Colin, riz" },
      { day: 4, text: "Omelette" },
    ];
    for (let round = 0; round < 20; round++) {
      const picks = dinnersFor(lunches, options, round);
      const slugs = picks.map((p) => p.dinner?.slug).filter(Boolean);
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const p of picks) expect(p.dinner?.groups.some((g) => p.groups.includes(g)) ?? false).toBe(false);
    }
  });

  it("propose d'autres dîners pour un autre menu, les mêmes pour le même", () => {
    const pool = Array.from({ length: 60 }, (_, i) => ({ slug: `diner-${i}`, groups: [] }));
    const week = (text: string) => dinnersFor([{ day: 1, text }], pool).map((p) => p.dinner!.slug)[0];
    expect(week("Colin, riz")).toBe(week("Colin, riz"));
    expect(new Set(["Colin", "Poulet", "Steak", "Omelette", "Pizza", "Lentilles"].map(week)).size).toBeGreaterThan(3);
  });

  it("dit quand il ne reste rien plutôt que de proposer un doublon", () => {
    expect(dinnersFor([{ day: 1, text: "Omelette" }], [options[2]!])[0]!.dinner).toBeNull();
  });

  it("varie les soirs et change de proposition d'un tour à l'autre", () => {
    const eggs = [
      { slug: "a", groups: ["œufs"] },
      { slug: "b", groups: ["œufs"] },
      { slug: "c", groups: ["riz"] },
    ];
    const lunches = [
      { day: 1, text: "Colin" },
      { day: 2, text: "Colin" },
    ];
    const firsts = new Set<string>();
    for (let round = 0; round < 20; round++) {
      const picks = dinnersFor(lunches, eggs, round);
      expect(new Set(picks.flatMap((p) => p.dinner!.groups)).size).toBe(2);
      firsts.add(picks[0]!.dinner!.slug);
    }
    expect(firsts.size).toBeGreaterThan(1);
  });
});
