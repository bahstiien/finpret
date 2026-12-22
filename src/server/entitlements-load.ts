import "server-only";
import { cache } from "react";
import { sql } from "kysely";
import { type Db, withAdmin } from "@/server/db";
import { type CanContext, can, type Feature, type HouseholdOffer, type Plan } from "@/server/entitlements";
import { withSession } from "@/server/session";

/** Offre d'un foyer : abonnement (table `subscriptions`) et rattachement à une association. `client` : tâches planifiées. */
export const loadOffer = cache(async (householdId: string, client?: Db): Promise<HouseholdOffer> =>
  client ? load(client, householdId) : withSession((db) => load(db, householdId)),
);

async function load(db: Db, householdId: string): Promise<HouseholdOffer> {
  const subscription = await db
    .selectFrom("subscriptions")
    .select(["plan", "status", "trial_ends_at"])
    .where("household_id", "=", householdId)
    .executeTakeFirst();
  const household = await db
    .selectFrom("households")
    .select("association_id")
    .where("id", "=", householdId)
    .executeTakeFirst();
  return {
    plan: (subscription?.plan ?? "free") as Plan,
    status: subscription?.status ?? "canceled",
    trialEndsAt: subscription?.trial_ends_at ?? null,
    associationId: household?.association_id ?? null,
  };
}

/** `can()` pour un foyer, avec son offre lue en base. Le serveur reste l'autorité (CLAUDE.md). */
export async function householdCan(
  householdId: string,
  feature: Feature,
  ctx: CanContext = {},
  client?: Db,
): Promise<boolean> {
  return can(await loadOffer(householdId, client), feature, ctx);
}

/** Changements de plat (« Changer ») déjà faits pour une semaine : journalisés dans `events` (SPEC_JANVIER §4). */
export async function swapsUsed(householdId: string, weekId: string): Promise<number> {
  return withAdmin((db) => countSwaps(db, householdId, weekId));
}

/** Même décompte dans une transaction existante (clé de service : `events` n'a aucun accès client). */
export async function countSwaps(db: Db, householdId: string, weekId: string): Promise<number> {
  const { n } = await db
    .selectFrom("events")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("name", "=", "menu_swap")
    .where("household_id", "=", householdId)
    .where(sql`props->>'week'`, "=", weekId)
    .where(sql`props->>'undone'`, "is", null)
    .executeTakeFirstOrThrow();
  return Number(n);
}

/** Recettes importées par lien ce mois-ci (les pages lues : ni les échecs, ni la saisie à la main). */
export async function importsUsed(db: Db, householdId: string): Promise<number> {
  const { rows } = await sql<{ n: number }>`select public.recipe_imports_used(${householdId}) as n`.execute(db);
  return Number(rows[0]!.n);
}

export type LastSwap = { id: string; kind: "main" | "soup" | "simple"; index: number; from: string; to: string };

/** Dernier « Autre idée » de la semaine encore compté : le seul changement que l'on peut annuler. */
export async function lastSwap(db: Db, householdId: string, weekId: string): Promise<LastSwap | null> {
  const row = await db
    .selectFrom("events")
    .select(["id", "props"])
    .where("name", "=", "menu_swap")
    .where("household_id", "=", householdId)
    .where(sql`props->>'week'`, "=", weekId)
    .where(sql`props->>'undone'`, "is", null)
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirst();
  const p = row?.props as Partial<LastSwap> | undefined;
  return row && p?.from && p.to && p.kind && typeof p.index === "number"
    ? { id: String(row.id), kind: p.kind, index: p.index, from: p.from, to: p.to }
    : null;
}
