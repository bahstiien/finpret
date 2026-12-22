"use server";

import { sql } from "kysely";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkoutTrialEnd } from "@/engine/trial";
import type { FriseWeek } from "@/engine/progress-view";
import { fr } from "@/i18n/fr";
import { formatShort, todayIn } from "@/lib/dates";
import { FEATURES } from "@/lib/features";
import { tierOf } from "@/server/entitlements";
import { loadOffer } from "@/server/entitlements-load";
import { recordPantrySaves } from "@/server/antigaspi";
import { withAdmin } from "@/server/db";
import { type ActionResult } from "@/server/errors";
import { trackEvent } from "@/server/events";
import { type FirstRecap, isFirstSessionWeek, loadFirstRecap } from "@/server/first-session-recap";
import { cancelPause, finishSession, planPause } from "@/server/progress";
import { createProgressStore } from "@/server/progress-store";
import { loadProgressView } from "@/server/progress-view";
import { requireHousehold, withSession } from "@/server/session";

const uuid = z.uuid();
const monday = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export type SessionDoneResult = {
  /** Réglage du compte : faux = rien à afficher. */
  visible: boolean;
  /** Série actuelle après cette session. */
  current: number;
  /** Session hors de la fenêtre de sa semaine (dates lisibles de cette fenêtre) : elle ne compte pas dans la série. */
  outsideWindow?: { from: string; to: string } | null;
  /** Dernières semaines de la frise (la semaine en cours en dernier), déjà calculées par la vue. */
  frise?: FriseWeek[];
  /** Tampons obtenus et pas encore célébrés. */
  stamps?: { kind: "country" | "season"; key: string; label: string }[];
  /** Première session du foyer : récapitulatif (SPEC_PRISE_EN_MAIN §4.4.5), sinon null. */
  recap: (FirstRecap & { offer: Offer | null }) | null;
};

/** Proposition d'abonnement après la première session : avantage association, fin d'essai si rien n'est dû avant. */
export type Offer = { association: boolean; until: string | null };

async function offerFor(household: { id: string; role: string }): Promise<Offer | null> {
  if (!FEATURES.onlinePayment || household.role !== "admin") return null;
  const offer = await loadOffer(household.id);
  const tier = tierOf(offer);
  if (tier === "subscribed") return null;
  const kept = tier === "trial" && checkoutTrialEnd(offer.trialEndsAt) !== null;
  return {
    association: offer.associationId !== null,
    until: kept ? formatShort(todayIn("Europe/Paris", new Date(offer.trialEndsAt!))) : null,
  };
}

const NOTHING: SessionDoneResult = { visible: false, current: 0, recap: null };

/**
 * Fin de session : `done_at`, recettes cuisinées, tampons, série (SPEC_PROGRES §3, §4). La semaine doit appartenir au
 * foyer actif, vérifié avec le client de l'utilisateur (RLS) avant toute écriture avec la clé de service.
 * Les tampons et le palier inscrits sont célébrés ensuite par la feuille globale (`CelebrationHost`).
 */
export async function finishSessionAction(weekId: string): Promise<SessionDoneResult> {
  if (!uuid.safeParse(weekId).success) return NOTHING;
  const { user, household } = await requireHousehold("/session");
  if (household.role === "viewer") return NOTHING;
  const data = await withSession((db) =>
    db
      .selectFrom("weeks")
      .select("id")
      .where("id", "=", weekId)
      .where("household_id", "=", household.id)
      .executeTakeFirst(),
  );
  if (!data) return NOTHING;
  await trackEvent("session_done", { userId: user.id, householdId: household.id, dedupeKey: weekId });
  const { outsideWindow } = await finishSession(createProgressStore(), { householdId: household.id, weekId });
  // Anti-gaspi : un échec ici ne doit pas empêcher de célébrer la session.
  try {
    await recordPantrySaves(household.id, weekId);
  } catch (error) {
    console.error("Anti-gaspi :", error instanceof Error ? error.message : error);
  }
  const view = await loadProgressView(household.id, user.id, { passport: false });
  // Le récapitulatif de la première session ne doit jamais empêcher d'afficher la fin de session.
  let recap: SessionDoneResult["recap"] = null;
  try {
    if (await isFirstSessionWeek(household.id, weekId)) {
      const first = await loadFirstRecap(household.id, weekId);
      if (first) recap = { ...first, offer: await offerFor(household).catch(() => null) };
    }
  } catch (error) {
    console.error("récapitulatif de première session :", error);
  }
  return {
    visible: view.visible,
    current: view.streak.current,
    outsideWindow: outsideWindow && { from: formatShort(outsideWindow.from), to: formatShort(outsideWindow.to) },
    frise: view.streak.frise.slice(-8),
    stamps: view.pending.flatMap((a) => (a.kind === "streak" ? [] : [{ kind: a.kind, key: a.key, label: a.label }])),
    recap,
  };
}

const PAUSE_ERRORS = {
  past: fr.progress.errors.pausePast,
  too_far: fr.progress.errors.pauseTooFar,
  no_token: fr.progress.errors.pauseNoToken,
  closed: fr.progress.errors.pauseClosed,
  not_planned: fr.progress.errors.pauseNotPlanned,
} as const;

export async function planPauseAction(weekStart: string): Promise<ActionResult> {
  if (!monday.safeParse(weekStart).success) return { ok: false, error: fr.errors.generic };
  const { household } = await requireHousehold("/progres");
  if (household.role === "viewer") return { ok: false, error: fr.errors.forbidden };
  // Comptage des jetons et écriture dans une transaction, sous un verrou du foyer : deux pauses demandées en même
  // temps (deux onglets) ne prennent pas toutes les deux le dernier jeton du trimestre.
  const events: Parameters<ReturnType<typeof createProgressStore>["track"]>[] = [];
  const r = await withAdmin(async (db) => {
    await sql`select pg_advisory_xact_lock(hashtext(${`pause:${household.id}`}))`.execute(db);
    // Événements enregistrés après validation, hors de la transaction (trackEvent ouvre la sienne).
    const store = {
      ...createProgressStore(db),
      track: async (...args: (typeof events)[number]) => void events.push(args),
    };
    return planPause(store, { householdId: household.id, weekStart });
  });
  const base = createProgressStore();
  for (const args of events) await base.track(...args);
  revalidatePath("/progres");
  return r.ok ? { ok: true, data: undefined } : { ok: false, error: PAUSE_ERRORS[r.reason] };
}

export async function cancelPauseAction(weekStart: string): Promise<ActionResult> {
  if (!monday.safeParse(weekStart).success) return { ok: false, error: fr.errors.generic };
  const { household } = await requireHousehold("/progres");
  if (household.role === "viewer") return { ok: false, error: fr.errors.forbidden };
  const r = await cancelPause(createProgressStore(), { householdId: household.id, weekStart });
  revalidatePath("/progres");
  return r.ok ? { ok: true, data: undefined } : { ok: false, error: PAUSE_ERRORS[r.reason] };
}

const seenSchema = z.array(z.string().regex(/^(streak|country|season):[a-z0-9-]{1,20}$/)).max(40);

/** Marque des tampons ou paliers comme vus (clés `country:jp`) : une seule célébration par tampon. */
export async function markAchievementsSeen(keys: string[]): Promise<void> {
  const parsed = seenSchema.safeParse(keys);
  if (!parsed.success || parsed.data.length === 0) return;
  const { household } = await requireHousehold("/semaine");
  const data = await withSession((db) =>
    db
      .selectFrom("achievements")
      .select(["kind", "key"])
      .where("household_id", "=", household.id)
      .where("seen_at", "is", null)
      .execute(),
  );
  const wanted = new Set(parsed.data);
  const rows = data.filter((a) => wanted.has(`${a.kind}:${a.key}`));
  if (rows.length === 0) return;
  await withAdmin(async (db) => {
    for (const a of rows) {
      await db
        .updateTable("achievements")
        .set({ seen_at: new Date().toISOString() })
        .where("household_id", "=", household.id)
        .where("kind", "=", a.kind)
        .where("key", "=", a.key)
        .where("seen_at", "is", null)
        .execute();
    }
  });
}

const viewSchema = z.discriminatedUnion("name", [
  z.object({ name: z.literal("progress_viewed"), from: z.enum(["tile", "profile", "session"]) }),
  z.object({ name: z.literal("empty_stamp_tapped"), origin: z.string().regex(/^[a-z]{2}$/) }),
  z.object({ name: z.literal("progress_hidden") }),
  z.object({ name: z.literal("progress_shown") }),
]);

/** Événements d'interface du passeport (SPEC_PROGRES §7), un par compte et clic. */
export async function recordProgressEvent(input: unknown): Promise<void> {
  const parsed = viewSchema.safeParse(input);
  if (!parsed.success) return;
  const { user, household } = await requireHousehold("/semaine");
  const { name, ...props } = parsed.data;
  await trackEvent(name, { userId: user.id, householdId: household.id, props });
}
