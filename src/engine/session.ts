import { engineFr } from "@/i18n/engine";
import { bankRecipe, type Env } from "./env";
import { fill, fmtP, fmtQ, fmtRaw } from "./format";
import { ingredientChip, mentionedIngredients, scaleText, scaledQty } from "./step-details";
import { mealPd, type PortionModel } from "./portions";
import { pantryAfterWeek, type Totals } from "./quantities";
import type { Equipment, Pantry, SessionLevel, WeekPlan } from "./types";
import { activeMains, activeSimples, activeSoup, dayShort, isRemoved, mealLabel } from "./week";

/** Session du dimanche (§7.5) : port de buildSession. */

const t = engineFr.session;

type Block = { mode: string; active: number; passive: number; wait?: false; a: string[] };

export type SessionStep = {
  /** Minutes depuis le début de la session. */
  start: number;
  name: string;
  where: string;
  tasks: string[];
  timer?: { label: string; minutes: number };
  /** Étape d'un plat : nom complet, rang de l'étape dans la recette, temps de travail et de cuisson (minutes). */
  recipe?: { name: string; part: number; parts: number; active: number; passive: number };
  /** Étape d'un plat : action courte (« Mijote 25 min »), pour le suivi par recette et le nom du minuteur. */
  action?: string;
  /** Ingrédients cités dans l'étape : libellé avec quantité, nom court ; `again` : déjà utilisé plus tôt dans le plat. */
  ingredients?: { text: string; name: string; again: boolean }[];
  /** Dernière étape : proposer de ranger les plats doublés et de mettre à jour le garde-manger. */
  actions?: { bankDoubles: boolean; pantryUpdate: boolean };
};

export type Session = {
  steps: SessionStep[];
  /** Durée totale (minutes), fin de cuisson, temps de travail actif. */
  total: number;
  cook: number;
  active: number;
};

export type SessionInput = {
  env: Env;
  week: WeekPlan;
  pm: PortionModel;
  pantry: Pantry;
  /** Totaux de la semaine (pour les restes du garde-manger). */
  totals: Totals;
  equipment: Equipment;
  /** Niveau débutant : +20 % de temps de travail actif (pas de cuisson). */
  level?: SessionLevel;
};

/**
 * Action courte d'une étape : la dernière proposition qui donne une durée (la cuisson qu'on minute),
 * sinon la première proposition ; 48 caractères au plus.
 */
export function shortAction(tasks: string[]): string {
  // Coupe aux virgules et aux fins de phrase (pas dans « 1 c.s. d'huile »).
  const sentences = tasks
    .flatMap((x) => x.split(/(?<=[.;!])\s+(?=[A-ZÀ-Ý])/))
    .map((x) => x.split(/,\s+/).map((p) => p.trim().replace(/[.;]$/, "")).filter(Boolean))
    .filter((x) => x.length);
  const timed = /\d+\s*min\b/;
  const sentence = sentences.findLast((x) => x.some((p) => timed.test(p)));
  const pick = sentence?.findLast((p) => timed.test(p)) ?? sentences[0]?.[0] ?? "";
  // « … avec l'ail, 6 min » : une durée seule ne dit pas quoi faire, on reprend le geste qui ouvre la phrase.
  const alone = pick !== sentence?.[0] && /^\d|: \d/.test(pick) && pick.match(/\d+(?: à \d+)?\s*min\b/)?.[0];
  if (alone) return `${cut(sentence![0]!, 46 - alone.length)}, ${alone}`;
  const verb = pick.replace(/^puis /, "");
  return cut(verb.charAt(0).toUpperCase() + verb.slice(1), 48);
}

const cut = (x: string, max: number) => (x.length > max ? `${x.slice(0, max - 1).trimEnd()}…` : x);

/** Écart de four sans effet sur la cuisson : deux plats à 190 et 200 °C cuisent ensemble. */
const OVEN_MARGIN = 10;

/** Températures de four citées dans une consigne (« enfourne 20 min à 200 °C »). */
const ovenTemps = (tasks: string[]) => [...tasks.join(" ").matchAll(/(\d{3})\s?°C/g)].map((m) => Number(m[1]));

export function buildSession(input: SessionInput): Session {
  const { env, week, pm, equipment } = input;
  const lib = env.lib;
  const margin = input.level === "beginner" ? 1.2 : 1;
  // Seul le travail actif s'allonge : la cuisson (et son minuteur) ne dépend pas du niveau.
  const scaleBlock = (b: Block): Block => (margin === 1 ? b : { ...b, active: Math.round(b.active * margin) });

  const mains = activeMains(env, week, pm);
  const so = activeSoup(env, week, pm);
  const items: {
    r: {
      s: string;
      n: string;
      ing: Record<string, number>;
      prep: string[];
      blocks: Block[];
      jj?: string;
      sv?: { l: string; ing: Record<string, number> }[];
      svl?: string;
    };
    sc: number;
    blocks: Block[];
  }[] = [];
  for (const x of mains) {
    if (x.P) {
      items.push({
        r: x.r,
        sc: x.cookP / 4,
        blocks: [{ mode: "plan", active: x.r.prepMin, passive: 0, a: x.r.prep }, ...x.r.blocks].map(
          scaleBlock,
        ),
      });
    }
  }
  if (so && so.P) {
    items.push({
      r: so.r,
      sc: so.P / 4,
      blocks: [{ mode: "plan", active: so.r.prepMin, passive: 0, a: so.r.prep }, ...so.r.blocks].map(
        scaleBlock,
      ),
    });
  }
  if (!items.length) {
    return {
      steps: [{ start: 0, name: t.nothing.name, where: t.nothing.where, tasks: [t.nothing.task] }],
      total: 0,
      cook: 0,
      active: 0,
    };
  }

  // Postes et consignes sont déjà adaptés aux appareils du foyer (`createEnv`, option `equipment`).
  const hasOven = items.some((it) => it.blocks.some((b) => b.mode === "four"));
  const racks = Math.max(1, equipment.ovenRacks);
  // Température à l'entrée et à la fin de chaque passage au four ; une consigne sans température (« enfourne 12 min de
  // plus ») garde celle du passage précédent du même plat.
  const oven = items.map((it) => {
    let last = 180;
    return it.blocks.map((b) => {
      const temps = b.mode === "four" ? ovenTemps(b.a) : [];
      const from = temps[0] ?? last;
      last = temps.at(-1) ?? last;
      return { from, to: last };
    });
  });

  // Ingrédients de la session, sans ceux servis uniquement le jour du repas (jj).
  const sess: Record<string, number> = {};
  for (const it of items) {
    const r = it.r;
    const used = new Set<string>();
    for (const text of [...(r.prep ?? []), ...(r.blocks ?? []).flatMap((b) => b.a)]) {
      for (const m of text.match(/\{(\w+)\}/g) ?? []) used.add(m.slice(1, -1));
    }
    const jjOnly = new Set(
      (r.jj?.match(/\{(\w+)\}/g) ?? []).map((m) => m.slice(1, -1)).filter((k) => !used.has(k)),
    );
    for (const k in r.ing) {
      if (jjOnly.has(k) || !lib.ingredients[k]) continue;
      sess[k] = (sess[k] ?? 0) + scaledQty(lib, k, r.ing[k]!, it.sc);
    }
  }
  const order = [...lib.aisles.map(([k]) => k), "base"];
  const ingLines = Object.keys(sess)
    .sort(
      (a, b) =>
        order.indexOf(lib.ingredients[a]!.c) - order.indexOf(lib.ingredients[b]!.c) ||
        lib.ingredients[a]!.l.localeCompare(lib.ingredients[b]!.l),
    )
    .map((k) => t.ingredients.line(lib.ingredients[k]!.l, fmtQ(lib, k, sess[k]!)));

  const steps: SessionStep[] = [
    {
      start: 0,
      name: t.setup.name,
      where: t.setup.where,
      tasks: [
        // Remplacé après l'ordonnancement par la température du premier plat au four.
        hasOven ? t.setup.preheat(180, racks) : t.setup.noOven,
        ...(items.some((it) => it.blocks.some((b) => b.mode === "airfryer"))
          ? [t.setup.airfryer]
          : []),
        t.setup.wash,
        t.setup.boxes,
      ],
    },
    {
      start: 0,
      name: t.ingredients.name,
      where: t.ingredients.where,
      tasks: [t.ingredients.lead, ...ingLines],
    },
  ];

  // Ordonnancement : à chaque tour, le bloc qui peut commencer le plus tôt ; à égalité, la plus longue attente,
  // puis le plat qui a le plus de travail restant. Four, plaques et appareils sont des ressources partagées.
  let time = 5;
  let active = 5;
  const res: Record<string, number[]> = {
    four: new Array(racks).fill(5),
    airfryer: [5],
    feu: new Array(Math.max(1, equipment.burners)).fill(5),
    blender: [5],
    micro: [5],
  };
  const baked: { step: SessionStep; from: number; to: number; end: number }[] = [];
  const where: Record<string, string> = {
    airfryer: t.where.airfryer,
    blender: t.where.blender,
    micro: t.where.micro,
    robot: t.where.robot,
    mixeur: t.where.mixeur,
    plan: t.where.plan,
  };
  const ptr = items.map(() => 0);
  // Ingrédients déjà cités pour chaque plat (pour signaler ceux qui sont déjà prêts).
  const seen = items.map(() => new Set<string>());
  const ingKeys = items.map((it) =>
    Object.keys(it.r.ing).filter((k) => lib.ingredients[k] && !(it.r.jj ?? "").includes(`{${k}}`)),
  );
  const seasonKeys = items.map((it) => Object.keys(it.r.sv?.find((o) => o.l === it.r.svl)?.ing ?? {}));
  const ready = items.map(() => 5);
  while (ptr.some((p, i) => p < items[i]!.blocks.length)) {
    let best: { i: number; b: Block; e: number; g: number; rem: number; pas: number } | null = null;
    items.forEach((it, i) => {
      if (ptr[i]! >= it.blocks.length) return;
      const b = it.blocks[ptr[i]!]!;
      let e = Math.max(time, b.wait === false ? 0 : ready[i]!);
      let g = -1;
      const pool = res[b.mode];
      if (pool) {
        g = pool.indexOf(Math.min(...pool));
        e = Math.max(e, pool[g]!);
      }
      const rem = it.blocks.slice(ptr[i]!).reduce((s, x) => s + x.active + (x.passive || 0), 0);
      const pas = b.passive || 0;
      if (!best || e < best.e || (e === best.e && (pas > best.pas || (pas === best.pas && rem > best.rem)))) {
        best = { i, b, e, g, rem, pas };
      }
    });
    const { i, b, e, g } = best!;
    const it = items[i]!;
    const end = e + b.active + (b.passive || 0);
    time = e + b.active;
    active += b.active;
    ready[i] = Math.max(ready[i]!, end);
    const mode = b.mode;
    if (g >= 0) res[mode]![g] = end;
    const label =
      mode === "four" ? t.where.oven(g + 1) : mode === "feu" ? t.where.burner(g + 1) : where[mode]!;
    const minutes = b.passive || 0;
    const cited = mentionedIngredients(lib, b.a.join(" "), ingKeys[i]!, seasonKeys[i]);
    const ingredients = ingKeys[i]!.filter((k) => cited.has(k)).map((k) => ({
      text: ingredientChip(lib, k, scaledQty(lib, k, it.r.ing[k]!, it.sc)),
      name: lib.ingredients[k]!.l.toLowerCase(),
      again: seen[i]!.has(k),
    }));
    for (const k of cited) seen[i]!.add(k);
    const tasks = b.a.map((x) => fill(lib, scaleText(x, it.sc), it.r.ing, it.sc));
    const step: SessionStep = {
      start: e,
      name: it.r.s,
      where: label,
      tasks,
      action: shortAction(tasks),
      recipe: {
        name: it.r.n,
        part: ptr[i]! + 1,
        parts: it.blocks.length,
        active: b.active,
        passive: minutes,
      },
      ...(ingredients.length ? { ingredients } : {}),
      ...(minutes ? { timer: { label: it.r.s, minutes } } : {}),
    };
    steps.push(step);
    if (mode === "four") baked.push({ step, ...oven[i]![ptr[i]!]!, end });
    ptr[i]!++;
  }
  steps.sort((a, b) => a.start - b.start);
  // Four : préchauffé pour le premier plat, puis réglé quand un plat demande une autre température.
  // shortcut: l'attente n'est pas comptée dans la durée si un autre plat cuit encore, à compter dans l'ordonnancement
  // le jour où les durées annoncées (accueil compris) peuvent changer.
  baked.sort((a, b) => a.step.start - b.step.start);
  let temp = baked[0]?.from ?? 0;
  if (baked[0]) steps[0]!.tasks[0] = t.setup.preheat(temp, racks);
  baked.forEach(({ step, from, to }, k) => {
    if (Math.abs(from - temp) > OVEN_MARGIN) {
      const inside = baked.slice(0, k).findLast((o) => o.end > step.start && Math.abs(o.to - from) > OVEN_MARGIN);
      if (inside) step.tasks.unshift(t.ovenAfter(inside.step.name, from));
      else if (!step.tasks[0]!.startsWith("Préchauffe")) step.tasks.unshift(t.ovenTo(from));
      temp = from;
    }
    if (to !== from) temp = to;
  });
  const endCook = Math.max(time, ...ready);
  steps.push({
    start: endCook,
    name: t.cooling.name,
    where: t.cooling.where,
    tasks: [...t.cooling.tasks],
    timer: { label: t.cooling.name, minutes: 25 },
  });

  // Portionnage par boîte.
  const box: string[] = [];
  const fridge: string[] = [];
  const freezer: string[] = [];
  for (const x of mains) {
    if (!x.P) continue;
    const boxes = x.meals
      .map((m) => t.portioning.box(fmtP(mealPd(week, pm, m.day, m.meal)), mealLabel(week, m)))
      .join(", ");
    box.push(
      t.portioning.main(x.r.s, x.r.box, boxes) + (x.doubled ? t.portioning.doubled(x.meals.length) : ""),
    );
    for (const m of x.meals) {
      const l = `${x.r.s}, ${mealLabel(week, m)}`;
      if (m.day > x.r.fridge) freezer.push(t.storage.thaw(l, dayShort(week, m.day - 1)));
      else fridge.push(l);
    }
  }
  if (so && so.P) {
    const boxes = so.days
      .map((d) => t.portioning.box(fmtP(mealPd(week, pm, d, "dinner")), `${dayShort(week, d)} soir`))
      .join(", ");
    box.push(t.portioning.soup(so.r.s, boxes));
    for (const d of so.days) {
      const l = `${so.r.s}, ${dayShort(week, d)} soir`;
      if (d > so.r.fridge) freezer.push(t.storage.thaw(l, dayShort(week, d - 1)));
      else fridge.push(l);
    }
  }
  box.push(t.portioning.label);
  steps.push({ start: endCook + 25, name: t.portioning.name, where: t.portioning.where, tasks: box });

  // Rangement : frigo, congélateur, réserve, restes du garde-manger.
  const st: string[] = [];
  // Une ligne à cocher par boîte.
  st.push(...fridge.map(t.storage.fridge));
  const dbl = mains.filter((x) => x.doubled && x.meals.length);
  if (dbl.length)
    st.push(
      t.storage.bank(dbl.map((x) => t.storage.bankItem(x.meals.length, x.r.s.toLowerCase())).join(", ")),
    );
  const fromBank = (week.bank ?? []).filter((b) => !isRemoved(week, b.day, b.meal));
  if (fromBank.length) {
    st.push(
      t.storage.fromBank(
        fromBank
          .flatMap((b) => {
            const recipe = bankRecipe(env, b.id);
            return recipe ? [t.storage.fromBankItem(mealLabel(week, b), recipe.s.toLowerCase())] : [];
          })
          .join(", "),
      ),
    );
  }
  st.push(...freezer.map(t.storage.freezer));
  const sim = activeSimples(env, week).filter((s) => s.on);
  if (sim.length)
    st.push(t.storage.simples(sim.map((s) => `${s.r.s.toLowerCase()} ${dayShort(week, s.day)}`).join(", ")));
  const pu = week.pantryDone ? [] : pantryAfterWeek(env, input.pantry, input.totals);
  const keep = pu.filter((c) => c.after > 0);
  const usedUp = pu.filter((c) => !(c.after > 0));
  if (keep.length) {
    st.push(
      t.storage.keep(
        keep
          .map((c) =>
            ["pc", "boite"].includes(lib.ingredients[c.k]!.u)
              ? fmtQ(lib, c.k, c.after)
              : t.storage.keepItem(fmtRaw(lib, c.k, c.after), lib.ingredients[c.k]!.l.toLowerCase()),
          )
          .join(", "),
      ),
    );
  }
  if (usedUp.length)
    st.push(t.storage.used(usedUp.map((c) => lib.ingredients[c.k]!.l.toLowerCase()).join(", ")));
  steps.push({
    start: endCook + 40,
    name: t.storage.name,
    where: t.storage.where,
    tasks: st,
    actions: { bankDoubles: dbl.length > 0 && !week.banked, pantryUpdate: pu.length > 0 },
  });

  return { steps, total: endCook + 50, cook: endCook, active: active + 25 };
}
