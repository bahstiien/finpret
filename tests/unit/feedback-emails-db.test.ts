import { render } from "@react-email/render";
import { createElement } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FeedbackEmail } from "@/emails/templates";
import { FEEDBACK_KEYS } from "@/engine/feedback-emails";
import { feedbackFr } from "@/i18n/feedback-emails";
import { json } from "@/server/db";
import { createTestDb, type TestDb } from "./pglite-db";

let testDb: TestDb;
const sent: { to: string; key: string; name: string }[] = [];

vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  withAdmin: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));
vi.mock("@/server/emails", () => ({
  sendFeedbackEmail: async (to: string, _userId: string, key: string, name: string) => {
    sent.push({ to, key, name });
    return { ok: true };
  },
}));

import { runFeedbackEmails } from "@/server/feedback-emails";

// Jeudi 7 janvier 2027, 11 h à Paris.
const NOW = new Date("2027-01-07T10:00:00Z");

async function account(email: string, createdAt: string, sessionsDone: string[] = []) {
  return testDb.admin(async (db) => {
    const u = await db
      .insertInto("auth.users")
      .values({ email, name: "Camille Martin", created_at: createdAt })
      .returning("id")
      .executeTakeFirstOrThrow();
    await db
      .updateTable("user_settings")
      .set({ notifications: json({ marketingEmails: true }) })
      .where("user_id", "=", u.id)
      .execute();
    const h = await db
      .insertInto("households")
      .values({ name: email, created_by: u.id })
      .returning("id")
      .executeTakeFirstOrThrow();
    await db.insertInto("memberships").values({ household_id: h.id, user_id: u.id, role: "admin" }).execute();
    for (const [k, at] of sessionsDone.entries()) {
      await db
        .insertInto("events")
        .values({
          name: "session_done",
          user_id: u.id,
          household_id: h.id,
          created_at: at,
          props: json({ key: `w${k}` }),
        })
        .execute();
    }
    return u.id;
  });
}

beforeAll(async () => {
  testDb = await createTestDb();
}, 60_000);
afterAll(() => testDb.close());
beforeEach(async () => {
  sent.length = 0;
  await testDb.admin(async (db) => {
    await db.deleteFrom("notification_log").execute();
    await db.deleteFrom("events").execute();
    await db.deleteFrom("households").execute();
    await db.deleteFrom("auth.users").execute();
  });
});

describe("runFeedbackEmails", () => {
  it("envoie une fois chaque message au bon compte, puis plus rien", async () => {
    await account("nouveau@test.fr", "2027-01-04T09:00:00Z");
    await account("premiere@test.fr", "2026-12-20T09:00:00Z", ["2027-01-05T15:00:00Z"]);
    await account("dix@test.fr", "2026-10-01T09:00:00Z", [
      ...Array.from({ length: 9 }, (_, k) => `2026-11-${String(k + 1).padStart(2, "0")}T15:00:00Z`),
      "2027-01-06T15:00:00Z",
    ]);
    await account("ancien@test.fr", "2026-11-01T09:00:00Z");

    expect(await runFeedbackEmails(NOW)).toMatchObject({ sent: 3 });
    expect(sent.map((s) => `${s.to}:${s.key}:${s.name}`).sort()).toEqual([
      "dix@test.fr:session_10:Camille",
      "nouveau@test.fr:no_session:Camille",
      "premiere@test.fr:session_1:Camille",
    ]);
    expect(await runFeedbackEmails(new Date("2027-01-08T10:00:00Z"))).toMatchObject({ sent: 0 });
  });

  it("respecte la désinscription des e-mails", async () => {
    const id = await account("stop@test.fr", "2027-01-04T09:00:00Z");
    await testDb.admin((db) =>
      db
        .updateTable("user_settings")
        .set({ notifications: json({ marketingEmails: false }) })
        .where("user_id", "=", id)
        .execute(),
    );
    expect(await runFeedbackEmails(NOW)).toMatchObject({ sent: 0 });
  });
});

describe("gabarits", () => {
  it.each(FEEDBACK_KEYS)("%s : rendu avec bouton vers le formulaire et désinscription", async (key) => {
    const copy = feedbackFr[key];
    const element = createElement(FeedbackEmail, {
      ...copy,
      title: copy.subject,
      name: "Camille",
      form: { label: copy.formLabel, url: `https://finpret.app/avis/${key}?u=1&t=2` },
      cta: copy.cta && { label: copy.cta.label, url: `https://finpret.app${copy.cta.url}` },
      unsubscribeUrl: "https://finpret.app/api/unsubscribe?u=1&t=2",
    });
    const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
    expect(text).toContain("Bonjour Camille,");
    expect(html).toContain("/api/unsubscribe");
    expect(html).toContain(`/avis/${key}?u=1`);
    expect(text).toContain(copy.formLabel);
    expect(copy.subject.length).toBeLessThanOrEqual(50);
    expect(`${html}${text}`).not.toMatch(/undefined|NaN/);
  });
});
