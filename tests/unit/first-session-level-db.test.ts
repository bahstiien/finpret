import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { json } from "@/server/db";
import { createTestDb, type TestDb } from "./pglite-db";

let testDb: TestDb;

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  withAdmin: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));

import { firstSessionInfo, sessionLevel } from "@/server/getting-started";

beforeAll(async () => {
  testDb = await createTestDb();
}, 60_000);
afterAll(() => testDb.close());

const household = (onboardedAt: string) =>
  testDb.admin(async (db) => {
    const u = await db
      .insertInto("auth.users")
      .values({ email: `h${onboardedAt}@exemple.fr`, name: "Camille" })
      .returning("id")
      .executeTakeFirstOrThrow();
    const h = await db
      .insertInto("households")
      .values({ name: "Foyer", created_by: u.id, onboarded_at: onboardedAt })
      .returning("id")
      .executeTakeFirstOrThrow();
    return h.id;
  });

// Le récapitulatif d'inscription passe avant la première arrivée sur Menu, qui crée `onboarding_progress` :
// il affichait la durée « à l'aise » (2 h 25), l'écran Session la durée « débutant » (2 h 42).
it("première session : niveau débutant dès le récapitulatif, avant la première visite de Menu", async () => {
  const id = await household("2026-12-21T10:00:00Z");
  const level = async () => sessionLevel(await firstSessionInfo(id), "w1", "confident");
  expect(await level()).toBe("beginner");

  await testDb.admin(async (db) => {
    await db.insertInto("onboarding_progress").values({ household_id: id, steps: json({}) }).execute();
  });
  expect(await level()).toBe("beginner");

  await testDb.admin(async (db) => {
    await db
      .insertInto("events")
      .values({ name: "session_done", household_id: id, props: json({ key: "w1" }) })
      .execute();
  });
  const done = await firstSessionInfo(id);
  expect(sessionLevel(done, "w1", "confident")).toBe("beginner");
  expect(sessionLevel(done, "w2", "confident")).toBe("confident");
});

it("foyer d'avant la prise en main : le réglage du foyer", async () => {
  const id = await household("2026-09-01T10:00:00Z");
  expect(sessionLevel(await firstSessionInfo(id), "w1", "confident")).toBe("confident");
});
