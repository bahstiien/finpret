import "server-only";
import { CATCH_UP_DAYS, type FeedbackKey, feedbackDue, NO_SESSION_LATE_DAYS } from "@/engine/feedback-emails";
import { todayIn } from "@/lib/dates";
import { notificationsSchema } from "@/lib/settings";
import { json, withAdmin } from "@/server/db";
import { sendFeedbackEmail } from "@/server/emails";

/**
 * E-mails de collecte d'avis (docs/EMAILS_AVIS.md), appelés par le planificateur toutes les 15 minutes. La règle
 * d'envoi est dans `feedbackDue` (moteur pur) ; ici : candidats, réservation idempotente dans `notification_log`
 * (une clé au plus par compte, un message par jour), envoi si le compte accepte les e-mails (`marketingEmails`).
 */

const DAY_MS = 86_400_000;
/** Marge d'un jour au-delà de la fenêtre la plus longue (inscription + 30 jours + rattrapage), pour les fuseaux. */
const LOOKBACK_DAYS = NO_SESSION_LATE_DAYS + CATCH_UP_DAYS + 1;

const iso = (d: string | Date) => new Date(d).toISOString();

export async function runFeedbackEmails(now = new Date()): Promise<{ considered: number; sent: number }> {
  const summary = { considered: 0, sent: 0 };
  const since = new Date(now.getTime() - LOOKBACK_DAYS * DAY_MS).toISOString();

  // Candidats : comptes récents (pas encore de session) et membres d'un foyer qui vient de finir une session.
  const users = await withAdmin((db) =>
    db
      .selectFrom("auth.users")
      .select(["id", "name", "created_at"])
      .where((eb) =>
        eb.or([
          eb("created_at", ">=", since),
          eb(
            "id",
            "in",
            eb
              .selectFrom("memberships")
              .innerJoin("events", "events.household_id", "memberships.household_id")
              .select("memberships.user_id")
              .where("events.name", "=", "session_done")
              .where("events.created_at", ">=", since),
          ),
        ]),
      )
      .execute(),
  );

  for (const user of users) {
    const data = await withAdmin(async (db) => {
      const households = await db
        .selectFrom("memberships")
        .innerJoin("households", "households.id", "memberships.household_id")
        .select(["households.id", "households.timezone"])
        .where("memberships.user_id", "=", user.id)
        .execute();
      const ids = households.map((h) => h.id);
      const events = ids.length
        ? await db
            .selectFrom("events")
            .select(["name", "created_at"])
            .where("household_id", "in", ids)
            .where("name", "in", ["session_started", "session_done"])
            .execute()
        : [];
      const log = await db
        .selectFrom("notification_log")
        .select("payload")
        .where("user_id", "=", user.id)
        .where("kind", "=", "feedback")
        .execute();
      const prefs = await db
        .selectFrom("user_settings")
        .select("notifications")
        .where("user_id", "=", user.id)
        .executeTakeFirst();
      return { tz: households[0]?.timezone ?? "Europe/Paris", events, log, prefs };
    });

    if (!notificationsSchema.parse(data.prefs?.notifications ?? {}).marketingEmails) continue;
    summary.considered++;
    const key = feedbackDue({
      now,
      tz: data.tz,
      signupAt: iso(user.created_at),
      sessionStarted: data.events.some((e) => e.name === "session_started"),
      sessionsDone: data.events.filter((e) => e.name === "session_done").map((e) => iso(e.created_at)),
      sent: new Set(
        data.log
          .map((r) => (r.payload as { key?: FeedbackKey } | null)?.key)
          .filter((k) => !!k) as FeedbackKey[],
      ),
    });
    if (!key) continue;

    // (compte, type, jour) et (compte, clé) sont uniques : `on conflict do nothing` couvre les deux.
    const claimed = await withAdmin((db) =>
      db
        .insertInto("notification_log")
        .values({ user_id: user.id, kind: "feedback", day: todayIn(data.tz, now), payload: json({ key }) })
        .onConflict((oc) => oc.doNothing())
        .returning("id")
        .executeTakeFirst(),
    );
    if (!claimed) continue;

    const to = await withAdmin((db) =>
      db.selectFrom("auth.users").select("email").where("id", "=", user.id).executeTakeFirst(),
    );
    if (to?.email && (await sendFeedbackEmail(to.email, user.id, key, user.name?.split(" ")[0] ?? "")).ok) {
      summary.sent++;
    }
  }
  return summary;
}
