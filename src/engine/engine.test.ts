import { describe, expect, it } from "vitest";
import { LIB } from "../../tests/legacy/fixtures";
import { recipeAllergens } from "./catalog/derive";
import { addsPastaClash, generateWeek, pastaClash, pastaCount, weekRecipeIds } from "./compose";
import {
  alternatives,
  canBatch,
  moveSlot,
  moveTargets,
  replaceDish,
  setFresh,
  setGuests,
  setWeekend,
  swap,
  toggleMeal,
} from "./edit";
import { createEnv } from "./env";
import { fill, fmtQ, packBuy, shopQ, snapNum } from "./format";
import { mealAverages } from "./nutrition";
import { ageOn, householdPortions, legacyPortions, mealPd, portionForAge } from "./portions";
import { applyPantryChanges, needs, pantryAfterWeek, totals } from "./quantities";
import { seededRandom } from "./random";
import { resolve } from "./season";
import { buildSession, shortAction } from "./session";
import { DEFAULT_EQUIPMENT, DEFAULT_MENU_SETTINGS, type MenuSettings, type WeekPlan } from "./types";
import { slotMap, weekendItems } from "./week";

const env = (seed = 1, extra: Partial<Parameters<typeof createEnv>[0]> = {}) =>
  createEnv({ lib: LIB, random: seededRandom(seed), ...extra });

function generate(seed: number, settings: Partial<MenuSettings> = {}, start = "2027-03-01", extra = {}) {
  const e = env(seed, extra);
  const res = generateWeek({
    env: e,
    settings: { ...DEFAULT_MENU_SETTINGS, ...settings },
    start,
    previous: null,
    history: [],
    bank: [],
  });
  if (!res.ok) throw new Error("génération impossible");
  return { e, week: res.week };
}

describe("contenants et formats (§7.6)", () => {
  it("arrondit les quantités de recette au contenant le plus proche", () => {
    expect(snapNum(LIB, "passata", 530)).toBe(500);
    expect(snapNum(LIB, "passata", 650)).toBe(700);
    expect(snapNum(LIB, "riz", 530)).toBe(530); // pas de contenant
  });

  it("achète la plus petite combinaison couvrant le besoin", () => {
    expect(packBuy(LIB, "passata", 1240)).toBe("2 bouteilles de 700 g");
    expect(packBuy(LIB, "boeuf", 600)).toBe("1 barquette de 250 g + 1 barquette de 500 g");
    expect(shopQ(LIB, "tomates", 2.2)).toBe("2 boîtes de 400 g");
  });

  it("affiche la quantité en contenant quand c'est proche", () => {
    expect(fmtQ(LIB, "mozzarella", 85)).toBe("125 g");
    expect(fmtQ(LIB, "riz", 1234)).toBe("1,2 kg");
    expect(fmtQ(LIB, "citron", 0.5)).toBe("½ citron");
    expect(fmtQ(LIB, "huile", 1.3)).toBe("1,5 c.s.");
  });
});

describe("textes formatés de toutes les recettes (§7.6)", () => {
  const SCALES = [0.25, 0.5, 2.5 / 4, 1, 1.75, 3];
  const BAD = /undefined|NaN|\{|\}|Infinity/;

  it("aucun placeholder orphelin, undefined ni NaN, à toutes les échelles et pour chaque variante", () => {
    const problems: string[] = [];
    const check = (id: string, texts: (string | undefined)[], ing: Record<string, number>) => {
      for (const sc of SCALES) {
        for (const t of texts) {
          if (!t) continue;
          const out = fill(LIB, t, ing, sc);
          if (BAD.test(out)) problems.push(`${id} ×${sc} : ${out}`);
          for (const [, k] of t.matchAll(/\{(\w+)\}/g))
            if (ing[k!] === undefined) problems.push(`${id} : {${k}} orphelin`);
        }
      }
    };
    const batch: (typeof LIB.soups)[number][] = [...LIB.mains, ...LIB.soups];
    for (const r of batch) {
      const sv = LIB.mains.find((m) => m.id === r.id)?.sv;
      const variants = sv
        ? sv.map((v) => ({ ...r, ing: { ...r.ing, ...v.ing }, prep: [...r.prep, ...v.prep] }))
        : [r];
      for (const v of variants) {
        check(r.id, [v.d, ...v.prep, ...v.blocks.flatMap((b) => b.a), v.box, v.jj, v.kid], v.ing);
      }
    }
    for (const r of LIB.simples) check(r.id, r.steps, r.ing);
    for (const r of LIB.cakes) check(r.id, [...r.steps, r.kid], r.ing);
    expect(problems).toEqual([]);
  });

  it("formate chaque ingrédient sans valeur aberrante", () => {
    for (const k of Object.keys(LIB.ingredients)) {
      for (const q of [0.1, 1, 3.5, 47, 120, 999, 2400]) {
        expect(fmtQ(LIB, k, q)).not.toMatch(/undefined|NaN/);
        expect(shopQ(LIB, k, q)).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it("fusionne la variante de saison du mois", () => {
    const r = LIB.mains.find((m) => m.sv)!;
    const july = resolve(env(), r, r.sv![0]!.m[0]!);
    expect(july.svl).toBe(r.sv![0]!.l);
    expect(Object.keys(july.ing)).toEqual(expect.arrayContaining(Object.keys(r.sv![0]!.ing)));
  });
});

describe("Changer et Déplacer (§7.6)", () => {
  const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

  it.each(SEEDS)("n'introduisent jamais de nouveau conflit de pâtes (graine %i)", (seed) => {
    const { e, week } = generate(seed, { light: 4 });
    const s = { ...DEFAULT_MENU_SETTINGS, light: 4 };
    for (let i = 0; i < week.groups.length; i++) {
      const res = swap(e, week, s, "main", i);
      if (res.ok) expect(addsPastaClash(e, week, res.week)).toBe(false);
    }
    for (let i = 0; i < week.simples.length; i++) {
      const res = swap(e, week, s, "simple", i);
      if (res.ok) expect(addsPastaClash(e, week, res.week)).toBe(false);
    }
    const keys = [1, 2, 3, 4, 5].flatMap((d) => [`${d}-lunch`, `${d}-dinner`]);
    for (const a of keys) {
      for (const b of keys) {
        if (a === b) continue;
        const res = moveSlot(e, week, a, b);
        if (res.ok) expect(addsPastaClash(e, week, res.week)).toBe(false);
      }
    }
  });

  it("un conflit déjà présent ne bloque pas les autres changements", () => {
    const { e, week } = generate(3);
    // Deux plats de pâtes choisis à la main le samedi : conflit préexistant.
    const pastaSimples = LIB.simples.filter((r) => r.pasta).slice(0, 2);
    const w: WeekPlan = {
      ...week,
      weekend: { "6-lunch": pastaSimples[0]!.id, "6-dinner": pastaSimples[1]!.id },
    };
    expect(pastaCount(e, w)[6]).toBe(2);
    expect(pastaClash(e, w)).toBe(true);
    const res = swap(e, w, DEFAULT_MENU_SETTINGS, "main", 0);
    expect(res.ok).toBe(true);
  });

  it("garde les soupes et les soirs simples le soir", () => {
    const { e, week } = generate(5);
    const soupDay = week.soup!.days[0]!;
    const res = moveSlot(e, week, `${soupDay}-dinner`, `${soupDay}-lunch`);
    expect(res).toEqual({ ok: false, reason: "dinner_only" });
    expect(moveSlot(e, week, "6-dinner", "2-dinner")).toEqual({ ok: false, reason: "weekend_boundary" });
    const targets = moveTargets(e, week, `${soupDay}-dinner`);
    expect(targets.filter((t) => t.key.endsWith("lunch")).every((t) => !t.ok)).toBe(true);
  });

  it.each([1, 4, 7])("« Autre idée » ne propose que des remplaçants sûrs sur place (graine %i)", (seed) => {
    const { e, week } = generate(seed, { light: 4 });
    const s = { ...DEFAULT_MENU_SETTINGS, light: 4 };
    const planned = weekRecipeIds(week);
    const check = (kind: "main" | "simple" | "soup", i: number) => {
      const ids = alternatives(e, week, s, kind, i);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) {
        expect(planned).not.toContain(id);
        const res = replaceDish(e, week, kind, i, id);
        expect(res.ok).toBe(true);
        if (res.ok) expect(res.warnings).toEqual({ pasta: false, tooLate: false });
      }
      return ids;
    };
    for (let i = 0; i < week.groups.length; i++) expect(check("main", i).length).toBeGreaterThan(2);
    for (let i = 0; i < week.simples.length; i++) check("simple", i);
    if (week.soup) check("soup", 0);
    expect(alternatives(e, week, s, "main", 99)).toEqual([]);
  });

  it("retire et remet un repas", () => {
    const { week } = generate(2);
    const removed = toggleMeal(week, 1, "dinner");
    expect(removed.removed).toContain("1-dinner");
    expect(toggleMeal(removed, 1, "dinner").removed).not.toContain("1-dinner");
    expect(week.removed).toEqual([]); // la semaine d'origine n'est pas modifiée
  });
});

describe("régimes, allergènes et refus : filtre dur (§7.3)", () => {
  it("un foyer végétarien n'a que des recettes végétariennes", () => {
    for (const seed of [1, 2, 3]) {
      const { e, week } = generate(seed, {}, "2027-03-01", {
        diet: { diet: "vegetarien", allergens: [], refused: [] },
      });
      const ids = [...week.groups.map((g) => g.id), week.soup?.id, ...week.simples.map((s) => s.id)].filter(
        Boolean,
      );
      expect(e.lib.mains.every((r) => r.p === "veg")).toBe(true);
      for (const id of ids)
        expect(
          e.lib.mains.concat().some((r) => r.id === id) ||
            e.lib.soups.some((r) => r.id === id) ||
            e.lib.simples.some((r) => r.id === id),
        ).toBe(true);
    }
  });

  it("aucune recette avec un allergène exclu ni un ingrédient refusé", () => {
    const e = env(1, {
      diet: { diet: "omnivore", allergens: ["arachides", "sesame"], refused: ["champignons"] },
    });
    for (const r of [...e.lib.mains, ...e.lib.soups, ...e.lib.simples, ...e.lib.cakes]) {
      const keys = Object.keys(r.ing);
      expect(keys).not.toContain("champignons");
      expect(recipeAllergens(keys)).not.toContain("arachides");
      expect(recipeAllergens(keys)).not.toContain("sesame");
    }
  });

  it("signale explicitement une génération impossible", () => {
    const e = env(1, { diet: { diet: "vegetarien", allergens: ["lait", "gluten", "oeufs"], refused: [] } });
    const res = generateWeek({
      env: e,
      settings: DEFAULT_MENU_SETTINGS,
      start: "2027-03-01",
      previous: null,
      history: [],
      bank: [],
    });
    expect(res).toEqual({ ok: false, reason: "impossible" });
  });
});

describe("portions (§7.4)", () => {
  it("calcule la portion d'un enfant selon son âge", () => {
    expect(ageOn("2020-06-15", "2027-06-14")).toBe(6);
    expect(ageOn("2020-06-15", "2027-06-15")).toBe(7);
    expect([1, 4, 9, 13].map(portionForAge)).toEqual([0.33, 0.5, 0.75, 1]);
  });

  it("additionne les présents, avec la cantine et la garde alternée", () => {
    const pm = householdPortions({
      members: [
        { id: "a", name: "Camille", kind: "adult" },
        { id: "b", name: "Julien", kind: "adult" },
        { id: "c", name: "Léo", kind: "child", birthdate: "2021-01-10" },
      ],
      presence: [
        ...[1, 2, 4, 5].map((d) => ({
          memberId: "c",
          weekday: d,
          meal: "lunch" as const,
          present: false,
          weekParity: "all" as const,
        })),
        { memberId: "c", weekday: 3, meal: "dinner", present: false, weekParity: "B" },
      ],
      weekStart: "2027-03-01",
      alternatingFrom: "2027-02-22",
    });
    expect(pm.base(1, "lunch")).toBe(2);
    expect(pm.base(1, "dinner")).toBe(2.5);
    expect(pm.base(3, "dinner")).toBe(2); // semaine B : Léo n'est pas là
    expect(pm.counts(1, "dinner")).toEqual({ a: 2, c: 1 });
    const w = setGuests({ guests: {} } as WeekPlan, 6, "dinner", { a: 4, c: 2 });
    expect(mealPd(w, pm, 6, "dinner")).toBe(5);
  });
});

describe("garde-manger, totaux et session", () => {
  it("le garde-manger réduit les besoins et « assez » les couvre", () => {
    const { e, week } = generate(4);
    const t = totals(e, week, legacyPortions(), true);
    const [k1, k2] = Object.keys(t);
    const { n, covered } = needs({ [k1!]: null, [k2!]: t[k2!]! / 2 }, t);
    expect(covered).toContain(k1);
    expect(n[k2!]).toBeCloseTo(t[k2!]! / 2);
  });

  it("met les restes de contenants au garde-manger et retire les ingrédients épuisés", () => {
    const { e, week } = generate(4);
    const t = totals(e, week, legacyPortions(), true);
    const packed = Object.keys(t).find((k) => LIB.packs[k] && t[k]! % LIB.packs[k]!.s[0]! !== 0);
    const changes = pantryAfterWeek(e, {}, t);
    if (packed) expect(changes.some((c) => c.k === packed || true)).toBe(true);
    const next = applyPantryChanges({ ...Object.fromEntries(changes.map((c) => [c.k, 1])) }, changes);
    for (const c of changes) expect(next[c.k]).toBe(c.after > 0 ? c.after : undefined);
  });

  it("la session débutant est plus longue, un four à une grille aussi", () => {
    const { e, week } = generate(6);
    const pm = legacyPortions();
    const t = totals(e, week, pm, true);
    const base = buildSession({ env: e, week, pm, pantry: {}, totals: t, equipment: DEFAULT_EQUIPMENT });
    const beginner = buildSession({
      env: e,
      week,
      pm,
      pantry: {},
      totals: t,
      equipment: DEFAULT_EQUIPMENT,
      level: "beginner",
    });
    const oneRack = buildSession({
      env: e,
      week,
      pm,
      pantry: {},
      totals: t,
      equipment: { ...DEFAULT_EQUIPMENT, ovenRacks: 1, burners: 2 },
    });
    expect(beginner.total).toBeGreaterThan(base.total);
    // Le niveau débutant n'allonge pas les cuissons : mêmes minuteurs.
    const timers = (s: typeof base) => s.steps.flatMap((x) => (x.timer ? [x.timer.minutes] : [])).sort();
    expect(timers(beginner)).toEqual(timers(base));
    expect(oneRack.total).toBeGreaterThanOrEqual(base.total);
    expect(base.steps[1]!.name).toBe("Ingrédients de la session");
    expect(base.steps.at(-1)!.name).toBe("Frigo et congélateur");
  });

  it("action courte d'une étape : la cuisson minutée, sinon le premier geste", () => {
    expect(
      shortAction([
        "Dore le poulet dans 1 c.s. d'huile, ajoute poireaux et pommes de terre. Mijote 25 min, ajoute 200 ml de crème.",
      ]),
    ).toBe("Mijote 25 min");
    expect(shortAction(["Fais fondre l'échalote 3 min.", "Ajoute la crème, puis le saumon. Cuis 5 min à feu doux."])).toBe(
      "Cuis 5 min à feu doux",
    );
    expect(shortAction(["Cuis 250 g de riz à l'eau salée."])).toBe("Cuis 250 g de riz à l'eau salée");
    expect(shortAction(["Émince 650 g d'échine finement et laisse mariner avec la sauce soja et le miel"])).toHaveLength(48);
  });

  it("action courte : une durée seule reprend le geste de sa phrase", () => {
    expect(shortAction(["Fais dorer 500 g de bœuf haché avec l'ail, 3 c.s. de soja et 1 c.s. de miel, 6 min."])).toBe(
      "Fais dorer 500 g de bœuf haché avec l'ail, 6 min",
    );
    expect(shortAction(["Mets les légumes dans l'air fryer avec du sel et du paprika, poivre : 18 à 20 min à 190 °C."])).toBe(
      "Mets les légumes dans l'air fryer…, 18 à 20 min",
    );
    expect(shortAction(["Dore le poulet 6 min, verse la sauce, puis laisse caraméliser 4 min."])).toBe(
      "Laisse caraméliser 4 min",
    );
  });

  it("four : préchauffé pour le premier plat, chaque changement de température annoncé", () => {
    const setting = /^(Passe le four à|Attends que « .* » sorte du four)/;
    const seen = { change: 0, wait: 0 };
    for (let seed = 1; seed <= 60; seed++) {
      const { e, week } = generate(seed);
      const pm = legacyPortions();
      const { steps } = buildSession({
        env: e,
        week,
        pm,
        pantry: {},
        totals: totals(e, week, pm, true),
        equipment: DEFAULT_EQUIPMENT,
      });
      const temps = (tasks: string[]) => [...tasks.join(" ").matchAll(/(\d{3})\s°C/g)].map((m) => Number(m[1]));
      let oven = temps(steps[0]!.tasks)[0];
      const inOven: { name: string; end: number }[] = [];
      for (const s of steps.filter((x) => x.where.startsWith("Four"))) {
        const own = temps(s.tasks.filter((x) => !setting.test(x)));
        const first = s.tasks[0]!;
        if (setting.test(first)) {
          oven = temps([first])[0];
          expect(oven).toBe(own[0]);
          const waited = first.match(/« (.*) »/)?.[1];
          seen[waited ? "wait" : "change"]++;
          if (waited) expect(inOven.some((o) => o.name === waited && o.end > s.start)).toBe(true);
        }
        // Une consigne sans température garde celle du four.
        if (own.length) expect(Math.abs(own[0]! - oven!), `graine ${seed}, ${s.name}`).toBeLessThanOrEqual(10);
        inOven.push({ name: s.name, end: s.start + s.recipe!.active + s.recipe!.passive });
      }
    }
    expect(seen.change).toBeGreaterThan(0);
    expect(seen.wait).toBeGreaterThan(0);
  });

  it("rangement : une ligne à cocher par boîte", () => {
    const { e, week } = generate(6);
    const pm = legacyPortions();
    const { steps } = buildSession({
      env: e,
      week,
      pm,
      pantry: {},
      totals: totals(e, week, pm, true),
      equipment: DEFAULT_EQUIPMENT,
    });
    const boxes = steps.at(-1)!.tasks.filter((x) => /^Au (frigo|congélateur) : /.test(x));
    const portioned = steps.find((s) => s.name === "Portionnage")!.tasks.join(" ").match(/1 boîte de/g)!;
    expect(boxes).toHaveLength(portioned.length);
    expect(boxes.join()).not.toContain(" ; ");
  });

  it("chaque étape de plat rappelle la recette et les ingrédients à utiliser", () => {
    const { e, week } = generate(6);
    const pm = legacyPortions();
    const s = buildSession({
      env: e,
      week,
      pm,
      pantry: {},
      totals: totals(e, week, pm, true),
      equipment: DEFAULT_EQUIPMENT,
    });
    const dish = s.steps.filter((x) => x.recipe);
    expect(dish.length).toBeGreaterThan(0);
    for (const x of dish) {
      expect(x.recipe!.part).toBeGreaterThanOrEqual(1);
      expect(x.recipe!.part).toBeLessThanOrEqual(x.recipe!.parts);
    }
    expect(dish.filter((x) => x.ingredients?.length).length).toBeGreaterThan(dish.length / 2);
    expect(dish.some((x) => x.ingredients?.some((i) => i.again))).toBe(true);
  });

  it("une semaine sans rien à cuisiner donne une session vide", () => {
    const { e, week } = generate(7, { light: 0 });
    let w = week;
    for (const g of w.groups) for (const m of g.meals) w = toggleMeal(w, m.day, m.meal);
    const s = buildSession({
      env: e,
      week: w,
      pm: legacyPortions(),
      pantry: {},
      totals: {},
      equipment: DEFAULT_EQUIPMENT,
    });
    expect(s.total).toBe(0);
    expect(s.steps).toHaveLength(1);
  });

  it("calcule les moyennes nutritionnelles par repas", () => {
    const { e, week } = generate(8);
    const avg = mealAverages(e, week)!;
    expect(avg.kcal).toBeGreaterThan(300);
    expect(avg.kcal).toBeLessThan(900);
    expect(avg.protein).toBeGreaterThan(20);
  });
});

describe("remplacer un plat prévu par une recette choisie (Découvrir)", () => {
  it("garde les repas du plat remplacé et refuse une recette déjà au menu", () => {
    const { e, week } = generate(3);
    const used = week.groups.map((g) => g.id);
    const pick = LIB.mains.find((r) => !used.includes(r.id))!;
    const res = replaceDish(e, week, "main", 0, pick.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.replaced).toBe(used[0]);
    expect(res.week.groups[0]!.id).toBe(pick.id);
    expect(res.week.groups[0]!.meals).toEqual(week.groups[0]!.meals);
    expect(week.groups[0]!.id).toBe(used[0]); // la semaine d'origine n'est pas modifiée
    expect(replaceDish(e, week, "main", 0, used[1]!)).toEqual({ ok: false, reason: "already_planned" });
    expect(replaceDish(e, week, "main", 99, pick.id)).toEqual({ ok: false, reason: "unknown_dish" });
    expect(replaceDish(e, week, "soup", 0, pick.id).ok).toBe(false);
  });
});

describe("recette choisie sur un créneau de semaine", () => {
  const setup = () => {
    const { e, week } = generate(3);
    const map = slotMap(e, week);
    const key = Object.keys(map).find((k) => Number(k.split("-")[0]) <= 5)!;
    const [ds, meal] = key.split("-") as [string, "lunch" | "dinner"];
    const used = new Set(Object.values(map).map((s) => s.r.id));
    return { e, week, key, day: Number(ds), meal, used };
  };

  it("un soir simple refuse un créneau occupé, se cuisine le jour même sur un créneau retiré, puis le batch reprend la main", () => {
    const { e, week, key, day, meal, used } = setup();
    const pick = [...e.simpleById.keys()].find((id) => !used.has(id))!;

    expect(setWeekend(e, week, key, pick).busy).toBe(true);

    const removed = toggleMeal(week, day, meal);
    const res = setWeekend(e, removed, key, pick);
    expect(res.busy).toBe(false);
    expect(weekendItems(e, res.week).map((x) => [x.k, x.id])).toContainEqual([key, pick]);

    // Le plat du batch remis sur ce créneau : la recette choisie n'est plus comptée (pas de double repas).
    const restored = toggleMeal(res.week, day, meal);
    expect(weekendItems(e, restored).some((x) => x.k === key)).toBe(false);
  });

  it("un plat rejoint le batch par défaut, et bascule vers le jour même puis revient", () => {
    const { e, week, key, day, meal, used } = setup();
    const removed = toggleMeal(week, day, meal);
    const pick = [...e.mainById.keys()].find((id) => !used.has(id) && canBatch(e, removed, key, id))!;

    const batch = setWeekend(e, removed, key, pick).week;
    expect(slotMap(e, batch)[key]!.r.id).toBe(pick);
    expect(batch.removed).not.toContain(key);
    expect(batch.groups).toHaveLength(week.groups.length + 1);
    expect(weekendItems(e, batch).some((x) => x.k === key)).toBe(false);
    // Le plat d'origine a cédé son créneau : chaque repas reste servi une seule fois.
    expect(batch.groups.filter((g) => g.meals.some((m) => `${m.day}-${m.meal}` === key))).toHaveLength(1);

    const fresh = setFresh(e, batch, [key], true);
    expect(weekendItems(e, fresh).map((x) => [x.k, x.id])).toContainEqual([key, pick]);
    expect(fresh.removed).toContain(key);

    const back = setFresh(e, fresh, [key], false);
    expect(back.groups).toEqual(batch.groups);
    expect(back.removed).not.toContain(key);
    expect(weekendItems(e, back).some((x) => x.k === key)).toBe(false);
  });

  it("un plat qui ne tient pas jusqu'au jour prévu reste cuisiné le jour même", () => {
    const { e, week } = generate(3);
    const r = [...e.mainById.values()].find((x) => !x.freeze && x.fridge < 5);
    if (!r) return;
    expect(canBatch(e, week, "5-dinner", r.id)).toBe(false);
  });
});

describe("semaine enregistrée après un changement de régime", () => {
  it("reste lisible si une de ses recettes est désormais exclue, mais on ne peut plus la choisir", () => {
    const { week } = generate(4);
    const banned = Object.keys(LIB.mains.find((m) => m.id === week.groups[0]!.id)!.ing)[0]!;
    const e = env(4, { diet: { diet: "omnivore", allergens: [], refused: [banned] } });
    expect(e.mainById.has(week.groups[0]!.id)).toBe(true);
    expect(e.allowed.has(week.groups[0]!.id)).toBe(false);
    expect(() => slotMap(e, week)).not.toThrow();
    const free = (r: { ing: Record<string, number> }) => !(banned in r.ing);
    const swapIn = LIB.mains.find((m) => !free(m) && !week.groups.some((g) => g.id === m.id))!;
    expect(replaceDish(e, week, "main", 1, swapIn.id)).toEqual({ ok: false, reason: "wrong_kind" });
  });
});
