import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { purgeSchoolItems } from "@/server/school-notes";
import { createTestDb, type TestDb } from "./pglite-db";

/** Mots de l'école, sur une vraie base (spec-papiers-ecole.md §13 « Serveur »). */

let testDb: TestDb;
const HOUSEHOLD = "00000000-0000-0000-0000-0000000000a1";
const CHILD = "00000000-0000-0000-0000-0000000000c1";

beforeAll(async () => {
  testDb = await createTestDb();
  await testDb.admin(async (db) => {
    await db.insertInto("households").values({ id: HOUSEHOLD, name: "Foyer" }).execute();
    await db
      .insertInto("members")
      .values({ id: CHILD, household_id: HOUSEHOLD, name: "Léo", kind: "child" })
      .execute();
  });
});
afterAll(() => testDb.close());

describe("effacement (AC-11)", () => {
  it("efface la ligne au 31e jour après sa date, pas au 30e", async () => {
    await testDb.admin((db) =>
      db
        .insertInto("school_items")
        .values({
          household_id: HOUSEHOLD,
          member_id: CHILD,
          paper_id: HOUSEHOLD,
          kind: "bring",
          label: "maillot",
          date: "2027-01-08",
        })
        .execute(),
    );
    // 7 février 2027 : 30 jours après le 8 janvier.
    expect(await testDb.admin((db) => purgeSchoolItems(db, new Date("2027-02-07T12:00:00Z")))).toBe(0);
    expect(await testDb.admin((db) => purgeSchoolItems(db, new Date("2027-02-08T12:00:00Z")))).toBe(1);
    expect(await testDb.rows("school_items")).toHaveLength(0);
  });
});
