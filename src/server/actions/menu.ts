"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { monthOf, weekRecipeIds } from "@/engine/compose";
import { eligible } from "@/engine/season";
import { recipeGroups } from "@/engine/canteen";
import {
  alternatives,
  moveSlot,
  moveTargets,
  removeDish,
  restoreDish,
  replaceDish,
  setFresh,
  setGuests,
  setWeekend,
  suggestWeekend,
  swap,
  toggleDouble,
  toggleMeal,
} from "@/engine/edit";
import type { Env } from "@/engine/env";
import { type FeedbackAction, isEmptyFeedback, type RecipeFeedback, toggleFeedback } from "@/engine/feedback";
import { changedOccurrences, ensureOccurrenceIds, listOccurrences } from "@/engine/occurrences";
import type { WeekPlan } from "@/engine/types";
import { slotMap } from "@/engine/week";
import { fr } from "@/i18n/fr";
import { todayIn } from "@/lib/dates";
import { FEATURES } from "@/lib/features";
import { toMenuSettings } from "@/lib/settings";
import { sql } from "kysely";
import { json, withAdmin } from "@/server/db";
import type { Feature } from "@/server/entitlements";
import { countSwaps, householdCan, lastSwap, type LastSwap, loadOffer, swapsUsed } from "@/server/entitlements-load";
import { can, FREE_SWAPS_PER_WEEK } from "@/server/entitlements";
import { type ActionResult, toUserMessage } from "@/server/errors";
import { trackEvent } from "@/server/events";
import { lockedFor, loadLockState } from "@/server/allocations";
import { type HouseholdContext, loadHouseholdContext, portionModelFor } from "@/server/household-context";
import { requireHousehold, withSession } from "@/server/session";
import { syncShoppingItems } from "@/server/shopping";
import { engineEnvFor, generateAndStore } from "@/server/weeks";
import { applyWizard, skippedSlots } from "@/engine/wizard";
import { flagOf } from "@/server/menu-view";
import { recipePhoto, type RecipePhoto } from "@/seo/images";

/**
 * Actions de l'écran Menu (§8.1, §8.7). Chacune relit la semaine, applique le moteur et enregistre le plan.
 * Le message renvoyé s'affiche dans un toast.
 */

const t = fr.menuActions;
const uuid = z.uuid();
const slotKey = z.string().regex(/^[1-7]-(lunch|dinner)$/);
const meal = z.enum(["lunch", "dinner"]);
const day = z.number().int().min(1).max(7);

/** `swap` : changement journalisé, pour pouvoir l'annuler ; `undoes` : changement rendu au quota par cette écriture. */
type Edited = { plan: WeekPlan; message: string; swap?: Omit<LastSwap, "id">; undoes?: string };

type Edit = (input: {
  env: Env;
  plan: WeekPlan;
  ctx: HouseholdContext;
}) => Edited | { error: string } | Promise<Edited | { error: string }>;

async function editWeek(
  weekId: string,
  edit: Edit,
  feature?: Feature,
): Promise<ActionResult<{ message: string }>> {
  const { user, household } = await requireHousehold("/semaine");
  if (household.role === "viewer") return { ok: false, error: fr.errors.forbidden };
  if (!uuid.safeParse(weekId).success) return { ok: false, error: fr.errors.generic };
  // Offre gratuite ou payante (SPEC_JANVIER §4) : décidée côté serveur.
  // Quota gratuit de changements : revérifié au moment d'écrire (`quota`), sinon deux « Changer » simultanés le dépassent.
  let quota = false;
  if (feature) {
    const offer = await loadOffer(household.id);
    const used = feature === "menu.swap" ? await swapsUsed(household.id, weekId) : 0;
    if (!can(offer, feature, { used })) return { ok: false, error: fr.errors.upgrade };
    quota = feature === "menu.swap" && !can(offer, feature, { used: FREE_SWAPS_PER_WEEK });
  }
  const ctx = await loadHouseholdContext(household.id);
  const row = ctx.weeks.find((w) => w.id === weekId);
  if (!row) return { ok: false, error: t.weekGone };
  // Session lancée : le menu de la semaine est figé.
  if (row.frozen) return { ok: false, error: t.frozen };
  const env = await engineEnvFor(ctx);
  // Préparations à identité stable : posées avant toute modification (courses réelles, lot L2).
  const basePlan = FEATURES.realPurchases
    ? ensureOccurrenceIds(row.plan, () => crypto.randomUUID())
    : row.plan;
  const res = await edit({ env, plan: basePlan, ctx });
  if ("error" in res) return { ok: false, error: res.error };
  if (FEATURES.realPurchases) {
    // Une préparation commencée ou préparée ne change pas, quel que soit l'écran d'où vient la modification (AC-10).
    const pm = portionModelFor(ctx, basePlan.start);
    const cakeOn = ctx.settings.menu.cake.enabled;
    const before = listOccurrences(env, basePlan, pm, cakeOn);
    const touched = changedOccurrences(before, listOccurrences(env, res.plan, pm, cakeOn));
    const locked = lockedFor(before, await loadLockState(weekId));
    if (touched.some((uid) => locked.has(uid))) return { ok: false, error: t.locked };
  }
  const swapProps = { week: weekId, ...res.swap };
  let written: { id: string }[] | "quota";
  try {
    // Avec quota ou annulation : clé de service (`events`), d'où le filtre explicite sur le foyer.
    written = await (quota || res.undoes ? withAdmin : withSession)(async (db) => {
      if (quota) {
        await sql`select pg_advisory_xact_lock(hashtext(${`swaps:${weekId}`}))`.execute(db);
        if ((await countSwaps(db, household.id, weekId)) >= FREE_SWAPS_PER_WEEK) return "quota";
      }
      // Écriture conditionnée à la version lue : un autre appareil qui a modifié le plan entre-temps n'est pas écrasé.
      const rows = await db
        .updateTable("weeks")
        .set({ plan: json(res.plan), pasta_need: res.plan.pastaNeed })
        .where("id", "=", weekId)
        .where("household_id", "=", household.id)
        .where("updated_at", "=", row.updated_at)
        .returning("id")
        .execute();
      if (quota && rows.length) {
        await db
          .insertInto("events")
          .values({
            name: "menu_swap",
            user_id: user.id,
            household_id: household.id,
            props: json(swapProps),
          })
          .execute();
      }
      if (res.undoes && rows.length) {
        await db
          .updateTable("events")
          .set({ props: sql`props || '{"undone": true}'::jsonb` })
          .where("id", "=", Number(res.undoes))
          .execute();
      }
      return rows;
    });
  } catch (e) {
    return { ok: false, error: toUserMessage(e) };
  }
  if (written === "quota") return { ok: false, error: fr.errors.upgrade };
  if (!written.length) return { ok: false, error: t.conflict };
  await syncShoppingItems(ctx, env, { id: weekId, plan: res.plan });
  if (feature === "menu.swap" && !quota) {
    await trackEvent("menu_swap", { userId: user.id, householdId: household.id, props: swapProps });
  }
  // Prise en main (SPEC_PRISE_EN_MAIN §4.1) : « Déplacer » coche l'étape « Ajuster un repas ».
  if (feature === "menu.move") {
    await trackEvent("menu_move", { userId: user.id, householdId: household.id, props: { week: weekId } });
  }
  revalidatePath("/semaine", "layout");
  return { ok: true, data: { message: res.message } };
}

const nameOf = (env: Env, id: string) =>
  (env.mainById.get(id) ?? env.soupById.get(id) ?? env.simpleById.get(id) ?? env.cakeById.get(id))?.n ?? id;
const shortOf = (env: Env, id: string) =>
  (env.mainById.get(id) ?? env.soupById.get(id) ?? env.simpleById.get(id))?.s ?? nameOf(env, id);
const slotLabel = (k: string) => {
  const [d, m] = k.split("-") as [string, "lunch" | "dinner"];
  return `${fr.days[Number(d) - 1]} ${fr.meals[m].toLowerCase()}`;
};

/** Événement `menu_removed` : un repas retiré de la semaine (étape « Ajuster un repas » de la prise en main). */
async function trackRemoved(weekId: string) {
  const { user, household } = await requireHousehold("/semaine");
  await trackEvent("menu_removed", { userId: user.id, householdId: household.id, props: { week: weekId } });
}

type SwapKind = "main" | "soup" | "simple" | "bank";

async function swapWith(weekId: string, kind: SwapKind, index: number, feature?: Feature) {
  if (!["main", "soup", "simple", "bank"].includes(kind) || !Number.isInteger(index)) {
    return { ok: false as const, error: fr.errors.generic };
  }
  return editWeek(
    weekId,
    ({ env, plan, ctx }) => {
      const res = swap(env, plan, toMenuSettings(ctx.settings), kind, index, ctx.bank);
      if (!res.ok) return { error: t.swapFailed[res.reason] };
      return {
        plan: res.week,
        message: t.replaced(
          shortOf(env, res.replaced),
          res.added.map((id) => shortOf(env, id).toLowerCase()),
        ),
      };
    },
    feature,
  );
}

/** « Changer » un plat, la soupe, un soir simple ou un repas de la réserve. */
export async function swapDish(weekId: string, kind: SwapKind, index: number) {
  return swapWith(weekId, kind, index, "menu.swap");
}

/** « Retirer » ou « Remettre » un repas. */
export async function toggleMealAction(weekId: string, d: number, m: "lunch" | "dinner") {
  if (!day.safeParse(d).success || !meal.safeParse(m).success)
    return { ok: false as const, error: fr.errors.generic };
  let removedNow = false;
  const res = await editWeek(weekId, ({ plan }) => {
    const next = toggleMeal(plan, d, m);
    const removed = next.removed.includes(`${d}-${m}`);
    removedNow = removed;
    return { plan: next, message: removed ? t.removed : t.restored };
  });
  if (res.ok && removedNow) await trackRemoved(weekId);
  return res;
}

/** « Déplacer » : échange deux créneaux. */
export async function moveAction(weekId: string, from: string, to: string) {
  if (!slotKey.safeParse(from).success || !slotKey.safeParse(to).success) {
    return { ok: false as const, error: fr.errors.generic };
  }
  return editWeek(
    weekId,
    ({ env, plan }) => {
      const res = moveSlot(env, plan, from, to);
      if (!res.ok) return { error: t.moveFailed[res.reason] };
      const warn = res.warnings.tooLate ? ` ${t.tooLate(shortOf(env, res.warnings.tooLate))}` : "";
      return { plan: res.week, message: t.moved(slotLabel(from), slotLabel(to)) + warn };
    },
    "menu.move",
  );
}

/** Créneaux proposés dans la feuille « Déplacer » (même période ; ceux qui créent un conflit de pâtes sont refusés). */
export async function moveTargetsAction(weekId: string, from: string) {
  const { household } = await requireHousehold("/semaine");
  if (!slotKey.safeParse(from).success) return { ok: false as const, error: fr.errors.generic };
  const ctx = await loadHouseholdContext(household.id);
  const row = ctx.weeks.find((w) => w.id === weekId);
  if (!row) return { ok: false as const, error: t.weekGone };
  const env = await engineEnvFor(ctx);
  const targets = moveTargets(env, row.plan, from).map((x) => ({
    key: x.key,
    ok: x.ok,
    reason: x.reason ? t.moveFailed[x.reason] : null,
    warning: x.warnings?.tooLate ? t.tooLate(shortOf(env, x.warnings.tooLate)) : null,
  }));
  return { ok: true as const, data: { targets } };
}

const guestsSchema = z
  .object({ a: z.number().int().min(0).max(20), c: z.number().int().min(0).max(20) })
  .nullable();

/** « Qui est à table ? » */
export async function setGuestsAction(weekId: string, d: number, m: "lunch" | "dinner", guests: unknown) {
  const parsed = guestsSchema.safeParse(guests);
  if (!day.safeParse(d).success || !meal.safeParse(m).success || !parsed.success) {
    return { ok: false as const, error: fr.errors.generic };
  }
  return editWeek(
    weekId,
    ({ plan }) => ({
      plan: setGuests(plan, d, m, parsed.data),
      message: t.guestsSaved,
    }),
    "menu.guests",
  );
}

/** « Doubler » un plat pour la réserve du congélateur. */
export async function toggleDoubleAction(weekId: string, index: number) {
  if (!Number.isInteger(index)) return { ok: false as const, error: fr.errors.generic };
  return editWeek(weekId, ({ env, plan }) => {
    const next = toggleDouble(env, plan, index);
    const id = plan.groups[index]?.id ?? "";
    return { plan: next, message: next.doubles.includes(index) ? t.doubled(shortOf(env, id)) : t.undoubled };
  });
}

/** Suggérer des idées pour les créneaux vides du week-end. */
export async function suggestWeekendAction(weekId: string) {
  return editWeek(weekId, ({ env, plan }) => {
    const res = suggestWeekend(env, plan);
    return { plan: res.week, message: res.added ? t.weekendSuggested(res.added) : t.weekendFull };
  });
}

/** Choisir (ou retirer) la recette d'un créneau : week-end, ou créneau de semaine vide ou retiré. */
export async function setWeekendAction(weekId: string, key: string, recipeId: string | null) {
  if (!/^[1-7]-(lunch|dinner)$/.test(key)) return { ok: false as const, error: fr.errors.generic };
  return editWeek(weekId, ({ env, plan }) => {
    if (
      recipeId &&
      (!env.allowed.has(recipeId) ||
        !(env.mainById.has(recipeId) || env.soupById.has(recipeId) || env.simpleById.has(recipeId)))
    ) {
      return { error: t.unknownRecipe };
    }
    const res = setWeekend(env, plan, key, recipeId);
    if (res.busy) return { error: t.slotBusy };
    const message = recipeId
      ? t.weekendSet(shortOf(env, recipeId), slotLabel(key)) + (res.pastaClash ? ` ${t.pastaWarning}` : "")
      : t.weekendCleared(slotLabel(key));
    return { plan: res.week, message };
  });
}

/** Bascule d'un plat entre la session de batch et « le jour même » (créneaux `1-lunch`…). */
export async function setFreshAction(weekId: string, keys: string[], fresh: boolean) {
  const parsed = z
    .array(z.string().regex(/^[1-7]-(lunch|dinner)$/))
    .min(1)
    .max(14)
    .safeParse(keys);
  if (!parsed.success || typeof fresh !== "boolean") return { ok: false as const, error: fr.errors.generic };
  return editWeek(weekId, ({ env, plan }) => {
    const next = setFresh(env, plan, parsed.data, fresh);
    const k = parsed.data[0]!;
    const id = (fresh ? slotMap(env, plan)[k]?.r.id : plan.weekend?.[k]) ?? "";
    return { plan: next, message: (fresh ? t.toFresh : t.toBatch)(shortOf(env, id)) };
  });
}

/** « Mettre au menu » depuis Découvrir : la recette remplace un plat déjà prévu en semaine. */
export async function replaceDishAction(
  weekId: string,
  kind: "main" | "soup" | "simple",
  index: number,
  recipeId: string,
) {
  if (
    !["main", "soup", "simple"].includes(kind) ||
    !Number.isInteger(index) ||
    !z.string().min(1).safeParse(recipeId).success
  ) {
    return { ok: false as const, error: fr.errors.generic };
  }
  return editWeek(weekId, ({ env, plan }) => {
    const res = replaceDish(env, plan, kind, index, recipeId);
    if (!res.ok) return { error: t.replaceFailed[res.reason] };
    const warn = [
      res.warnings.pasta && t.pastaWarning,
      res.warnings.tooLate && t.tooLate(shortOf(env, recipeId)),
    ]
      .filter(Boolean)
      .join(" ");
    return {
      plan: res.week,
      message: `${t.replaced(shortOf(env, res.replaced), [shortOf(env, recipeId).toLowerCase()])}${warn ? ` ${warn}` : ""}`,
    };
  });
}

/** « Supprimer » un plat du menu proposé : courses et session suivent. */
export async function removeDishAction(weekId: string, kind: "main" | "soup" | "simple", index: number) {
  if (!["main", "soup", "simple"].includes(kind) || !Number.isInteger(index)) {
    return { ok: false as const, error: fr.errors.generic };
  }
  return editWeek(weekId, ({ env, plan }) => {
    const id =
      kind === "soup" ? plan.soup?.id : kind === "simple" ? plan.simples[index]?.id : plan.groups[index]?.id;
    const next = removeDish(plan, kind, index);
    return next ? { plan: next, message: t.dishRemoved(id ? shortOf(env, id) : "") } : { error: t.weekGone };
  });
}

/** « Annuler » du toast de suppression : le plat remis est celui noté dans le plan, pas un choix du navigateur. */
export async function restoreDishAction(weekId: string) {
  return editWeek(weekId, ({ env, plan }) => {
    const next = restoreDish(env, plan);
    return next ? { plan: next, message: t.restored } : { error: t.dishNotRestored };
  });
}

const dishKind = z.enum(["main", "soup", "simple"]);
const recipeIdSchema = z.string().min(1).max(80);

export type PickerOption = {
  id: string;
  name: string;
  short: string;
  flag: ReturnType<typeof flagOf>;
  seasonal: boolean;
  quick: boolean;
  favorite: boolean;
  comfort?: boolean;
  pasta?: boolean;
  type: string;
};

/** Recettes des fenêtres de choix (plats, soupes et soirs simples, ou goûters), chargées à leur ouverture. */
export async function pickerOptionsAction(
  weekId: string,
  list: "dishes" | "cakes",
): Promise<ActionResult<PickerOption[]>> {
  const { household } = await requireHousehold("/semaine");
  const ctx = await loadHouseholdContext(household.id);
  const row = ctx.weeks.find((w) => w.id === weekId);
  if (!row) return { ok: false, error: t.weekGone };
  const env = await engineEnvFor(ctx);
  const month = monthOf(row.start_date);
  if (list === "cakes") {
    const cakes = env.lib.cakes.map((c) => ({
      id: c.id,
      name: c.n,
      short: c.n,
      flag: null,
      seasonal: !c.months || c.months.includes(month),
      quick: false,
      favorite: false,
      type: c.t,
    }));
    return { ok: true, data: cakes };
  }
  const quick = (r: { steps?: string[]; prepMin?: number; blocks?: { active: number; passive: number }[] }) =>
    !!r.steps || (r.prepMin ?? 0) + (r.blocks ?? []).reduce((s, b) => s + b.active + b.passive, 0) <= 30;
  const dishes = [...env.lib.simples, ...env.lib.mains, ...env.lib.soups].map((r) => ({
    id: r.id,
    name: r.n,
    short: r.s,
    flag: flagOf(r.o),
    seasonal: eligible(env, r, month),
    quick: quick(r),
    favorite: env.ratings[r.id] === 1,
    comfort: "comfort" in r && !!r.comfort,
    pasta: "pasta" in r && !!r.pasta,
    type: "steps" in r ? "simple" : env.soupById.has(r.id) ? "soup" : "main",
  }));
  return { ok: true, data: dishes };
}

export type AlternativeOption = {
  id: string;
  name: string;
  flag: ReturnType<typeof flagOf>;
  photo: RecipePhoto | null;
  kcal: number;
  tags: string[];
};

/**
 * « Autre idée » : 3 remplaçants possibles d'un plat (mêmes repas, réglages respectés), hors ceux déjà montrés.
 * Lecture seule : regarder les idées ne consomme pas de changement. `avoid` : bases du repas de la cantine (alerte
 * doublon), écartées des idées.
 */
export async function dishAlternativesAction(
  weekId: string,
  kind: "main" | "soup" | "simple",
  index: number,
  seen: string[],
  avoid: string[] = [],
) {
  const { household } = await requireHousehold("/semaine");
  const parsedSeen = z.array(recipeIdSchema).max(200).safeParse(seen);
  const parsedAvoid = z.array(z.string().max(40)).max(20).safeParse(avoid);
  if (
    !uuid.safeParse(weekId).success ||
    !dishKind.safeParse(kind).success ||
    !Number.isInteger(index) ||
    !parsedSeen.success ||
    !parsedAvoid.success
  )
    return { ok: false as const, error: fr.errors.generic };
  const ctx = await loadHouseholdContext(household.id);
  const row = ctx.weeks.find((w) => w.id === weekId);
  if (!row) return { ok: false as const, error: t.weekGone };
  const env = await engineEnvFor(ctx);
  const ta = fr.sheets.alternatives.tags;
  const ids = alternatives(env, row.plan, toMenuSettings(ctx.settings), kind, index).filter((id) => {
    if (parsedSeen.data.includes(id)) return false;
    if (!parsedAvoid.data.length) return true;
    const r = env.mainById.get(id) ?? env.soupById.get(id) ?? env.simpleById.get(id);
    return !recipeGroups(env.lib, r).some((g) => parsedAvoid.data.includes(g));
  });
  const options: AlternativeOption[] = ids.slice(0, 3).map((id) => {
    const r = (env.mainById.get(id) ?? env.soupById.get(id) ?? env.simpleById.get(id))!;
    const flags: [boolean, string][] = [
      [env.ratings[id] === 1, ta.favorite],
      [!!env.feedback[id]?.kids, ta.kids],
      ["comfort" in r && !!r.comfort, ta.comfort],
      ["p" in r && r.p === "veg", ta.veg],
      ["freeze" in r && !!r.freeze, ta.freeze],
    ];
    const tags = flags.filter(([on]) => on).map(([, label]) => label);
    return {
      id,
      name: r.s,
      flag: flagOf(r.o),
      photo: recipePhoto(id, r.s),
      kcal: r.m[0],
      tags: tags.slice(0, 2),
    };
  });
  return { ok: true as const, data: { options, more: ids.length > 3 } };
}

/** Choix d'une « Autre idée » : compte comme un changement (quota gratuit), et le plat choisi est gardé. */
export async function pickAlternativeAction(
  weekId: string,
  kind: "main" | "soup" | "simple",
  index: number,
  recipeId: string,
) {
  if (
    !dishKind.safeParse(kind).success ||
    !Number.isInteger(index) ||
    !recipeIdSchema.safeParse(recipeId).success
  )
    return { ok: false as const, error: fr.errors.generic };
  return editWeek(
    weekId,
    ({ env, plan, ctx }) => {
      // Le plan a pu changer depuis l'ouverture de la feuille : le plat doit toujours tenir sur place.
      if (!alternatives(env, plan, toMenuSettings(ctx.settings), kind, index).includes(recipeId))
        return { error: t.notAnAlternative };
      const res = replaceDish(env, plan, kind, index, recipeId);
      if (!res.ok) return { error: t.replaceFailed[res.reason] };
      const kept = [...new Set([...(res.week.kept ?? []).filter((x) => x !== res.replaced), recipeId])];
      return {
        plan: { ...res.week, kept },
        message: t.replaced(shortOf(env, res.replaced), [shortOf(env, recipeId).toLowerCase()]),
        swap: { kind, index, from: res.replaced, to: recipeId },
      };
    },
    "menu.swap",
  );
}

/**
 * Annule la dernière « Autre idée » : le plat d'avant revient à sa place et le changement est rendu au quota. Le plat
 * remis est celui du journal, pas un choix du navigateur : annuler ne permet donc pas de changer gratuitement.
 */
export async function undoAlternativeAction(weekId: string) {
  return editWeek(weekId, async ({ env, plan, ctx }) => {
    const last = await withAdmin((db) => lastSwap(db, ctx.id, weekId));
    if (!last) return { error: t.nothingToUndo };
    const { kind, index, from, to } = last;
    const now = kind === "soup" ? plan.soup : kind === "simple" ? plan.simples[index] : plan.groups[index];
    if (now?.id !== to) return { error: t.nothingToUndo };
    const res = replaceDish(env, plan, kind, index, from);
    if (!res.ok) return { error: t.replaceFailed[res.reason] };
    return {
      plan: { ...res.week, kept: (res.week.kept ?? []).filter((x) => x !== to) },
      message: t.replaced(shortOf(env, to), [shortOf(env, from).toLowerCase()]),
      undoes: last.id,
    };
  });
}

/** « Je garde » (ou l'annuler) pendant la revue du menu proposé. */
export async function keepDishAction(weekId: string, recipeId: string, keep: boolean) {
  if (!recipeIdSchema.safeParse(recipeId).success || typeof keep !== "boolean")
    return { ok: false as const, error: fr.errors.generic };
  return editWeek(weekId, ({ env, plan }) => {
    if (!weekRecipeIds(plan).includes(recipeId)) return { error: t.unknownRecipe };
    const rest = (plan.kept ?? []).filter((x) => x !== recipeId);
    return {
      plan: { ...plan, kept: keep ? [...rest, recipeId] : rest },
      message: (keep ? t.kept : t.unkept)(shortOf(env, recipeId)),
    };
  });
}

/** « Valider mon menu » : fin de la revue ; les plats non touchés restent au menu. */
export async function validateMenuAction(weekId: string) {
  const res = await editWeek(weekId, ({ plan }) => ({
    plan: { ...plan, validated: true },
    message: t.validated,
  }));
  // Prise en main (SPEC_PRISE_EN_MAIN §4.1) : garder le menu proposé coche aussi « Ajuster un repas ».
  if (res.ok) {
    const { user, household } = await requireHousehold("/semaine");
    await trackEvent("menu_validated", { userId: user.id, householdId: household.id, dedupeKey: weekId });
  }
  return res;
}

/** Changer le goûter de la semaine. */
export async function setCakeAction(weekId: string, cakeId: string) {
  return editWeek(weekId, ({ env, plan }) => {
    if (!env.cakeById.has(cakeId) || !env.allowed.has(cakeId)) return { error: t.unknownRecipe };
    return { plan: { ...plan, cake: cakeId }, message: t.cakeSet(nameOf(env, cakeId)) };
  });
}

/**
 * Case de la grille « Repas à prévoir » en semaine (`toggleSlot` du prototype) : le choix est gardé pour les
 * semaines suivantes ; un créneau absent du plan recompose la semaine si elle n'a pas commencé.
 */
export async function toggleGridSlot(weekId: string, d: number, m: "lunch" | "dinner") {
  if (!day.safeParse(d).success || !meal.safeParse(m).success) {
    return { ok: false as const, error: fr.errors.generic };
  }
  const { household } = await requireHousehold("/semaine");
  if (household.role === "viewer") return { ok: false as const, error: fr.errors.forbidden };
  const ctx = await loadHouseholdContext(household.id);
  const row = ctx.weeks.find((w) => w.id === weekId);
  if (!row) return { ok: false as const, error: t.weekGone };
  if (row.frozen) return { ok: false as const, error: t.frozen };
  const env = await engineEnvFor(ctx);
  const k = `${d}-${m}`;
  const inWeek = !!slotMap(env, row.plan)[k];
  // Le week-end ne se retire ou ne se remet que lorsqu'il est préparé pendant la session (réglage du foyer).
  if (d > 5 && !inWeek && !ctx.settings.menu.weekendBatch)
    return { ok: false as const, error: fr.errors.generic };
  const on = inWeek && !row.plan.removed.includes(k);
  let conflict = false;
  try {
    await withSession(async (db) => {
      // Structure mémorisée pour les semaines suivantes (réglage du foyer, modifiable par l'administrateur).
      if (household.role === "admin") {
        const skip = on
          ? [...new Set([...ctx.settings.menu.skip, k])]
          : ctx.settings.menu.skip.filter((x) => x !== k);
        await db
          .updateTable("household_settings")
          .set({ menu: json({ ...ctx.settings.menu, skip }) })
          .where("household_id", "=", household.id)
          .execute();
      }
      if (on || inWeek) {
        const plan = on
          ? { ...row.plan, removed: [...new Set([...row.plan.removed, k])] }
          : { ...row.plan, removed: row.plan.removed.filter((x) => x !== k) };
        // Écriture conditionnée à la version lue, comme editWeek : un autre appareil n'est pas écrasé.
        const written = await db
          .updateTable("weeks")
          .set({ plan: json(plan) })
          .where("id", "=", weekId)
          .where("updated_at", "=", row.updated_at)
          .returning("id")
          .execute();
        // Version dépassée : on annule aussi le réglage écrit plus haut dans la même transaction.
        if (!written.length) {
          conflict = true;
          throw new Error("conflict");
        }
      }
    });
  } catch (e) {
    if (conflict) return { ok: false as const, error: t.conflict };
    return { ok: false as const, error: toUserMessage(e) };
  }
  if (on || inWeek) {
    if (on) await trackRemoved(weekId);
    revalidatePath("/semaine", "layout");
    return { ok: true as const, data: { message: on ? t.slotOff(slotLabel(k)) : t.slotOn(slotLabel(k)) } };
  }
  if (row.start_date <= todayIn(ctx.timezone)) return { ok: false as const, error: t.weekStarted };
  const res = await generateAndStore(household.id, row.start_date);
  if (!res.ok && res.reason === "locked") return { ok: false as const, error: t.locked };
  if (!res.ok) return { ok: false as const, error: fr.menu.impossible };
  revalidatePath("/semaine", "layout");
  return { ok: true as const, data: { message: t.regenerated(slotLabel(k)) } };
}

const feedbackActionSchema = z.enum(["redo", "refuse", "kids", "long"]);

/**
 * Retour rapide sur un plat, facultatif et en un tap : « à refaire » (👍), « aimé des enfants », « trop long »
 * (temps, sans lien avec le goût) ou refus (👎, qui remplace le plat s'il est dans la semaine).
 * Retoucher un signal actif le retire : c'est aussi le geste pour corriger un avis.
 */
export async function feedbackAction(weekId: string | null, recipeId: string, action: FeedbackAction) {
  const { household } = await requireHousehold("/semaine");
  if (household.role === "viewer") return { ok: false as const, error: fr.errors.forbidden };
  if (!feedbackActionSchema.safeParse(action).success || !recipeId)
    return { ok: false as const, error: fr.errors.generic };
  const ctx = await loadHouseholdContext(household.id);
  const prev: RecipeFeedback = {
    taste: ctx.ratings[recipeId] ?? null,
    kids: !!ctx.feedback[recipeId]?.kids,
    long: !!ctx.feedback[recipeId]?.long,
  };
  const next = toggleFeedback(prev, action);
  try {
    await withSession(async (db) => {
      if (isEmptyFeedback(next))
        await db
          .deleteFrom("ratings")
          .where("household_id", "=", household.id)
          .where("recipe_id", "=", recipeId)
          .execute();
      else {
        const row = { value: next.taste, kids_liked: next.kids, too_long: next.long };
        await db
          .insertInto("ratings")
          .values({ household_id: household.id, recipe_id: recipeId, ...row })
          .onConflict((oc) => oc.columns(["household_id", "recipe_id"]).doUpdateSet(row))
          .execute();
      }
    });
  } catch (e) {
    return { ok: false as const, error: toUserMessage(e) };
  }
  revalidatePath("/semaine", "layout");
  const on = {
    redo: next.taste === 1,
    refuse: next.taste === -1,
    kids: next.kids,
    long: next.long,
  }[action];
  if (!on) return { ok: true as const, data: { message: t.ratingCleared } };
  if (action === "redo") return { ok: true as const, data: { message: t.liked } };
  if (action === "kids") return { ok: true as const, data: { message: t.kidsLiked } };
  if (action === "long") return { ok: true as const, data: { message: t.tooLong } };

  const row = weekId ? ctx.weeks.find((w) => w.id === weekId) : null;
  // Semaine figée : l'avis est gardé pour les prochains menus, le plat reste.
  if (!row || row.frozen) return { ok: true as const, data: { message: t.disliked } };
  const p = row.plan;
  const gi = p.groups.findIndex((g) => g.id === recipeId);
  const si = p.simples.findIndex((s) => s.id === recipeId);
  const target: ["main" | "soup" | "simple", number] | null =
    gi >= 0 ? ["main", gi] : p.soup?.id === recipeId ? ["soup", 0] : si >= 0 ? ["simple", si] : null;
  if (!target) return { ok: true as const, data: { message: t.disliked } };
  // Le refus est enregistré : la recherche d'un remplaçant l'exclut désormais.
  const res = await swapWith(row.id, target[0], target[1]);
  return res.ok
    ? { ok: true as const, data: { message: t.dislikedReplaced } }
    : { ok: true as const, data: { message: t.dislikedNoReplacement } };
}

const wizardSchema = z.object({
  slots: z.record(
    slotKey,
    z.object({ a: z.number().int().min(0).max(20), c: z.number().int().min(0).max(20), fresh: z.boolean() }),
  ),
});

/**
 * Fin des deux premiers écrans du tunnel « nouvelle semaine » : tire le menu avec les repas cochés, puis applique
 * convives (offre « menu.guests ») et « le jour même ». Les jours cochés sont mémorisés pour les semaines suivantes.
 */
export async function startWeekAction(start: string, input: unknown) {
  const { household } = await requireHousehold("/semaine");
  if (household.role === "viewer") return { ok: false as const, error: fr.errors.forbidden };
  const parsed = wizardSchema.safeParse(input);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !parsed.success || !Object.keys(parsed.data.slots).length) {
    return { ok: false as const, error: fr.errors.generic };
  }
  const ctx = await loadHouseholdContext(household.id);
  const active = ctx.members.filter((m) => !m.archived);
  const defaults = {
    a: active.filter((m) => m.kind === "adult").length,
    c: active.filter((m) => m.kind === "child").length,
  };
  // Effectifs par repas : réservés à l'offre payante, le serveur est l'autorité.
  const slots = (await householdCan(household.id, "menu.guests"))
    ? parsed.data.slots
    : Object.fromEntries(Object.entries(parsed.data.slots).map(([k, s]) => [k, { ...s, ...defaults }]));
  const skip = skippedSlots(slots);
  if (household.role === "admin") {
    try {
      await withSession((db) =>
        db
          .updateTable("household_settings")
          .set({ menu: json({ ...ctx.settings.menu, skip }) })
          .where("household_id", "=", household.id)
          .execute(),
      );
    } catch (e) {
      return { ok: false as const, error: toUserMessage(e) };
    }
  }
  const res = await generateAndStore(household.id, start, {
    skip,
    adjust: (env, plan) => applyWizard(env, plan, { slots, defaults }),
  });
  if (!res.ok && res.reason === "frozen") return { ok: false as const, error: t.frozen };
  if (!res.ok && res.reason === "locked") return { ok: false as const, error: t.locked };
  if (!res.ok) return { ok: false as const, error: fr.menu.impossible };
  // Pas de revalidatePath : le client change de page (navigation complète), le rafraîchissement du tunnel resterait en vol.
  return {
    ok: true as const,
    data: {
      message: res.dislikesIgnored
        ? t.generatedWithDislikes
        : res.overBudget
          ? t.generatedOverBudget
          : t.generated,
    },
  };
}
