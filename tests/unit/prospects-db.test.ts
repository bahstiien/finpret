import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb, type TestDb } from "./pglite-db";

let testDb: TestDb;

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  withAdmin: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));

import { prospectSchema, upsertProspect } from "@/server/prospects";

const lead = (email: string) =>
  testDb.admin((db) => db.selectFrom("association_leads").selectAll().where("email", "=", email).execute());

beforeAll(async () => {
  testDb = await createTestDb();
});
afterAll(() => testDb.close());

describe("upsertProspect", () => {
  it("crée un prospect « à contacter », sans consentement de formulaire", async () => {
    const r = await upsertProspect({ email: "APE.Tilleuls@Exemple.fr", association: "APE des Tilleuls" });
    expect(r).toMatchObject({ created: true, stage: "to_contact" });
    const [row] = await lead("ape.tilleuls@exemple.fr");
    expect(row).toMatchObject({ source: "outreach", consent: false, contacted_at: null });
  });

  it("est idempotent par adresse, complète les champs et n'avance que vers l'avant", async () => {
    await upsertProspect({
      email: "ape.tilleuls@exemple.fr",
      association: "APE des Tilleuls",
      stage: "contacted",
      city: "Élancourt",
    });
    await upsertProspect({
      email: "ape.tilleuls@exemple.fr",
      association: "APE des Tilleuls",
      stage: "to_contact",
      families: 220,
    });
    const rows = await lead("ape.tilleuls@exemple.fr");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ stage: "contacted", city: "Élancourt", families_estimate: 220 });
    expect(rows[0]?.contacted_at).not.toBeNull();
  });

  it("« perdue » est définitive", async () => {
    await upsertProspect({ email: "stop@exemple.fr", association: "APE Stop", stage: "lost" });
    const r = await upsertProspect({ email: "stop@exemple.fr", association: "APE Stop", stage: "contacted" });
    expect(r).toMatchObject({ created: false, stage: "lost" });
  });
});

describe("prospectSchema", () => {
  it("refuse une adresse invalide et une étape inconnue", () => {
    expect(prospectSchema.safeParse({ email: "x", association: "A" }).success).toBe(false);
    expect(prospectSchema.safeParse({ email: "a@b.fr", association: "A", stage: "gagne" }).success).toBe(
      false,
    );
  });
});
