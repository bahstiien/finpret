import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { PageHeader } from "@/components/ui/Layout";
import { type Answers, FEEDBACK_FORMS } from "@/lib/feedback-form";
import { withAdmin } from "@/server/db";
import { isFeedbackLink } from "@/server/emails";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ton avis", robots: { index: false, follow: false } };

/** Formulaire d'avis ouvert depuis un e-mail (lien signé, sans connexion). Une réponse déjà envoyée est pré-remplie. */
export default async function FeedbackPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ u?: string; t?: string }>;
}) {
  const { key } = await params;
  const { u = "", t = "" } = await searchParams;
  if (!isFeedbackLink(key, u, t)) notFound();

  const [user, previous] = await withAdmin((db) =>
    Promise.all([
      db.selectFrom("auth.users").select("name").where("id", "=", u).executeTakeFirst(),
      db
        .selectFrom("feedback_answers")
        .select("answers")
        .where("user_id", "=", u)
        .where("key", "=", key)
        .executeTakeFirst(),
    ]),
  );
  if (!user) notFound();
  const form = FEEDBACK_FORMS[key];
  const firstName = user.name?.split(" ")[0];

  return (
    <AuthShell aside="Une question ?" asideHref="/contact" asideLabel="Nous écrire">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <PageHeader eyebrow={firstName ? `Ton avis, ${firstName}` : "Ton avis"} title={form.title} />
        <p className="t-body text-lg">{form.lead}</p>
        <FeedbackForm
          feedbackKey={key}
          userId={u}
          token={t}
          questions={form.questions}
          initial={(previous?.answers as Answers | undefined) ?? null}
        />
      </div>
    </AuthShell>
  );
}
