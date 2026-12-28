import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { todayIn, addDays } from "@/lib/dates";
import { deleteItemsAction, saveItemsAction, setDoneAction } from "@/server/actions/school-notes";
import { purgeSchoolItems } from "@/server/school-notes";
import { createTestDb, type TestDb } from "./pglite-db";

/** Mots de l'école, sur une vraie base (spec-papiers-ecole.md §13 « Serveur »). */

let testDb: TestDb;
const HOUSEHOLD = "00000000-0000-4000-8000-0000000000a1";
const CHILD = "00000000-0000-4000-8000-0000000000c1";
const ADULT = "00000000-0000-4000-8000-0000000000c2";
const USER = "00000000-0000-4000-8000-0000000000b1";

const { flags, events } = vi.hoisted(() => ({ flags: { schoolPapers: true }, events: [] as unknown[] }));
vi.mock("@/lib/features", () => ({ FEATURES: flags }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/server/events", () => ({ trackEvent: async (...e: unknown[]) => void events.push(e) }));
vi.mock("@/server/session", () => ({
  requireHousehold: async () => ({ user: { id: USER }, household: { id: HOUSEHOLD, role: "admin" } }),
  withSession: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));
vi.mock("@/server/household-context", () => ({
  loadHouseholdContext: async () => ({
    timezone: "Europe/Paris",
    members: [
      { id: CHILD, name: "Léo", kind: "child", archived: false },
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
});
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

describe("effacement (AC-11)", () => {
  it("efface la ligne au 31e jour après sa date, pas au 30e", async () => {
    await testDb.admin((db) => db.deleteFrom("school_items").execute());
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
