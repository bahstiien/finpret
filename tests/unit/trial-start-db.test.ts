import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { json } from "@/server/db";
import { createTestDb, type TestDb } from "./pglite-db";

vi.mock("server-only", () => ({}));
import { startTrial } from "@/server/trial-start";

let testDb: TestDb;
beforeAll(async () => {
  testDb = await createTestDb();
}, 60_000);
afterAll(() => testDb.close());

/** Foyer en essai, avec ses semaines ; renvoie la fin d'essai après `startTrial`. */
async function endOf(opts: { weeks: string[]; association?: boolean; ends?: string; plan?: "monthly" }) {
  return testDb.admin(async (db) => {
    const asso = opts.association
      ? await db
          .insertInto("associations")
          .values({
            name: "APE",
            email: "ape@test.fr",
            rna_or_siren: "W123456789",
            manager_name: "Alice",
            code: "APE-ESSAI",
          })
          .returning("id")
          .executeTakeFirstOrThrow()
      : null;
    const h = await db
      .insertInto("households")
      .values({ name: "Essai", association_id: asso?.id ?? null })
      .returning("id")
      .executeTakeFirstOrThrow();
    await db
      .updateTable("subscriptions")
      .set({ trial_ends_at: opts.ends ?? "2026-12-20T10:00:00Z", ...(opts.plan && { plan: opts.plan }) })
      .where("household_id", "=", h.id)
      .execute();
    for (const start_date of opts.weeks)
      await db
        .insertInto("weeks")
        .values({ household_id: h.id, start_date, status: "draft", plan: json({}) })
        .execute();
    await startTrial(db, h.id);
    const s = await db
      .selectFrom("subscriptions")
      .select("trial_ends_at")
      .where("household_id", "=", h.id)
      .executeTakeFirstOrThrow();
    return new Date(s.trial_ends_at!).toISOString();
  });
}

describe("début de l'essai au premier menu", () => {
  it("14 jours à partir du lundi du premier menu, jusqu'au dimanche soir à Paris", async () => {
    expect(await endOf({ weeks: ["2027-01-04"] })).toBe("2027-01-17T22:59:00.000Z");
  });
  it("30 jours avec une association", async () => {
    expect(await endOf({ weeks: ["2027-01-04"], association: true })).toBe("2027-02-02T22:59:00.000Z");
  });
  it("les menus suivants ne prolongent pas l'essai", async () => {
    expect(await endOf({ weeks: ["2027-01-04", "2027-01-11"] })).toBe("2027-01-17T22:59:00.000Z");
  });
  it("ne raccourcit pas un essai prolongé, ne touche ni un abonné ni un foyer sans menu", async () => {
    const ends = "2027-03-01T10:00:00.000Z";
    expect(await endOf({ weeks: ["2027-01-04"], ends })).toBe(ends);
    const old = "2026-12-20T10:00:00.000Z";
    expect(await endOf({ weeks: ["2027-01-04"], plan: "monthly" })).toBe(old);
    expect(await endOf({ weeks: [] })).toBe(old);
  });
});
