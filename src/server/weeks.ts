import "server-only";
import { urgencyBonus } from "@/engine/antigaspi";
import { generateWeek, weekRecipeIds } from "@/engine/compose";
import { createEnv, type Env } from "@/engine/env";
import { ensureOccurrenceIds } from "@/engine/occurrences";
import { pantryAfterWeek, totals } from "@/engine/quantities";
import { buildSession } from "@/engine/session";
import type { SessionLevel, WeekPlan } from "@/engine/types";
import { isRemoved } from "@/engine/week";
import { addDays, mondayOf, nextMonday, todayIn } from "@/lib/dates";
import { FEATURES } from "@/lib/features";
import { toDietRules, toEquipment, toMenuSettings } from "@/lib/settings";
import { hasAnyLock, loadLockState } from "./allocations";
import { loadLibrary } from "./catalog";
import { type Db, json } from "./db";
import { trackEvent } from "./events";
import { firstSessionInfo, sessionLevel } from "./getting-started";
import { getUser, withSession } from "./session";
import {
  type HouseholdContext,
  loadHouseholdContext,
  portionModelFor,
  type WeekRow,
} from "./household-context";
import { syncShoppingItems } from "./shopping";

export async function engineEnvFor(
  ctx: HouseholdContext,
  random: () => number = Math.random,
  client?: Db,
): Promise<Env> {
  const { lib, bonus } = await loadLibrary(ctx.id, client);
  return createEnv({
    lib,
    pantry: ctx.pantry,
    urgency: urgencyBonus(ctx.useBy, todayIn(ctx.timezone)),
    ratings: ctx.ratings,
    feedback: ctx.feedback,
    random,
    diet: toDietRules(ctx.settings),
    bonus,
    cakeTypes: ctx.settings.menu.cake.types,
    equipment: toEquipment(ctx.settings),
  });
}

/** Statut d'une semaine selon la date du jour : brouillon avant le lundi, active jusqu'au dimanche, puis terminée. */
export function statusOn(start: string, today: string): WeekRow["status"] {
  if (today < start) return "draft";
  return today <= addDays(start, 6) ? "active" : "done";
}

/** Semaine en cours (celle qui contient aujourd'hui) et prochaine semaine préparée, s'il y en a. */
export function currentAndNext(ctx: HouseholdContext) {
  const today = todayIn(ctx.timezone);
  const monday = mondayOf(today);
  return {
    today,
    current: ctx.weeks.find((w) => w.start_date === monday) ?? null,
    next: ctx.weeks.find((w) => w.start_date > monday) ?? null,
    nextStart: nextMonday(today),
  };
}

export type WeekSummary = { meals: number; sessionMinutes: number; shoppingItems: number };

function sessionMinutes(
  ctx: HouseholdContext,
  plan: WeekPlan,
  env: Env,
  pm: ReturnType<typeof portionModelFor>,
  level?: SessionLevel,
): number {
  return buildSession({
    env,
    week: plan,
    pm,
    pantry: ctx.pantry,
    totals: totals(env, plan, pm, ctx.settings.menu.cake.enabled),
    equipment: toEquipment(ctx.settings),
    level,
  }).total;
}

/** Récapitulatif d'une semaine : repas prévus du lundi au vendredi, durée de session, articles de courses. */
export async function summarize(
  ctx: HouseholdContext,
  plan: WeekPlan,
  env?: Env,
  /** Niveau déjà connu de l'appelant ; sinon celui de l'écran Session (`sessionLevel`), pour afficher la même durée. */
  knownLevel?: SessionLevel,
): Promise<WeekSummary> {
  const e = env ?? (await engineEnvFor(ctx));
  const row = ctx.weeks.find((w) => w.start_date === plan.start);
  const level =
    knownLevel ?? sessionLevel(await firstSessionInfo(ctx.id), row?.id, ctx.settings.session.level);
  const pm = portionModelFor(ctx, plan.start);
  const t = totals(e, plan, pm, ctx.settings.menu.cake.enabled);
  const slots = [
    ...plan.groups.flatMap((g) => g.meals),
    ...(plan.soup?.days ?? []).map((day) => ({ day, meal: "dinner" as const })),
    ...plan.simples.map((s) => ({ day: s.day, meal: "dinner" as const })),
    ...plan.bank,
  ].filter((m) => !isRemoved(plan, m.day, m.meal));
  const base = new Set(Object.keys(t).filter((k) => e.lib.ingredients[k]?.c === "base"));
  const toBuy = Object.keys(t).filter((k) => !base.has(k) && !(k in ctx.pantry));
  return {
    meals: slots.length,
    sessionMinutes:
      row?.frozen?.total ??
      sessionMinutes(ctx, { ...plan, pantryDone: row?.pantry_done }, e, pm, level),
    shoppingItems: toBuy.length,
  };
}

/** Restes de la semaine au garde-manger (« Mettre à jour le garde-manger », §7.4 et §8.4). */
export async function applyLeftovers(ctx: HouseholdContext, env: Env, row: WeekRow) {
  const plan = row.plan;
  const t = totals(env, plan, portionModelFor(ctx, plan.start), ctx.settings.menu.cake.enabled);
  const changes = pantryAfterWeek(env, ctx.pantry, t);
  await withSession(async (db) => {
    for (const c of changes) {
      if (c.after > 0) {
        await db
          .insertInto("pantry")
          .values({ household_id: ctx.id, ingredient_key: c.k, qty: c.after })
          .onConflict((oc) => oc.columns(["household_id", "ingredient_key"]).doUpdateSet({ qty: c.after }))
          .execute();
      } else {
        await db
          .deleteFrom("pantry")
          .where("household_id", "=", ctx.id)
          .where("ingredient_key", "=", c.k)
          .execute();
      }
    }
    await db.updateTable("weeks").set({ pantry_done: true }).where("id", "=", row.id).execute();
  });
  return changes;
}

/** Plats doublés de la semaine ajoutés à la réserve du congélateur (une fois par semaine). */
export async function bankDoubles(ctx: HouseholdContext, row: WeekRow) {
  const plan = row.plan;
  if (plan.banked) return 0;
  return withSession(async (db) => {
    let total = 0;
    for (const i of plan.doubles ?? []) {
      const g = plan.groups[i];
      if (!g) continue;
      const n = g.meals.filter((m) => !isRemoved(plan, m.day, m.meal)).length;
      if (!n) continue;
      total += n;
      await db
        .insertInto("freezer")
        .values({ household_id: ctx.id, recipe_id: g.id, portions: n, frozen_at: plan.start })
        .execute();
    }
    await db
      .updateTable("weeks")
      .set({ plan: json({ ...plan, banked: true }) })
      .where("id", "=", row.id)
      .execute();
    return total;
  });
}

/**
 * Clôture d'une semaine passée (`commitWeek` du prototype) : restes au garde-manger si la mise à jour n'a
 * pas été faite, repas pris dans la réserve décomptés, plats doublés ajoutés au congélateur.
 */
async function commitWeek(ctx: HouseholdContext, env: Env, row: WeekRow) {
  const plan = row.plan;
  if (!row.pantry_done) await applyLeftovers(ctx, env, row);
  if (!plan.bankConsumed) {
    await withSession(async (db) => {
      for (const slot of plan.bank ?? []) {
        if (isRemoved(plan, slot.day, slot.meal)) continue;
        const data = await db
          .selectFrom("freezer")
          .select(["id", "portions"])
          .where("household_id", "=", ctx.id)
          .where("recipe_id", "=", slot.id)
          .where("portions", ">", 0)
          .orderBy("frozen_at")
          .limit(1)
          .executeTakeFirst();
        if (!data) continue;
        if (data.portions <= 1) await db.deleteFrom("freezer").where("id", "=", data.id).execute();
        else
          await db
            .updateTable("freezer")
            .set({ portions: data.portions - 1 })
            .where("id", "=", data.id)
            .execute();
      }
    });
  }
  await bankDoubles(ctx, row);
  await withSession((db) =>
    db
      .updateTable("weeks")
      .set({ pantry_done: true, plan: json({ ...plan, banked: true, bankConsumed: true }) })
      .where("id", "=", row.id)
      .execute(),
  );
}

export type GenerateOutcome =
  | {
      ok: true;
      week: WeekPlan;
      weekId: string;
      summary: WeekSummary;
      dislikesIgnored: boolean;
      /** Le budget de la semaine ne pouvait pas être tenu : la semaine la moins chère trouvée. */
      overBudget: boolean;
    }
  | { ok: false; reason: "impossible" | "forbidden" | "locked" | "frozen" };

/** Semaines valides comparées avant d'en garder une (bench 2026-12-06 : ~2 ms, +60 % d'ingrédients frais partagés). */
const BEST_OF = 12;

/**
 * Génère et enregistre la semaine qui commence `start` (en brouillon), en remplaçant un plan existant
 * pour cette date. Clôture d'abord la semaine précédente si elle ne l'est pas encore.
 */
export async function generateAndStore(
  householdId: string,
  start: string,
  /** Tunnel « nouvelle semaine » : créneaux décochés du tirage, puis ajustements du plan tiré (avant courses). */
  opts: {
    skip?: string[];
    adjust?: (env: Env, plan: WeekPlan) => WeekPlan;
    /** Première session courte : plats de batch seulement, et la session la plus rapide de plusieurs tirages. */
    short?: boolean;
  } = {},
): Promise<GenerateOutcome> {
  let ctx = await loadHouseholdContext(householdId);
  const env = await engineEnvFor(ctx);

  const previousRow = ctx.weeks.find((w) => w.start_date < start) ?? null;
  if (previousRow && !(previousRow.pantry_done && previousRow.plan.banked && previousRow.plan.bankConsumed)) {
    await commitWeek(ctx, env, previousRow);
    ctx = { ...ctx, ...(await reloadStock(householdId)) };
  }

  const existing = ctx.weeks.find((w) => w.start_date === start) ?? null;
  // Session lancée : la semaine est figée, elle n'est jamais régénérée.
  if (existing?.frozen) return { ok: false, reason: "frozen" };
  // Une semaine dont une préparation a commencé n'est jamais régénérée en bloc (courses réelles, §14).
  if (FEATURES.realPurchases && existing && hasAnyLock(await loadLockState(existing.id)))
    return { ok: false, reason: "locked" };
  const history = ctx.weeks.filter((w) => w.start_date < start).map((w) => weekRecipeIds(w.plan));
  const freshEnv = createEnv({
    lib: env.lib,
    pantry: ctx.pantry,
    ratings: ctx.ratings,
    feedback: ctx.feedback,
    random: Math.random,
    diet: toDietRules(ctx.settings),
    bonus: env.bonus,
    cakeTypes: ctx.settings.menu.cake.types,
  });
  // Déjà au congélateur, un velouté se sert même sans mixeur : ces recettes restent lisibles, sans être tirées.
  for (const id of env.missing.keys()) {
    for (const map of ["mainById", "soupById", "simpleById"] as const) {
      const recipe = env[map].get(id);
      if (recipe) (freshEnv[map] as Map<string, typeof recipe>).set(id, recipe);
    }
  }
  const pm = portionModelFor(ctx, start);
  const draw = (best: number) => {
    const res = generateWeek({
      env: freshEnv,
      settings: {
        ...toMenuSettings(ctx.settings),
        ...(opts.skip && { skip: opts.skip }),
        ...(opts.short && { light: 0, comfort: 0, pasta: 0 }),
      },
      start,
      previous: previousRow?.plan ?? null,
      bank: ctx.bank,
      history,
      portions: pm,
      best,
    });
    if (!res.ok) return null;
    // Le week-end déjà choisi pour cette semaine est gardé (comme le prototype).
    const merged: WeekPlan = existing?.plan.weekend
      ? { ...res.week, weekend: existing.plan.weekend }
      : res.week;
    return { ...res, week: opts.adjust ? opts.adjust(freshEnv, merged) : merged };
  };
  let res = draw(opts.short ? 1 : BEST_OF);
  if (!res) return { ok: false, reason: "impossible" };
  if (opts.short) {
    const minutes = (plan: WeekPlan) => sessionMinutes(ctx, plan, freshEnv, pm);
    let shortest = minutes(res.week);
    for (let i = 1; i < BEST_OF; i++) {
      const other = draw(1);
      const time = other ? minutes(other.week) : Infinity;
      if (other && time < shortest) [res, shortest] = [other, time];
    }
  }
  const adjusted = res.week;
  const plan = FEATURES.realPurchases ? ensureOccurrenceIds(adjusted, () => crypto.randomUUID()) : adjusted;
  const today = todayIn(ctx.timezone);
  const payload = {
    household_id: householdId,
    start_date: start,
    status: statusOn(start, today),
    plan: json(plan),
    pasta_need: plan.pastaNeed,
    pantry_done: false,
  };
  let data: { id: string };
  try {
    data = await withSession((db) =>
      existing
        ? db
            .updateTable("weeks")
            .set({
              status: payload.status,
              plan: payload.plan,
              pasta_need: payload.pasta_need,
              pantry_done: false,
            })
            .where("id", "=", existing.id)
            .returning("id")
            .executeTakeFirstOrThrow()
        : db.insertInto("weeks").values(payload).returning("id").executeTakeFirstOrThrow(),
    );
  } catch (e) {
    return { ok: false, reason: (e as { code?: unknown }).code === "42501" ? "forbidden" : "impossible" };
  }
  await syncShoppingItems(ctx, freshEnv, { id: data.id, plan });
  const summary = await summarize(ctx, plan, freshEnv);
  await trackEvent("week_generated", {
    userId: (await getUser())?.id,
    householdId,
    props: { week: start, regenerated: Boolean(existing) },
  });
  return {
    ok: true,
    week: plan,
    weekId: data.id,
    summary,
    dislikesIgnored: res.dislikesIgnored,
    overBudget: res.overBudget,
  };
}

/** Relit le garde-manger et le congélateur après une clôture de semaine. */
async function reloadStock(householdId: string) {
  const { pantry, freezer } = await withSession(async (db) => ({
    pantry: await db
      .selectFrom("pantry")
      .select(["ingredient_key", "qty"])
      .where("household_id", "=", householdId)
      .execute(),
    freezer: await db
      .selectFrom("freezer")
      .select(["recipe_id", "portions", "frozen_at"])
      .where("household_id", "=", householdId)
      .orderBy("frozen_at")
      .execute(),
  }));
  return {
    pantry: Object.fromEntries(pantry.map((p) => [p.ingredient_key, p.qty === null ? null : Number(p.qty)])),
    bank: freezer.map((f) => ({
      recipeId: f.recipe_id,
      portions: f.portions,
      frozenAt: f.frozen_at,
    })),
  };
}
