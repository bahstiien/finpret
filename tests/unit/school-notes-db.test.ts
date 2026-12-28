import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { todayIn, addDays, mondayOf } from "@/lib/dates";
import {
  addToShoppingAction,
  deleteItemsAction,
  saveItemsAction,
  schoolToWeekAction,
  setDoneAction,
} from "@/server/actions/school-notes";
import { type Payload, runNotifications } from "@/server/notify";
import { createNotifyDeps } from "@/server/notify-deps";
import { loadSchoolItems, purgeSchoolItems } from "@/server/school-notes";
import { createTestDb, type TestDb } from "./pglite-db";

/** Mots de l'école, sur une vraie base (spec-papiers-ecole.md §13 « Serveur »). */

let testDb: TestDb;
const HOUSEHOLD = "00000000-0000-4000-8000-0000000000a1";
const CHILD = "00000000-0000-4000-8000-0000000000c1";
const ADULT = "00000000-0000-4000-8000-0000000000c2";
const USER = "00000000-0000-4000-8000-0000000000b1";
const ZOE = "00000000-0000-4000-8000-0000000000c3";

const { flags, events, account, weeks } = vi.hoisted(() => ({
  flags: { schoolPapers: true },
  events: [] as unknown[],
  account: { role: "admin" },
  weeks: [] as { id: string; start_date: string }[],
}));
vi.mock("@/lib/features", () => ({ FEATURES: flags }));
const mails: { subject: string; text: string }[] = [];
vi.mock("@/server/email", () => ({
  sendEmail: async (mail: { subject: string; text: string }) => {
    mails.push(mail);
    return { ok: true };
  },
}));
vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  withAdmin: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/server/events", () => ({ trackEvent: async (...e: unknown[]) => void events.push(e) }));
vi.mock("@/server/session", () => ({
  requireHousehold: async () => ({ user: { id: USER }, household: { id: HOUSEHOLD, role: account.role } }),
  withSession: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));
vi.mock("@/server/household-context", () => ({
  loadHouseholdContext: async () => ({
    timezone: "Europe/Paris",
    weeks,
    members: [
      { id: CHILD, name: "Léo", kind: "child", archived: false },
      { id: ZOE, name: "Zoé", kind: "child", archived: false },
      { id: ADULT, name: "Julien", kind: "adult", archived: false },
    ],
  }),
}));

beforeAll(async () => {
  testDb = await createTestDb();
  await testDb.admin(async (db) => {
    await db.insertInto("auth.users").values({ id: USER, email: "parent@test.local" }).execute();
    await db.insertInto("households").values({ id: HOUSEHOLD, name: "Foyer" }).execute();
    await db
      .insertInto("members")
      .values({ id: CHILD, household_id: HOUSEHOLD, name: "Léo", kind: "child" })
      .execute();
  });
}, 60_000);
afterAll(() => testDb.close());

const today = todayIn("Europe/Paris");
const input = (patch: { memberIds?: string[]; dates?: string[] } = {}) => ({
  paperId: HOUSEHOLD,
  memberIds: patch.memberIds ?? [CHILD],
  items: [
    { kind: "sign" as const, label: "autorisation piscine", time: null, dates: patch.dates ?? [today] },
  ],
});

describe("actions", () => {
  it("enregistre, compte les lignes déjà notées, et n'envoie aucun texte dans les événements", async () => {
    const first = await saveItemsAction(input());
    expect(first).toMatchObject({ ok: true, data: { saved: 1, already: 0 } });
    const again = await saveItemsAction(input({ dates: [today, addDays(today, 7)] }));
    expect(again).toMatchObject({ ok: true, data: { saved: 1, already: 1 } });
    expect(JSON.stringify(events)).not.toContain("piscine");
    expect(events[0]).toEqual([
      "school_items_saved",
      { userId: USER, householdId: HOUSEHOLD, props: { entry: "manual", items: 1, unchecked: 0, edited: 0 } },
    ]);
  });

  it("refuse un adulte, et une date hors de l'année à venir", async () => {
    expect(await saveItemsAction(input({ memberIds: [ADULT] }))).toMatchObject({ ok: false });
    expect(await saveItemsAction(input({ dates: [addDays(today, -1)] }))).toMatchObject({ ok: false });
    expect(await saveItemsAction(input({ dates: [addDays(today, 366)] }))).toMatchObject({ ok: false });
    // « Annuler » peut remettre une ligne passée.
    expect(await saveItemsAction({ ...input({ dates: [addDays(today, -1)] }), restore: true })).toMatchObject(
      {
        ok: true,
      },
    );
  });

  it("coche une fois, même à deux", async () => {
    const row = (await testDb.rows("school_items"))[0] as { id: string };
    await setDoneAction({ ids: [row.id], done: true });
    await setDoneAction({ ids: [row.id], done: true });
    expect(events.filter((e) => (e as string[])[0] === "school_item_done")).toHaveLength(1);
  });

  it("refuse tout quand le drapeau est coupé (AC-17)", async () => {
    flags.schoolPapers = false;
    const row = (await testDb.rows("school_items"))[0] as { id: string };
    expect(await saveItemsAction(input({ dates: [addDays(today, 14)] }))).toMatchObject({ ok: false });
    expect(await setDoneAction({ ids: [row.id], done: false })).toMatchObject({ ok: false });
    expect(await deleteItemsAction({ ids: [row.id] })).toMatchObject({ ok: false });
    flags.schoolPapers = true;
  });
});

describe("ajouter aux courses (§6)", () => {
  const monday = addDays(mondayOf(today), 7);
  const tuesday = addDays(monday, 1);
  const articles = () =>
    testDb.admin((db) =>
      db.selectFrom("shopping_items").select(["id", "week_id", "label", "aisle", "source"]).execute(),
    );
  const hints = () =>
    events
      .filter((e) => (e as string[])[0] === "school_to_week")
      .map((e) => (e as [string, { props: unknown }])[1].props);
  const note = async (memberId: string, kind: "sign" | "bring", label: string, date: string) =>
    (
      await testDb.admin((db) =>
        db
          .insertInto("school_items")
          .values({ household_id: HOUSEHOLD, member_id: memberId, paper_id: HOUSEHOLD, kind, label, date })
          .returning("id")
          .executeTakeFirstOrThrow(),
      )
    ).id as string;
  let week: string;
  let picnic: string[];

  beforeAll(async () => {
    await testDb.admin(async (db) => {
      await db.deleteFrom("school_items").execute();
      await db
        .insertInto("members")
        .values({ id: ZOE, household_id: HOUSEHOLD, name: "Zoé", kind: "child" })
        .execute();
      // Semaine figée : la session est lancée, les courses acceptent quand même l'article (AC-15).
      week = (
        await db
          .insertInto("weeks")
          .values({ household_id: HOUSEHOLD, start_date: monday, status: "draft", plan: "{}", frozen: "{}" })
          .returning("id")
          .executeTakeFirstOrThrow()
      ).id as string;
    });
    weeks.push({ id: week, start_date: monday });
    picnic = [
      await note(CHILD, "bring", "pique-nique", tuesday),
      await note(ZOE, "bring", "pique-nique", tuesday),
    ];
  });

  it("ne crée qu'un article pour deux enfants et deux touchers (AC-14, AC-15)", async () => {
    // L'ordre du navigateur ne compte pas : l'article prend l'identifiant du premier enfant du foyer.
    expect(await addToShoppingAction({ ids: [picnic[1]!, picnic[0]!] })).toMatchObject({ ok: true });
    expect(await addToShoppingAction({ ids: picnic })).toMatchObject({ ok: true });
    expect(await articles()).toEqual([
      { id: picnic[0], week_id: week, label: "Pique-nique de Léo et Zoé", aisle: "divers", source: "manual" },
    ]);
    expect(hints()).toEqual([{ hint: "picnic" }]);
    const items = await testDb.admin((db) => loadSchoolItems(db, HOUSEHOLD));
    expect(items.map((i) => i.inShopping).sort()).toEqual([false, true]);
    const row = await testDb.admin((db) =>
      db.selectFrom("weeks").select(["plan", "frozen"]).where("id", "=", week).executeTakeFirstOrThrow(),
    );
    expect(row).toEqual({ plan: {}, frozen: {} });
    // Article porté par le second enfant (ajouté quand il était seul) : une page restée ouverte n'en crée pas un autre.
    await testDb.admin((db) =>
      db.updateTable("shopping_items").set({ id: picnic[1]! }).where("id", "=", picnic[0]!).execute(),
    );
    expect(await addToShoppingAction({ ids: picnic })).toMatchObject({ ok: true });
    expect((await articles()).map((a) => a.id)).toEqual([picnic[1]]);
  });

  it("reprend le texte de la ligne, et refuse ce qui ne s'apporte pas ou n'a pas de menu", async () => {
    const bottle = await note(CHILD, "bring", "gourde", tuesday);
    expect(await addToShoppingAction({ ids: [bottle] })).toMatchObject({ ok: true });
    expect((await articles()).find((a) => a.id === bottle)).toMatchObject({ label: "gourde" });
    expect(hints().at(-1)).toEqual({ hint: "shopping" });
    const sign = await note(CHILD, "sign", "autorisation", tuesday);
    expect(await addToShoppingAction({ ids: [sign] })).toMatchObject({ ok: false });
    const later = await note(CHILD, "bring", "bonnet", addDays(monday, 7));
    expect(await addToShoppingAction({ ids: [later] })).toMatchObject({
      ok: false,
      error: expect.stringContaining("d'abord le menu"),
    });
    expect(await articles()).toHaveLength(2);
  });

  it("refuse en lecture seule et drapeau coupé (AC-17)", async () => {
    const before = [await articles(), hints()];
    const cap = await note(CHILD, "bring", "casquette", tuesday);
    account.role = "viewer";
    expect(await addToShoppingAction({ ids: [cap] })).toMatchObject({ ok: false });
    await schoolToWeekAction({ hint: "cake" });
    account.role = "admin";
    flags.schoolPapers = false;
    expect(await addToShoppingAction({ ids: [cap] })).toMatchObject({ ok: false });
    await schoolToWeekAction({ hint: "evening" });
    flags.schoolPapers = true;
    expect([await articles(), hints()]).toEqual(before);
  });
});

describe("rappel de la veille (AC-07, AC-08, AC-09)", () => {
  const OTHER = "00000000-0000-4000-8000-0000000000b2";
  // Jeudi 7 janvier 2027, 19 h 05 à Paris ; ce foyer n'a aucun menu.
  const NOW = new Date("2027-01-07T18:05:00Z");
  const sent: { userId: string; payload: Payload }[] = [];
  const run = () => {
    const deps = createNotifyDeps("http://localhost");
    return runNotifications(
      {
        ...deps,
        sendEmail: (to, payload, userId) => {
          sent.push({ userId, payload });
          return deps.sendEmail(to, payload, userId);
        },
      },
      NOW,
    );
  };

  beforeAll(async () => {
    const notifications = JSON.stringify({ email: true, consentAt: "2027-01-01T10:00:00Z" });
    await testDb.admin(async (db) => {
      await db.insertInto("auth.users").values({ id: OTHER, email: "autre@test.local" }).execute();
      for (const user_id of [USER, OTHER]) {
        await db.insertInto("memberships").values({ household_id: HOUSEHOLD, user_id }).execute();
        await db
          .insertInto("user_settings")
          .values({ user_id, notifications })
          .onConflict((oc) => oc.column("user_id").doUpdateSet({ notifications }))
          .execute();
      }
      await db.deleteFrom("school_items").execute();
      await db
        .insertInto("school_items")
        .values({
          household_id: HOUSEHOLD,
          member_id: CHILD,
          paper_id: HOUSEHOLD,
          kind: "sign",
          label: "autorisation piscine",
          date: "2027-01-08",
          done_at: "2027-01-07T10:00:00Z",
        })
        .execute();
    });
  });

  it("n'envoie rien à personne quand un parent a tout coché avant 19 h", async () => {
    expect((await run()).sent).toBe(0);
    expect(await testDb.rows("notification_log")).toHaveLength(0);
  });

  it("n'envoie rien quand le drapeau est coupé (AC-17)", async () => {
    await testDb.admin((db) => db.updateTable("school_items").set({ done_at: null }).execute());
    flags.schoolPapers = false;
    expect(await run()).toMatchObject({ due: 0, sent: 0 });
    flags.schoolPapers = true;
    expect(await testDb.rows("notification_log")).toHaveLength(0);
  });

  it("envoie un message à chaque compte, et le journal ne garde ni prénom ni objet", async () => {
    expect((await run()).sent).toBe(2);
    expect(sent.map((s) => s.userId).sort()).toEqual([USER, OTHER].sort());
    expect(sent[0]!.payload).toEqual({
      kind: "school",
      title: "Demain à l'école",
      body: "Léo\u00a0: autorisation piscine à rendre.",
      url: "/semaine/ecole",
      day: "2027-01-07",
    });
    // L'e-mail garde le texte dans le corps, jamais dans l'objet.
    expect(mails[0]!.subject).toBe("Demain à l'école");
    expect(mails[0]!.text).toContain("autorisation piscine à rendre");
    const log = await testDb.rows("notification_log");
    expect(log).toHaveLength(2);
    expect(JSON.stringify(log)).not.toMatch(/Léo|piscine/);
    // Un deuxième passage du planificateur ne renvoie rien.
    expect((await run()).sent).toBe(0);
  });
});

describe("effacement (AC-11)", () => {
  it("efface la ligne et son article au 31e jour après sa date, pas au 30e", async () => {
    await testDb.admin(async (db) => {
      await db.deleteFrom("school_items").execute();
      await db.deleteFrom("shopping_items").execute();
    });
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
    await testDb.admin(async (db) => {
      const { id } = await db.selectFrom("school_items").select("id").executeTakeFirstOrThrow();
      const article = { household_id: HOUSEHOLD, source: "manual" as const, aisle: "divers" };
      await db
        .insertInto("shopping_items")
        .values([
          { ...article, id, label: "maillot" },
          { ...article, label: "pain" },
        ])
        .execute();
    });
    // 7 février 2027 : 30 jours après le 8 janvier.
    expect(await testDb.admin((db) => purgeSchoolItems(db, new Date("2027-02-07T12:00:00Z")))).toBe(0);
    expect(await testDb.admin((db) => purgeSchoolItems(db, new Date("2027-02-08T12:00:00Z")))).toBe(1);
    expect(await testDb.rows("school_items")).toHaveLength(0);
    expect((await testDb.rows("shopping_items")).map((a) => (a as { label: string }).label)).toEqual([
      "pain",
    ]);
  });
});
