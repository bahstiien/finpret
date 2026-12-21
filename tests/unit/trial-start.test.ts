import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb, type TestDb } from "./pglite-db";

let testDb: TestDb;
vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  withAdmin: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));
vi.mock("@/server/events", () => ({ trackEvent: async () => {} }));

import { attachHousehold } from "@/server/associations";
import { startTrialAtFirstSession } from "@/server/trial-start";

beforeAll(async () => {
  testDb = await createTestDb();
});
afterAll(() => testDb.close());

/** Inscription lundi 21 décembre 2026, 10 h à Paris : première session prévue dimanche 27. */
async function household(timezone = "Europe/Paris") {
  return testDb.admin(async (db) => {
    const u = await db.insertInto("auth.users").values({ email: `${crypto.randomUUID()}@example.com`, name: "A" }).returning("id").executeTakeFirstOrThrow();
    const h = await db
      .insertInto("households")
      .values({ name: "Essai", created_by: u.id, timezone, created_at: "2026-12-21T09:00:00Z" })
      .returning("id")
      .executeTakeFirstOrThrow();
    return h.id;
  });
}
const sub = async (id: string) => {
  const row = (await testDb.rows("subscriptions")).find((s) => s.household_id === id)!;
  return { ends: new Date(row.trial_ends_at as string).toISOString(), plan: row.plan };
};

describe("startTrialAtFirstSession", () => {
  it("compte 14 jours depuis la première session prévue, à 20 h heure du foyer", async () => {
    const id = await household();
    expect((await sub(id)).ends).toBe("2027-01-04T09:00:00.000Z"); // actif dès l'inscription
    await startTrialAtFirstSession(id, "2026-12-27");
    expect((await sub(id)).ends).toBe("2027-01-10T19:00:00.000Z");
    const reunion = await household("Indian/Reunion");
    await startTrialAtFirstSession(reunion, "2026-12-27");
    expect((await sub(reunion)).ends).toBe("2027-01-10T16:00:00.000Z");
  });

  it("ne se fixe qu'une fois : refaire l'onboarding ne relance pas l'essai", async () => {
    const id = await household();
    await startTrialAtFirstSession(id, "2026-12-27");
    await startTrialAtFirstSession(id, "2027-02-07");
    expect((await sub(id)).ends).toBe("2027-01-10T19:00:00.000Z");
  });

  it("ne raccourcit jamais : session la veille de l'inscription, association à 30 jours dans les deux ordres", async () => {
    const id = await household();
    await startTrialAtFirstSession(id, "2026-12-20");
    expect((await sub(id)).ends).toBe("2027-01-04T09:00:00.000Z");

    const asso = await testDb.admin((db) =>
      db
        .insertInto("associations")
        .values({ name: "APE", rna_or_siren: "W751234567", email: "ape@example.com", manager_name: "B", code: "APE-TEST", status: "approved" })
        .returning("id")
        .executeTakeFirstOrThrow(),
    );
    for (const attachFirst of [true, false]) {
      const h = await household();
      if (attachFirst) await attachHousehold(h, asso.id);
      await startTrialAtFirstSession(h, "2026-12-27");
      if (!attachFirst) await attachHousehold(h, asso.id);
      expect((await sub(h)).ends).toBe("2027-01-20T09:00:00.000Z");
    }
  });

  it("ne touche pas un abonné", async () => {
    const id = await household();
    await testDb.admin((db) =>
      db.updateTable("subscriptions").set({ plan: "monthly", status: "active" }).where("household_id", "=", id).execute(),
    );
    await startTrialAtFirstSession(id, "2026-12-27");
    expect(await sub(id)).toEqual({ ends: "2027-01-04T09:00:00.000Z", plan: "monthly" });
  });
});
