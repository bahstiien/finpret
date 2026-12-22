import { readFileSync } from "node:fs";
import { sql } from "kysely";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { json } from "@/server/db";
import { createTestDb, type TestDb } from "./pglite-db";

let testDb: TestDb;
const sent: string[] = [];

vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  withAdmin: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));
vi.mock("@/server/emails", () => ({
  sendTrialEnding: async (to: string) => {
    sent.push(to);
    return { ok: true };
  },
}));

import { runTrialEnding } from "@/server/trial-ending";

/** Administrateur d'un foyer dont l'essai finit dans trois jours ; `prefs` absent : préférences d'un nouveau compte. */
async function account(email: string, prefs?: object) {
  await testDb.admin(async (db) => {
    const u = await db.insertInto("auth.users").values({ email }).returning("id").executeTakeFirstOrThrow();
    if (prefs)
      await db
        .updateTable("user_settings")
        .set({ notifications: json(prefs) })
        .where("user_id", "=", u.id)
        .execute();
    const h = await db
      .insertInto("households")
      .values({ name: email, created_by: u.id })
      .returning("id")
      .executeTakeFirstOrThrow();
    await db.insertInto("memberships").values({ household_id: h.id, user_id: u.id, role: "admin" }).execute();
    const trial = { plan: "trial" as const, trial_ends_at: "2027-01-10T20:00:00Z" };
    await db
      .insertInto("subscriptions")
      .values({ household_id: h.id, ...trial })
      .onConflict((oc) => oc.column("household_id").doUpdateSet(trial))
      .execute();
  });
}

beforeAll(async () => {
  testDb = await createTestDb();
}, 60_000);
afterAll(() => testDb.close());

it("anciens comptes à « non » pour la newsletter ; rappel de fin d'essai gardé, sauf refus", async () => {
  await account("nouveau@test.fr");
  await account("sans-news@test.fr", { marketingEmails: false, trialEmail: true });
  await account("coupe@test.fr", { marketingEmails: true, trialEmail: false });
  await account("ancien@test.fr", {});
  await account("ancien-refus@test.fr", { marketingEmails: false });
  await account("ancien-accord@test.fr", { marketingEmails: true, push: true });
  const reset = readFileSync("db/migrations/20261222000000_marketing_reset.sql", "utf8");
  await testDb.admin((db) => sql.raw(reset).execute(db));
  const rows = (await testDb.rows("user_settings")).map((r) => r.notifications as Record<string, unknown>);
  expect(rows).toHaveLength(6);
  expect(rows.every((n) => n.marketingEmails === false)).toBe(true);
  expect(rows.filter((n) => n.push === true)).toHaveLength(1);

  // Jeudi 7 janvier 2027, 10 h 05 à Paris : J-3.
  await runTrialEnding("https://finpret.app", new Date("2027-01-07T09:05:00Z"));
  expect(sent.sort()).toEqual([
    "ancien-accord@test.fr",
    "ancien@test.fr",
    "nouveau@test.fr",
    "sans-news@test.fr",
  ]);
});
