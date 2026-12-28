"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ITEM_KINDS } from "@/engine/school-notes";
import { fr } from "@/i18n/fr";
import { addDays, todayIn } from "@/lib/dates";
import { FEATURES } from "@/lib/features";
import type { ActionResult } from "@/server/errors";
import { trackEvent } from "@/server/events";
import { loadHouseholdContext } from "@/server/household-context";
import { allow } from "@/server/rate-limit";
import { requireHousehold, withSession } from "@/server/session";

/**
 * Mots de l'école (spec-papiers-ecole.md §9.2). Données d'enfants : le texte saisi va dans `school_items` et nulle
 * part ailleurs (ni journal, ni événement).
 */

const t = fr.school;

const item = z.object({
  kind: z.enum(ITEM_KINDS),
  label: z.string().trim().min(1).max(120),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  dates: z.array(z.iso.date()).min(1).max(60),
  done: z.boolean().optional(),
});
const save = z.object({
  paperId: z.uuid(),
  memberIds: z.array(z.uuid()).min(1).max(10),
  items: z.array(item).min(1).max(15),
  /** Dates d'une répétition décochées avant d'enregistrer (mesure). */
  unchecked: z.number().int().min(0).max(60).optional(),
  /** « Annuler » après une suppression : les mêmes lignes reviennent, même passées, sans nouvel événement. */
  restore: z.boolean().optional(),
});
const ids = z.array(z.uuid()).min(1).max(600);

/** Foyer et compte, si la fonction est ouverte et le compte peut modifier. */
async function editor() {
  if (!FEATURES.schoolPapers) return null;
  const { user, household } = await requireHousehold("/semaine/ecole");
  return household.role === "viewer" ? null : { user, household };
}

function refresh() {
  revalidatePath("/semaine");
  revalidatePath("/semaine/ecole");
}

export async function saveItemsAction(
  input: z.input<typeof save>,
): Promise<ActionResult<{ saved: number; already: number; message: string }>> {
  const who = await editor();
  if (!who) return { ok: false, error: fr.errors.forbidden };
  const parsed = save.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const { paperId, memberIds, items, unchecked = 0, restore = false } = parsed.data;
  const { user, household } = who;

  const ctx = await loadHouseholdContext(household.id);
  const children = new Set(ctx.members.filter((m) => m.kind === "child" && !m.archived).map((m) => m.id));
  const today = todayIn(ctx.timezone);
  // Ce qu'on vient de supprimer peut être passé : 30 jours, la durée de garde.
  const from = restore ? addDays(today, -30) : today;
  const to = addDays(today, 365);
  if (
    !memberIds.every((id) => children.has(id)) ||
    items.some((i) => i.dates.some((d) => d < from || d > to))
  )
    return { ok: false, error: fr.errors.generic };
  if (!allow(`school-save:${household.id}`, 60, 3_600_000)) return { ok: false, error: t.tooMany };

  const now = new Date().toISOString();
  const rows = items.flatMap((i) =>
    memberIds.flatMap((memberId) =>
      [...new Set(i.dates)].map((date) => ({
        household_id: household.id,
        member_id: memberId,
        paper_id: paperId,
        kind: i.kind,
        label: i.label,
        date,
        time: i.kind === "date" ? i.time : null,
        done_at: i.done ? now : null,
        done_by: i.done ? user.id : null,
        created_by: user.id,
      })),
    ),
  );
  let saved: number;
  try {
    const inserted = await withSession((db) =>
      db
        .insertInto("school_items")
        .values(rows)
        .onConflict((oc) => oc.columns(["member_id", "kind", "date", "label"]).doNothing())
        .returning("id")
        .execute(),
    );
    saved = inserted.length;
  } catch (error) {
    // L'erreur Postgres peut reprendre la ligne, texte compris : seul son code est journalisé.
    console.error("mot de l'école non enregistré :", (error as { code?: string }).code);
    return { ok: false, error: fr.errors.generic };
  }
  if (!restore)
    await trackEvent("school_items_saved", {
      userId: user.id,
      householdId: household.id,
      props: { entry: "manual", items: saved, unchecked, edited: 0 },
    });
  refresh();
  const already = rows.length - saved;
  const message = [saved ? t.saved : "", already ? t.already(already) : ""].filter(Boolean).join(" ");
  return { ok: true, data: { saved, already, message } };
}

export async function setDoneAction(input: { ids: string[]; done: boolean }): Promise<ActionResult> {
  const who = await editor();
  if (!who) return { ok: false, error: fr.errors.forbidden };
  const parsed = z.object({ ids, done: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const { done } = parsed.data;
  const changed = await withSession((db) =>
    db
      .updateTable("school_items")
      .set({ done_at: done ? new Date().toISOString() : null, done_by: done ? who.user.id : null })
      .where("household_id", "=", who.household.id)
      .where("id", "in", parsed.data.ids)
      // Cocher deux fois (deux parents) ne change rien.
      .where("done_at", done ? "is" : "is not", null)
      .returning("kind")
      .execute(),
  );
  if (done && changed[0])
    await trackEvent("school_item_done", {
      userId: who.user.id,
      householdId: who.household.id,
      props: { kind: changed[0].kind },
    });
  refresh();
  return { ok: true, data: undefined };
}

export async function deleteItemsAction(input: { ids: string[] }): Promise<ActionResult> {
  const who = await editor();
  if (!who) return { ok: false, error: fr.errors.forbidden };
  const parsed = z.object({ ids }).safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  await withSession((db) =>
    db
      .deleteFrom("school_items")
      .where("household_id", "=", who.household.id)
      .where("id", "in", parsed.data.ids)
      .execute(),
  );
  refresh();
  return { ok: true, data: undefined };
}
