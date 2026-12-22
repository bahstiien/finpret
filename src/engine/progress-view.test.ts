import { describe, expect, it } from "vitest";
import {
  badgeCrossed,
  badgeLadder,
  buildCountries,
  buildFrise,
  buildSeasons,
  nextQuarterStart,
  quarterTokens,
  seasonCards,
  seasonEnd,
  upcomingSession,
} from "./progress-view";

const catalog = [
  { id: "a", name: "Ramen", origin: "jp", kind: "main" },
  { id: "b", name: "Soupe miso", origin: "jp", kind: "soup" },
  { id: "c", name: "Tacos", origin: "mx", kind: "simple" },
  { id: "d", name: "Brioche", origin: "fr", kind: "cake" },
  { id: "e", name: "Pizza", origin: "it", kind: "main" },
  { id: "f", name: "Bowl", origin: null, kind: "main" },
];

describe("buildCountries", () => {
  it("un tampon par pays du catalogue, hors goûters et sans origine", () => {
    expect(buildCountries(catalog, []).map((c) => c.code)).toEqual(["it", "jp", "mx"]);
  });

  it("obtenus d'abord par date, puis vides par ordre alphabétique", () => {
    const list = buildCountries(catalog, [
      { recipeId: "c", cookedOn: "2027-03-01" },
      { recipeId: "a", cookedOn: "2027-02-01" },
    ]);
    expect(list.map((c) => c.code)).toEqual(["jp", "mx", "it"]);
    expect(list[0]).toMatchObject({ label: "Japon", total: 2, earned: true });
    expect(list[0]?.cooked).toEqual([{ id: "a", name: "Ramen", on: "2027-02-01" }]);
    expect(list[0]?.remaining).toEqual([{ id: "b", name: "Soupe miso" }]);
  });

  it("un pays ajouté au catalogue apparaît comme tampon vide", () => {
    const list = buildCountries([...catalog, { id: "z", name: "Kimchi", origin: "kr", kind: "main" }], []);
    expect(list.find((c) => c.code === "kr")).toMatchObject({ earned: false, total: 1 });
  });
});

describe("buildSeasons", () => {
  it("huit saisons : année précédente et année en cours", () => {
    const s = buildSeasons(
      "2027-10-05",
      new Map([
        ["2027-autumn", 6],
        ["2026-winter", 2],
      ]),
      new Set(),
    );
    expect(s).toHaveLength(8);
    expect(s[0]?.key).toBe("2026-winter");
    expect(s.find((x) => x.key === "2027-autumn")?.earned).toBe(true);
    expect(s.find((x) => x.key === "2026-winter")).toMatchObject({ count: 2, earned: false });
  });

  it("décembre appartient à l'hiver de l'année suivante", () => {
    expect(buildSeasons("2026-12-20", new Map(), new Set()).at(-1)?.key).toBe("2027-autumn");
  });
});

describe("buildFrise", () => {
  it("12 semaines, la semaine en cours en dernier, none avant la série", () => {
    const f = buildFrise(
      [
        { weekStart: "2027-02-01", outcome: "done" },
        { weekStart: "2027-02-08", outcome: "paused" },
      ],
      "2027-02-15",
      "todo",
    );
    expect(f).toHaveLength(12);
    expect(f.at(-1)).toEqual({ weekStart: "2027-02-15", current: true, state: "todo" });
    expect(f.at(-2)?.state).toBe("paused");
    expect(f.at(-3)?.state).toBe("done");
    expect(f[0]?.state).toBe("none");
  });
});

describe("jetons de pause du trimestre", () => {
  it("prend les pauses du trimestre de la semaine active, posées à l'avance comprises", () => {
    const h = [
      { weekStart: "2026-09-28", outcome: "paused" },
      { weekStart: "2026-10-12", outcome: "paused" },
      { weekStart: "2026-10-19", outcome: "done" },
      { weekStart: "2026-12-21", outcome: "paused" },
    ];
    expect(quarterTokens(h, "2026-11-09")).toEqual([
      { weekStart: "2026-10-12", upcoming: false },
      { weekStart: "2026-12-21", upcoming: true },
    ]);
  });
  it("trimestre suivant", () => {
    expect(nextQuarterStart("2026-11-09")).toBe("2027-01-01");
    expect(nextQuarterStart("2026-02-10")).toBe("2026-04-01");
  });
});

describe("badges", () => {
  it("obtenus, en cours puis à venir ; le dernier couvre tout le passeport", () => {
    const l = badgeLadder(9, 19);
    expect(l.map((b) => [b.key, b.at, b.state])).toEqual([
      ["curious", 3, "earned"],
      ["traveler", 6, "earned"],
      ["globetrotter", 12, "current"],
      ["explorer", 18, "locked"],
      ["world", 19, "locked"],
    ]);
    expect(l[2]?.progress).toBe(0.75);
  });
  it("badge franchi par une session", () => {
    expect(badgeCrossed(5, 6, 19)?.key).toBe("traveler");
    expect(badgeCrossed(6, 7, 19)).toBeNull();
    expect(badgeCrossed(2, 7, 19)?.key).toBe("traveler");
  });
});

describe("saisons du passeport", () => {
  it("en cours, deux précédentes, la suivante", () => {
    const c = seasonCards("2026-11-06", new Map([["2026-summer", 6], ["2026-spring", 4], ["2026-autumn", 4]]), new Set(), "2026-04-01");
    expect(c.current).toMatchObject({ key: "2026-autumn", state: "current", count: 4 });
    expect(c.others.map((s) => [s.key, s.state])).toEqual([
      ["2026-spring", "missed"],
      ["2026-summer", "earned"],
      ["2027-winter", "upcoming"],
    ]);
    expect(seasonEnd("2026-autumn")).toBe("2026-11-30");
    expect(seasonEnd("2028-winter")).toBe("2028-02-29");
  });

  it("ne montre pas comme manquées les saisons finies avant la création du foyer", () => {
    const keys = (since: string, earned = new Set<string>()) =>
      seasonCards("2026-12-21", new Map(), earned, since).others.map((s) => s.key);
    expect(keys("2026-12-21")).toEqual(["2027-spring"]);
    // Foyer créé en cours d'automne : l'automne compte.
    expect(keys("2026-11-30")).toEqual(["2026-autumn", "2027-spring"]);
    // Un tampon obtenu reste visible.
    expect(keys("2026-12-21", new Set(["2026-summer"]))).toEqual(["2026-summer", "2027-spring"]);
  });
});

describe("upcomingSession", () => {
  // Lundi 21/12/2026 : semaine active du 21, session du dimanche 20 déjà passée.
  it("sans menu cette semaine : le prochain jour de session", () => {
    expect(upcomingSession("2026-12-21", 0, "2026-12-21", false)).toEqual({ on: "2026-12-27", late: false });
  });
  it("menu prévu, jour passé : possible jusqu'au mercredi", () => {
    expect(upcomingSession("2026-12-21", 0, "2026-12-22", true)).toEqual({ on: "2026-12-23", late: true });
  });
  it("jour à venir ou aujourd'hui : inchangé", () => {
    expect(upcomingSession("2026-12-28", 0, "2026-12-27", true)).toEqual({ on: "2026-12-27", late: false });
    expect(upcomingSession("2026-12-28", 6, "2026-12-24", true)).toEqual({ on: "2026-12-26", late: false });
  });
  it("jamais de date passée, quel que soit le jour", () => {
    for (let session = 0; session < 7; session++)
      for (const [active, days] of [
        ["2026-12-21", ["2026-12-21", "2026-12-22", "2026-12-23"]],
        ["2026-12-28", ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]],
      ] as const)
        for (const today of days)
          for (const plan of [true, false])
            expect(upcomingSession(active, session, today, plan).on >= today).toBe(true);
  });
});
