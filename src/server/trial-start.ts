import "server-only";
import { sql } from "kysely";
import { withAdmin } from "@/server/db";

/**
 * Fait compter les 14 jours d'essai depuis la première session prévue. Une seule fois par foyer (`trial_starts_on`) et
 * sans jamais raccourcir (association à 30 jours, geste du support). Fin à 20 h, heure du foyer : après le rappel de
 * 10 h, et assez tôt pour que Stripe prélève (environ 1 h plus tard) à la date annoncée.
 */
export async function startTrialAtFirstSession(householdId: string, sessionDate: string): Promise<void> {
  await withAdmin((db) =>
    db
      .updateTable("subscriptions")
      .set({
        trial_starts_on: sessionDate,
        trial_ends_at: sql<string>`greatest(trial_ends_at, (${sessionDate}::date + 14 + time '20:00') at time zone (
          select h.timezone from public.households h where h.id = subscriptions.household_id))`,
        updated_at: new Date().toISOString(),
      })
      .where("household_id", "=", householdId)
      .where("plan", "=", "trial")
      .where("trial_starts_on", "is", null)
      .execute(),
  );
}
