import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb, type TestDb } from "./pglite-db";

let testDb: TestDb;
vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  withAdmin: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));

import { submitFeedback } from "@/server/actions/feedback";
import { feedbackToken } from "@/server/emails";

beforeAll(async () => {
  testDb = await createTestDb();
}, 60_000);
afterAll(() => testDb.close());

const send = (fields: Record<string, string | string[]>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) fd.append(k, x);
  return submitFeedback({ status: "idle" }, fd);
};

describe("submitFeedback", () => {
  it("lien signé : enregistre, puis remplace la réponse ; refuse un lien d'un autre e-mail", async () => {
    const u = await testDb.admin((db) =>
      db
        .insertInto("auth.users")
        .values({ email: "avis@test.fr", name: "Camille" })
        .returning("id")
        .executeTakeFirstOrThrow(),
    );
    const t = feedbackToken(u.id, "session_10");

    expect(await send({ key: "session_10", u: u.id, t, nps: "8", change: ["temps", "gaspi"] })).toEqual({
      status: "sent",
    });
    expect(await send({ key: "session_10", u: u.id, t, nps: "10", appel: "oui" })).toEqual({
      status: "sent",
    });
    expect(await send({ key: "session_10", u: u.id, t })).toMatchObject({ status: "error" });
    expect(await send({ key: "session_1", u: u.id, t, duree: "lt2" })).toMatchObject({ status: "error" });

    const rows = await testDb.admin((db) => db.selectFrom("feedback_answers").selectAll().execute());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ key: "session_10", answers: { nps: 10, appel: "oui" } });
  });
});
