import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { notificationsSchema } from "@/lib/settings";
import { json } from "@/server/db";
import { createTestDb, type TestDb } from "./pglite-db";

let testDb: TestDb;
let userId: string;

vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  withAdmin: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));

import { GET, POST } from "@/app/api/unsubscribe/route";
import { unsubscribeUrl } from "@/server/emails";
import { emailSender } from "@/server/notify-deps";

const prefs = async () => {
  const row = await testDb.admin((db) =>
    db
      .selectFrom("user_settings")
      .select("notifications")
      .where("user_id", "=", userId)
      .executeTakeFirstOrThrow(),
  );
  return notificationsSchema.parse(row.notifications ?? {});
};

beforeAll(async () => {
  vi.stubEnv("UNSUBSCRIBE_SECRET", "secret");
  testDb = await createTestDb();
  userId = await testDb.admin(async (db) => {
    const u = await db
      .insertInto("auth.users")
      .values({ email: "a@test.fr", name: "Camille" })
      .returning("id")
      .executeTakeFirstOrThrow();
    await db
      .updateTable("user_settings")
      .set({ notifications: json({ push: true, email: true, marketingEmails: true }) })
      .where("user_id", "=", u.id)
      .execute();
    return u.id;
  });
}, 60_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await testDb.close();
});

it("ouvrir le lien ne désinscrit pas ; confirmer coupe la bonne liste", async () => {
  const reminders = unsubscribeUrl(userId, "reminders");
  const res = await GET(new Request(reminders));
  expect(await res.text()).toContain('<form method="post">');
  expect(await prefs()).toMatchObject({ email: true, emailFallback: true, marketingEmails: true });

  expect((await POST(new Request(reminders, { method: "POST" }))).status).toBe(200);
  expect(await prefs()).toMatchObject({
    push: true,
    email: false,
    emailFallback: false,
    marketingEmails: true,
  });

  await POST(new Request(unsubscribeUrl(userId), { method: "POST" }));
  expect(await prefs()).toMatchObject({ marketingEmails: false, trialEmail: true });

  await POST(new Request(unsubscribeUrl(userId, "trial"), { method: "POST" }));
  expect(await prefs()).toMatchObject({ marketingEmails: false, trialEmail: false });
});

it("refuse un jeton faux", async () => {
  const bad = unsubscribeUrl(userId).replace(/t=.{4}/, "t=zzzz");
  expect((await POST(new Request(bad, { method: "POST" }))).status).toBe(400);
});

it("un rappel porte le lien et l'en-tête de désinscription", async () => {
  vi.stubEnv("BREVO_API_KEY", "k");
  vi.stubEnv("EMAIL_FROM", "a@finpret.app");
  const fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
  vi.stubGlobal("fetch", fetchMock);
  await emailSender("https://finpret.app")(
    "a@test.fr",
    { kind: "dinner", title: "Ce soir", body: "Ce soir : chili.", url: "/semaine", day: "2026-12-21" },
    userId,
  );
  const [, init] = fetchMock.mock.lastCall as unknown as [string, RequestInit];
  const body = JSON.parse(init.body as string);
  const url = unsubscribeUrl(userId, "reminders");
  expect(body.headers["List-Unsubscribe"]).toBe(`<${url}>`);
  expect(body.textContent).toContain(url);
  expect(body.htmlContent).toContain("l=reminders");
});
