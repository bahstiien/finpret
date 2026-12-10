import "server-only";
import { z } from "zod";
import { LEAD_FLOW, LEAD_STAGES } from "@/lib/admin-board";
import { withAdmin } from "@/server/db";

/** Ce que l'agent peut envoyer : le strict nécessaire (cf. règles de conformité du prompt de prospection). */
export const prospectSchema = z.object({
  email: z.email().max(254),
  association: z.string().trim().min(1).max(160),
  school: z.string().trim().min(1).max(160).optional(),
  city: z.string().trim().min(1).max(120).optional(),
  families: z.number().int().min(0).max(100000).optional(),
  stage: z.enum(LEAD_STAGES).optional(),
  note: z.string().trim().max(2000).optional(),
});
export type ProspectInput = z.infer<typeof prospectSchema>;

/**
 * Crée ou met à jour le prospect de cette adresse (comparée sans casse, formulaire ou agent).
 * L'étape n'avance que vers l'avant ; « perdue » est définitive (un « stop » reçu ne se rouvre pas).
 * shortcut: lecture puis écriture sans index unique, un seul agent écrit à la fois ; à revoir s'il y en a plusieurs.
 */
export async function upsertProspect(input: ProspectInput) {
  const email = input.email.trim().toLowerCase();
  const now = new Date().toISOString();
  return withAdmin(async (db) => {
    const found = await db
      .selectFrom("association_leads")
      .select(["id", "stage", "contacted_at"])
      .where((eb) => eb(eb.fn("lower", ["email"]), "=", email))
      .orderBy("created_at")
      .executeTakeFirst();

    const advance =
      input.stage &&
      found?.stage !== "lost" &&
      (input.stage === "lost" ||
        !found ||
        LEAD_FLOW.indexOf(input.stage) > LEAD_FLOW.indexOf(found.stage as never))
        ? input.stage
        : undefined;
    const stage = advance ?? found?.stage ?? "to_contact";

    if (!found) {
      const row = await db
        .insertInto("association_leads")
        .values({
          name: input.association,
          email,
          association_name: input.association,
          school: input.school ?? null,
          city: input.city ?? null,
          families_estimate: input.families ?? null,
          note: input.note || null,
          consent: false,
          source: "outreach",
          stage,
          stage_changed_at: stage === "to_contact" ? null : now,
          contacted_at: stage === "to_contact" ? null : now,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      return { id: row.id, created: true, stage };
    }

    const changes = {
      ...(input.school && { school: input.school }),
      ...(input.city && { city: input.city }),
      ...(input.families !== undefined && { families_estimate: input.families }),
      ...(input.note !== undefined && { note: input.note || null }),
      ...(advance && { stage: advance, stage_changed_at: now }),
      ...(advance && advance !== "to_contact" && !found.contacted_at && { contacted_at: now }),
    };
    if (Object.keys(changes).length)
      await db.updateTable("association_leads").set(changes).where("id", "=", found.id).execute();
    return { id: found.id, created: false, stage };
  });
}
