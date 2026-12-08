import "server-only";
import { sql } from "kysely";
import type { FeedbackKey } from "@/engine/feedback-emails";
import type { Answers } from "@/lib/feedback-form";
import { withAdmin } from "@/server/db";

export type FeedbackRow = {
  key: FeedbackKey;
  answers: Answers;
  updatedAt: string;
  email: string | null;
  name: string | null;
};

/**
 * Données de /admin/avis : e-mails d'avis envoyés (notification_log) et toutes les réponses aux formulaires.
 * shortcut: tout l'historique est chargé, à paginer ou filtrer par période au-delà de quelques milliers de réponses.
 */
export async function feedbackData() {
  return withAdmin(async (db) => {
    const sent = await db
      .selectFrom("notification_log")
      .select([sql<string>`payload->>'key'`.as("key"), db.fn.countAll<string>().as("n")])
      .where("kind", "=", "feedback")
      .groupBy(sql`payload->>'key'`)
      .execute();
    const rows = await db
      .selectFrom("feedback_answers")
      .innerJoin("auth.users", "auth.users.id", "feedback_answers.user_id")
      .select([
        "feedback_answers.key",
        "feedback_answers.answers",
        "feedback_answers.updated_at",
        "auth.users.email",
        "auth.users.name",
      ])
      .orderBy("feedback_answers.updated_at", "desc")
      .execute();
    return {
      sent: Object.fromEntries(sent.map((s) => [s.key, Number(s.n)])) as Partial<Record<FeedbackKey, number>>,
      rows: rows.map((r): FeedbackRow => ({
        key: r.key as FeedbackKey,
        answers: r.answers as Answers,
        updatedAt: new Date(r.updated_at).toISOString(),
        email: r.email,
        name: r.name,
      })),
    };
  });
}
