import "server-only";
import type { SchoolItem } from "@/engine/school-notes";
import { addDays, todayIn } from "@/lib/dates";
import type { Db } from "@/server/db";

/** Mots de l'école (spec-papiers-ecole.md §5) : lecture des lignes et purge. */

/** Lignes des enfants non archivés, entre deux dates comprises si elles sont données. */
export async function loadSchoolItems(
  db: Db,
  householdId: string,
  range?: { from: string; to: string },
): Promise<SchoolItem[]> {
  let query = db
    .selectFrom("school_items as s")
    .innerJoin("members as m", "m.id", "s.member_id")
    .where("s.household_id", "=", householdId)
    .where("m.archived", "=", false)
    .select([
      "s.id",
      "s.paper_id as paperId",
      "s.member_id as memberId",
      "s.kind",
      "s.label",
      "s.date",
      "s.time",
      "s.done_at as doneAt",
    ]);
  if (range) query = query.where("s.date", ">=", range.from).where("s.date", "<=", range.to);
  return query.orderBy("s.date").execute();
}

/** Une ligne s'efface 30 jours après sa date (§5.3), pour tous les foyers, même fonction coupée. */
export async function purgeSchoolItems(db: Db, now: Date): Promise<number> {
  const result = await db
    .deleteFrom("school_items")
    .where("date", "<", addDays(todayIn("Europe/Paris", now), -30))
    .executeTakeFirst();
  return Number(result.numDeletedRows);
}
