"use server";

import { FEEDBACK_FORMS, parseAnswers } from "@/lib/feedback-form";
import { json, withAdmin } from "@/server/db";
import { isFeedbackLink } from "@/server/emails";

export type FeedbackState = { status: "idle" } | { status: "error"; message: string } | { status: "sent" };

/**
 * Formulaire d'avis ouvert depuis l'e-mail (docs/EMAILS_AVIS.md) : le lien signé tient lieu de connexion. Une réponse
 * par compte et par e-mail ; un nouvel envoi la remplace.
 */
export async function submitFeedback(_prev: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const key = String(formData.get("key") ?? "");
  const userId = String(formData.get("u") ?? "");
  if (!isFeedbackLink(key, userId, String(formData.get("t") ?? "")))
    return {
      status: "error",
      message: "Ce lien n'est plus valable. Réponds directement à l'e-mail, on lit tout.",
    };

  const parsed = parseAnswers(FEEDBACK_FORMS[key].questions, (name) => formData.getAll(name).map(String));
  if (!parsed.ok)
    return { status: "error", message: "Réponds au moins aux questions marquées d'une étoile." };

  const answers = json(parsed.answers);
  try {
    await withAdmin((db) =>
      db
        .insertInto("feedback_answers")
        .values({ user_id: userId, key, answers })
        .onConflict((oc) =>
          oc.columns(["user_id", "key"]).doUpdateSet({ answers, updated_at: new Date().toISOString() }),
        )
        .execute(),
    );
  } catch (error) {
    console.error("[avis] enregistrement impossible", error);
    return { status: "error", message: "L'envoi n'a pas marché. Réessaie dans un instant." };
  }
  return { status: "sent" };
}
