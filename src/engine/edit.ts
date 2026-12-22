import type { Main } from "./catalog/schema";
import {
  addsPastaClash,
  bankBoxes,
  capState,
  completeMains,
  type ComposeState,
  monthOf,
  pastaClash,
  pickMains,
  weekRecipeIds,
} from "./compose";
import { allowed, anyRecipe, bankRecipe, effectiveSettings, type Env } from "./env";
import { shuffle } from "./random";
import { eligible, wshuffle } from "./season";
import { assignGroups, gMax, sortMeals } from "./slots";
import type { BankEntry, Guests, Meal, MenuSettings, WeekPlan } from "./types";
import { batchBusy, batchWeekend, isRemoved, WEEKEND_SLOTS } from "./week";

/**
 * Modifications d'une semaine (§8.1, §8.7) : port de swap (Changer), toggleMeal (Retirer / Remettre),
 * moveSlot, slotEntity, setEntitySlot, canGo, suggestWeekend. Chaque fonction renvoie une nouvelle semaine.
 */

const clone = (w: WeekPlan): WeekPlan => structuredClone(w);

export type SwapKind = "main" | "soup" | "simple" | "bank";
export type SwapResult =
  | { ok: true; week: WeekPlan; replaced: string; added: string[] }
  | { ok: false; reason: "no_bank_alternative" | "no_soup" | "no_simple" | "no_main" };

/** Repas de la réserve encore disponibles pour une recette, hors ceux déjà prévus cette semaine. */
export function bankAvailable(env: Env, w: WeekPlan, bank: readonly BankEntry[], id: string): number {
  const used = (w.bank ?? []).filter((s) => s.id === id && !isRemoved(w, s.day, s.meal)).length;
  return (bankBoxes(env, bank).find((e) => e.id === id)?.boxes ?? 0) - used;
}

/** « Changer » : remplace un plat sans créer de nouveau conflit de pâtes, en respectant les réglages. */
export function swap(
  env: Env,
  week: WeekPlan,
  rawSettings: MenuSettings,
  kind: SwapKind,
  idx: number,
  bank: readonly BankEntry[] = [],
): SwapResult {
  const settings = effectiveSettings(env, rawSettings);
  const w = clone(week);
  const month = monthOf(w.start);

  if (kind === "bank") {
    const cur = w.bank[idx]!.id;
    const ids = bankBoxes(env, bank).map((e) => e.id);
    const c = shuffle(
      ids.filter((id) => id !== cur && bankAvailable(env, w, bank, id) > 0),
      env.random,
    )[0];
    if (!c) return { ok: false, reason: "no_bank_alternative" };
    w.bank[idx]!.id = c;
    return { ok: true, week: w, replaced: cur, added: [c] };
  }

  const target = kind === "soup" ? w.soup!.id : kind === "simple" ? w.simples[idx]!.id : w.groups[idx]!.id;
  w.locked = (w.locked ?? []).filter((x) => x !== target);

  if (kind === "soup") {
    const c = alternatives(env, w, rawSettings, "soup", idx)[0];
    if (!c) return { ok: false, reason: "no_soup" };
    const old = w.soup!.id;
    w.soup!.id = c;
    return { ok: true, week: w, replaced: old, added: [c] };
  }

  if (kind === "simple") {
    const c = alternatives(env, w, rawSettings, "simple", idx)[0];
    if (!c) return { ok: false, reason: "no_simple" };
    const old = w.simples[idx]!.id;
    w.simples[idx]!.id = c;
    return { ok: true, week: w, replaced: old, added: [c] };
  }

  const m = mainSwap(env, w, settings, idx, month);
  const { cur, cands, groups, st, byId, complete, clashIds } = m;
  const old = cur[idx]!;

  let ids: string[] | null = null;
  // 1. Remplacer sur place.
  const inPlace = cands.find((r) => m.fitsInPlace(r.id));
  if (inPlace) {
    ids = cur.slice();
    ids[idx] = inPlace.id;
  }
  // 2. Remplacer puis réattribuer les groupes (conservation).
  if (!ids) {
    for (const r of cands) {
      const t = cur.slice();
      t[idx] = r.id;
      if (complete(t)) {
        const a = assignGroups(t.map(byId), groups);
        if (a && !clashIds(a)) {
          ids = a;
          break;
        }
      }
    }
  }
  // 3. Remplacer deux plats à la fois.
  if (!ids) {
    outer: for (let j = 0; j < cur.length; j++) {
      if (j === idx) continue;
      for (const r1 of cands) {
        for (const r2 of cands) {
          if (r1 === r2) continue;
          const t = cur.slice();
          t[idx] = r1.id;
          t[j] = r2.id;
          if (complete(t)) {
            const a = assignGroups(t.map(byId), groups);
            if (a && !clashIds(a)) {
              ids = a;
              break outer;
            }
          }
        }
      }
    }
  }
  // 4. Recomposer tous les plats.
  for (let k = 0; k < 10 && !ids; k++) {
    const a = pickMains(env, st, settings, groups.length, groups, month, [old]);
    if (a && !clashIds(a)) ids = a;
  }
  if (!ids) return { ok: false, reason: "no_main" };
  const added = ids.filter((id) => !cur.includes(id));
  ids.forEach((id, i) => (w.groups[i]!.id = id));
  // Objectifs devenus hors d'atteinte (régime changé, dernier plat de son genre) : la semaine les abandonne.
  w.cm = st.needCm;
  if (w.pastaNeed !== undefined) w.pastaNeed = st.pastaNeed!;
  w.doubles = w.doubles.filter((i) => byId(w.groups[i]!.id).freeze);
  return { ok: true, week: w, replaced: old, added };
}

/** Candidats au remplacement d'un plat de batch, et les contrôles partagés par `swap` et `alternatives`. */
function mainSwap(env: Env, w: WeekPlan, settings: MenuSettings, idx: number, month: number) {
  const groups = w.groups.map((g) => g.meals);
  const cur = w.groups.map((g) => g.id);
  const byId = (id: string) => env.mainById.get(id)!;
  const usable = env.lib.mains.filter((r) => eligible(env, r, month) && allowed(env, r));
  const cands = wshuffle(
    env,
    usable.filter((r) => !cur.includes(r.id)),
  );
  // Sans le plat remplacé : les autres plats de la semaine et tout ce qui peut le remplacer.
  const st: ComposeState = capState(
    [...cur.filter((_, i) => i !== idx).map(byId), ...cands],
    { needCm: w.cm, pastaNeed: w.pastaNeed ?? null },
    settings,
  );
  const okAt = (ids: string[]) =>
    ids.every((id, i) => byId(id).freeze || gMax(groups[i]!) <= byId(id).fridge);
  const clashIds = (ids: string[] | null) =>
    !ids ||
    addsPastaClash(env, w, { ...w, groups: w.groups.map((g, i) => ({ meals: g.meals, id: ids[i]! })) });
  const complete = (ids: string[]) => completeMains(ids.map(byId) as Main[], st, settings);
  const fitsInPlace = (id: string) => {
    const t = cur.slice();
    t[idx] = id;
    return complete(t) && okAt(t) && !clashIds(t);
  };
  return { st, groups, cur, byId, cands, clashIds, complete, fitsInPlace };
}

/**
 * « Autre idée » : remplaçants possibles d'un plat, pour les mêmes repas et sans rien toucher d'autre (réglages,
 * saison, régime, conservation, conflit de pâtes), dans l'ordre du tirage pondéré par les avis du foyer.
 */
export function alternatives(
  env: Env,
  week: WeekPlan,
  rawSettings: MenuSettings,
  kind: Exclude<SwapKind, "bank">,
  idx: number,
): string[] {
  const settings = effectiveSettings(env, rawSettings);
  const w = week;
  const month = monthOf(w.start);
  if (kind === "soup") {
    if (!w.soup) return [];
    return shuffle(
      env.lib.soups.filter(
        (s) =>
          s.id !== w.soup!.id &&
          eligible(env, s, month) &&
          allowed(env, s) &&
          !addsPastaClash(env, w, { ...w, soup: { ...w.soup!, id: s.id } }),
      ),
      env.random,
    ).map((s) => s.id);
  }
  if (kind === "simple") {
    if (!w.simples[idx]) return [];
    const used = w.simples.map((s) => s.id);
    const wasComfort = !!env.simpleById.get(w.simples[idx]!.id)?.comfort;
    return shuffle(
      env.lib.simples.filter(
        (s) =>
          !used.includes(s.id) &&
          eligible(env, s, month) &&
          allowed(env, s) &&
          !!s.comfort === wasComfort &&
          !addsPastaClash(env, w, {
            ...w,
            simples: w.simples.map((x, j) => (j === idx ? { ...x, id: s.id } : x)),
          }),
      ),
      env.random,
    ).map((s) => s.id);
  }
  if (!w.groups[idx]) return [];
  const m = mainSwap(env, w, settings, idx, month);
  return m.cands.filter((r) => m.fitsInPlace(r.id)).map((r) => r.id);
}

export type ReplaceResult =
  | { ok: true; week: WeekPlan; replaced: string; warnings: { pasta: boolean; tooLate: boolean } }
  | { ok: false; reason: "unknown_dish" | "already_planned" | "wrong_kind" };

/**
 * « Mettre au menu » depuis Découvrir : la recette choisie prend la place d'un plat déjà prévu en semaine
 * (plat de batch, soupe ou soir simple), pour les mêmes repas. Choix manuel : un conflit de pâtes ou un
 * dépassement de conservation n'est qu'un avertissement.
 */
export function replaceDish(
  env: Env,
  week: WeekPlan,
  kind: Exclude<SwapKind, "bank">,
  idx: number,
  recipeId: string,
): ReplaceResult {
  const w = clone(week);
  const target = kind === "soup" ? w.soup : kind === "simple" ? w.simples[idx] : w.groups[idx];
  if (!target) return { ok: false, reason: "unknown_dish" };
  const lib = kind === "soup" ? env.soupById : kind === "simple" ? env.simpleById : env.mainById;
  if (!lib.has(recipeId) || !env.allowed.has(recipeId)) return { ok: false, reason: "wrong_kind" };
  const old = target.id;
  if (old === recipeId || [...weekRecipeIds(w), ...Object.values(w.weekend ?? {})].includes(recipeId)) {
    return { ok: false, reason: "already_planned" };
  }
  target.id = recipeId;
  w.locked = (w.locked ?? []).filter((x) => x !== old);
  if (kind === "main") w.doubles = w.doubles.filter((i) => env.mainById.get(w.groups[i]!.id)?.freeze);
  const main = kind === "main" ? env.mainById.get(recipeId) : undefined;
  return {
    ok: true,
    week: w,
    replaced: old,
    warnings: {
      pasta: addsPastaClash(env, week, w),
      tooLate: !!main && !main.freeze && w.groups[idx]!.meals.some((x) => x.day > main.fridge),
    },
  };
}

/** « Retirer » ou « Remettre » un repas : rien n'est cuisiné ni acheté pour ce créneau. */
export function toggleMeal(week: WeekPlan, day: number, meal: Meal): WeekPlan {
  const w = clone(week);
  const k = `${day}-${meal}`;
  w.removed = w.removed.includes(k) ? w.removed.filter((x) => x !== k) : [...w.removed, k];
  return w;
}

/**
 * « Supprimer » un plat de la semaine : ses repas ne sont plus cuisinés ni achetés (plat de batch : repas retirés ;
 * soupe ou soir simple : le plat sort du plan).
 */
export function removeDish(week: WeekPlan, kind: "main" | "soup" | "simple", index: number): WeekPlan | null {
  const w = clone(week);
  const id = kind === "soup" ? w.soup?.id : kind === "simple" ? w.simples[index]?.id : w.groups[index]?.id;
  if (!id) return null;
  const { soup, simples } = w;
  const slots =
    kind === "main"
      ? w.groups[index]!.meals.map((m) => `${m.day}-${m.meal}`)
      : (kind === "soup" ? soup!.days : [simples[index]!.day]).map((d) => `${d}-dinner`);
  const keys = slots.filter((k) => !w.removed.includes(k));
  w.lastRemoved = {
    id,
    keys,
    ...(kind === "soup" && { soup: soup! }),
    ...(kind === "simple" && { simple: { at: index, dish: simples[index]! } }),
    kept: !!w.kept?.includes(id),
    locked: !!w.locked?.includes(id),
  };
  if (kind === "main") w.removed = [...w.removed, ...keys];
  else if (kind === "soup") w.soup = null;
  else w.simples = simples.filter((_, i) => i !== index);
  w.kept = (w.kept ?? []).filter((x) => x !== id);
  w.locked = (w.locked ?? []).filter((x) => x !== id);
  return w;
}

/** « Annuler » après « Supprimer » : le plat revient à sa place, sauf si un autre a pris ses repas entre-temps. */
export function restoreDish(env: Env, week: WeekPlan): WeekPlan | null {
  const { lastRemoved: last, ...w } = clone(week);
  if (!last) return null;
  const { id, keys, soup, simple } = last;
  if (keys.some((k) => w.weekend?.[k])) return null;
  if (soup || simple) {
    if (soup && w.soup) return null;
    if ((soup?.days ?? [simple!.dish.day]).some((d) => slotEntity(env, w, `${d}-dinner`))) return null;
    if (soup) w.soup = soup;
    else w.simples.splice(simple!.at, 0, simple!.dish);
  } else {
    if (!keys.every((k) => w.removed.includes(k))) return null;
    w.removed = w.removed.filter((k) => !keys.includes(k));
  }
  if (last.kept) w.kept = [...(w.kept ?? []), id];
  if (last.locked) w.locked = [...(w.locked ?? []), id];
  return w;
}

/** « Doubler » un plat congelable pour la réserve (ou annuler). */
export function toggleDouble(env: Env, week: WeekPlan, i: number): WeekPlan {
  const w = clone(week);
  if (!env.mainById.get(w.groups[i]!.id)?.freeze) return w;
  w.doubles = w.doubles.includes(i) ? w.doubles.filter((x) => x !== i) : [...w.doubles, i];
  w.banked = false;
  return w;
}

/** « Qui est à table ? » : convives d'un créneau (null pour revenir aux présents par défaut). */
export function setGuests(week: WeekPlan, day: number, meal: Meal, guests: Guests | null): WeekPlan {
  const w = clone(week);
  const k = `${day}-${meal}`;
  const next = { ...(w.guests ?? {}) };
  if (guests) next[k] = guests;
  else delete next[k];
  w.guests = next;
  return w;
}

type Entity =
  | { type: "main"; g: WeekPlan["groups"][number]; i: number; r: { s: string } }
  | { type: "soup"; i: number; r: { s: string } }
  | { type: "simple"; s: WeekPlan["simples"][number]; r: { s: string } }
  | { type: "bank"; b: WeekPlan["bank"][number]; r: { s: string } };

/** Ce qui occupe un créneau de la semaine. */
export function slotEntity(env: Env, w: WeekPlan, k: string): Entity | null {
  const [ds, m] = k.split("-") as [string, Meal];
  const d = Number(ds);
  for (const g of w.groups) {
    const i = g.meals.findIndex((x) => x.day === d && x.meal === m);
    if (i >= 0) return { type: "main", g, i, r: env.mainById.get(g.id)! };
  }
  if (w.soup && m === "dinner") {
    const i = w.soup.days.indexOf(d);
    if (i >= 0) return { type: "soup", i, r: env.soupById.get(w.soup.id)! };
  }
  for (const s of w.simples)
    if (m === "dinner" && s.day === d) return { type: "simple", s, r: env.simpleById.get(s.id)! };
  for (const b of w.bank ?? [])
    if (b.day === d && b.meal === m) return { type: "bank", b, r: bankRecipe(env, b.id)! };
  return null;
}

function setEntitySlot(w: WeekPlan, e: Entity | null, d: number, m: Meal) {
  if (!e) return;
  if (e.type === "main") e.g.meals[e.i] = { day: d, meal: m };
  else if (e.type === "soup") w.soup!.days[e.i] = d;
  else if (e.type === "simple") e.s.day = d;
  else {
    e.b.day = d;
    e.b.meal = m;
  }
}

/** Les soupes et les soirs simples restent le soir. */
export const canGo = (e: Entity | null, m: Meal) =>
  !e || !(e.type === "soup" || e.type === "simple") || m === "dinner";

export type MoveResult =
  | { ok: true; week: WeekPlan; warnings: { pasta: boolean; tooLate: string | null } }
  | { ok: false; reason: "weekend_boundary" | "dinner_only" | "pasta_clash" };

/**
 * « Déplacer » : échange deux créneaux de la même période (semaine ou week-end).
 * Écart assumé avec le prototype, qui avertissait seulement : un déplacement qui CRÉE un jour avec deux
 * repas de pâtes est refusé (§7.6) ; un conflit déjà présent ne bloque rien. Le dépassement de
 * conservation reste un avertissement (§8.7).
 */
export function moveSlot(env: Env, week: WeekPlan, a: string, b: string): MoveResult {
  const w = clone(week);
  const [da, ma] = a.split("-") as [string, Meal];
  const [db, mb] = b.split("-") as [string, Meal];
  const A = Number(da);
  const B = Number(db);
  // Week-end préparé pendant la session : une seule période, du lundi au dimanche.
  const fresh = (d: number) => d > 5 && !batchWeekend(week);
  if (fresh(A) !== fresh(B)) return { ok: false, reason: "weekend_boundary" };
  if (fresh(A)) {
    const wk = { ...(w.weekend ?? {}) };
    const x = wk[a];
    const y = wk[b];
    if (y) wk[a] = y;
    else delete wk[a];
    if (x) wk[b] = x;
    else delete wk[b];
    w.weekend = wk;
    if (addsPastaClash(env, week, w)) return { ok: false, reason: "pasta_clash" };
    return { ok: true, week: w, warnings: { pasta: pastaClash(env, w), tooLate: null } };
  }
  const ea = slotEntity(env, w, a);
  const eb = slotEntity(env, w, b);
  if (!canGo(ea, mb) || !canGo(eb, ma)) return { ok: false, reason: "dinner_only" };
  const ra = isRemoved(w, A, ma);
  const rb = isRemoved(w, B, mb);
  setEntitySlot(w, ea, B, mb);
  setEntitySlot(w, eb, A, ma);
  w.groups.forEach((g) => g.meals.sort(sortMeals));
  if (w.soup) w.soup.days.sort((x, y) => x - y);
  w.removed = w.removed.filter((k) => k !== a && k !== b);
  if (ra && ea) w.removed.push(b);
  if (rb && eb) w.removed.push(a);
  if (addsPastaClash(env, week, w)) return { ok: false, reason: "pasta_clash" };
  const tooLate = w.groups
    .map((g) => env.mainById.get(g.id)!)
    .find((r, i) => !r.freeze && w.groups[i]!.meals.some((x) => x.day > r.fridge));
  return { ok: true, week: w, warnings: { pasta: pastaClash(env, w), tooLate: tooLate?.id ?? null } };
}

/** Créneaux proposés dans la feuille « Déplacer » : même période, et ceux qui ne créent pas de conflit. */
export function moveTargets(env: Env, week: WeekPlan, from: string) {
  const day = Number(from.split("-")[0]);
  const days = batchWeekend(week) ? [1, 2, 3, 4, 5, 6, 7] : day > 5 ? [6, 7] : [1, 2, 3, 4, 5];
  return days.flatMap((d) =>
    (["lunch", "dinner"] as const).flatMap((m) => {
      const k = `${d}-${m}`;
      if (k === from) return [];
      const res = moveSlot(env, week, from, k);
      return [
        { key: k, ok: res.ok, reason: res.ok ? null : res.reason, warnings: res.ok ? res.warnings : null },
      ];
    }),
  );
}

/**
 * Recette cuisinée le jour même, choisie à la main (ou retirée) : un créneau du week-end, ou un créneau de semaine
 * vide ou retiré. `busy` : créneau de semaine encore occupé par le batch (rien ne change).
 */
export function setWeekend(env: Env, week: WeekPlan, k: string, id: string | null) {
  const [ds, m] = k.split("-") as [string, Meal];
  if (id && batchBusy(env, week, Number(ds), m)) return { week, pastaClash: false, busy: true };
  const w = clone(week);
  const wk = { ...(w.weekend ?? {}) };
  if (id) wk[k] = id;
  else delete wk[k];
  w.weekend = wk;
  // Un plat choisi sur un créneau de la session rejoint le batch par défaut ; « le jour même » reste un choix.
  if (id && canBatch(env, w, k, id)) toBatch(env, w, k, id);
  return { week: w, pastaClash: !!id && pastaClash(env, w), busy: false };
}

/**
 * Créneau préparé pendant la session (semaine, ou week-end inclus) et plat qui tient jusque-là (frigo ou
 * congélateur) : la recette peut aller au batch.
 */
export function canBatch(env: Env, w: WeekPlan, k: string, id: string) {
  const r = env.mainById.get(id);
  const d = Number(k.split("-")[0]);
  return !!r && (d <= 5 || batchWeekend(w)) && (r.freeze || d <= r.fridge);
}

/** Passe la recette du jour même d'un créneau dans le batch : le plat d'origine du créneau le lui cède. */
function toBatch(env: Env, w: WeekPlan, k: string, id: string) {
  const [ds, meal] = k.split("-") as [string, Meal];
  const e = slotEntity(env, w, k);
  if (!(e?.type === "main" && e.g.id === id)) {
    if (e?.type === "main") e.g.meals.splice(e.i, 1);
    else if (e?.type === "soup") w.soup!.days.splice(e.i, 1);
    else if (e?.type === "simple") w.simples = w.simples.filter((s) => s !== e.s);
    else if (e?.type === "bank") w.bank = (w.bank ?? []).filter((b) => b !== e.b);
    w.groups.push({ meals: [{ day: Number(ds), meal }], id });
  }
  w.removed = w.removed.filter((x) => x !== k);
  delete w.weekend![k];
}

/**
 * Bascule « le jour même » depuis la liste des plats : `fresh` sort les créneaux du batch (la recette y est
 * cuisinée le jour même), sinon ils y reviennent. Les créneaux qui ne s'y prêtent pas sont ignorés.
 */
export function setFresh(env: Env, week: WeekPlan, keys: string[], fresh: boolean) {
  const w = clone(week);
  w.weekend = { ...(w.weekend ?? {}) };
  for (const k of keys) {
    const [ds, meal] = k.split("-") as [string, Meal];
    if (fresh) {
      const e = slotEntity(env, w, k);
      if (e?.type !== "main" || isRemoved(w, Number(ds), meal)) continue;
      w.removed = [...w.removed, k];
      w.weekend[k] = e.g.id;
    } else {
      const id = w.weekend[k];
      if (id && canBatch(env, w, k, id)) toBatch(env, w, k, id);
    }
  }
  return w;
}

/** « Suggérer des idées » pour les créneaux vides du week-end (cuisinés le jour même). */
export function suggestWeekend(env: Env, week: WeekPlan): { week: WeekPlan; added: number } {
  const w = clone(week);
  w.weekend = w.weekend ?? {};
  const month = monthOf(w.start);
  const ids = [...w.groups.map((g) => g.id), w.soup?.id, ...w.simples.map((s) => s.id)].filter(
    Boolean,
  ) as string[];
  const used = new Set([...ids, ...Object.values(w.weekend)]);
  const pool = <R extends { id: string; ing: Record<string, number>; months?: number[] }>(arr: R[]) =>
    wshuffle(
      env,
      arr.filter((r) => eligible(env, r, month) && allowed(env, r) && !used.has(r.id)),
    );
  let n = 0;
  for (const [d, m] of WEEKEND_SLOTS) {
    const k = `${d}-${m}`;
    if (w.weekend[k] || batchBusy(env, w, d, m)) continue;
    const prefer =
      d === 6 && m === "dinner"
        ? pool(env.lib.simples.filter((r) => r.comfort))
        : m === "dinner"
          ? pool(env.lib.simples)
          : pool([...env.lib.mains, ...env.lib.simples] as (Main | (typeof env.lib.simples)[number])[]);
    const okP = (r: { id: string }) =>
      !anyRecipe(env, r.id)?.pasta || !addsPastaClash(env, w, { ...w, weekend: { ...w.weekend, [k]: r.id } });
    const r =
      prefer.find(okP) ??
      pool([...env.lib.simples, ...env.lib.mains] as (Main | (typeof env.lib.simples)[number])[]).find(okP);
    if (r) {
      w.weekend[k] = r.id;
      used.add(r.id);
      n++;
    }
  }
  return { week: w, added: n };
}
