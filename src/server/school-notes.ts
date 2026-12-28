import "server-only";
import { addDays, todayIn } from "@/lib/dates";
import type { Db } from "@/server/db";

/** Mots de l'école (spec-papiers-ecole.md §5) : lecture des lignes et purge. */

/** Une ligne s'efface 30 jours après sa date (§5.3), pour tous les foyers, même fonction coupée. */
export async function purgeSchoolItems(db: Db, now: Date): Promise<number> {
  const result = await db
    .deleteFrom("school_items")
    .where("date", "<", addDays(todayIn("Europe/Paris", now), -30))
    .executeTakeFirst();
  return Number(result.numDeletedRows);
}
