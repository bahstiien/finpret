import Link from "next/link";
import { notFound } from "next/navigation";
import { BarList, Kpi } from "@/components/admin/Charts";
import { Card } from "@/components/ui/Card";
import { PageHeader, SectionHeader } from "@/components/ui/Layout";
import { FEEDBACK_KEYS, type FeedbackKey } from "@/engine/feedback-emails";
import { formatShort } from "@/lib/dates";
import {
  answerLabel,
  type Answers,
  FEEDBACK_FORMS,
  type QuestionSummary,
  summarizeQuestion,
} from "@/lib/feedback-form";
import { requireAdmin } from "@/server/admin";
import { feedbackData, type FeedbackRow } from "@/server/admin-feedback";

const EMAIL_LABEL: Record<FeedbackKey, string> = {
  no_session: "Sans session (J+3)",
  no_session_30: "Sans session (1 mois)",
  session_1: "Après la 1re session",
  session_10: "Après 10 sessions",
};

const pct = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)} %` : "—");
const fiche = (email: string | null) => (email ? `/admin/fiche?email=${encodeURIComponent(email)}` : null);
const who = (r: FeedbackRow) => r.name || r.email || "Compte supprimé";

/** Avis des comptes : synthèse des formulaires envoyés par les e-mails d'avis, puis détail question par question. */
export default async function AdminFeedbackPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { role } = await requireAdmin();
  if (role !== "owner") notFound();
  const e = (await searchParams).e;
  const current = FEEDBACK_KEYS.find((k) => k === e) ?? null;

  const { sent, rows } = await feedbackData();
  const byKey = (k: FeedbackKey) => rows.filter((r) => r.key === k).map((r) => r.answers);
  const totalSent = FEEDBACK_KEYS.reduce((s, k) => s + (sent[k] ?? 0), 0);
  const nps = summarizeQuestion(
    FEEDBACK_FORMS.session_10.questions.find((q) => q.id === "nps")!,
    byKey("session_10"),
  );
  const toCall = rows.filter((r) => r.answers.appel === "oui" || r.answers.aide === "oui");

  // Réponse la plus fréquente de chaque question à choix : les points clés de la synthèse.
  const highlights = FEEDBACK_KEYS.flatMap((k) =>
    FEEDBACK_FORMS[k].questions.flatMap((q) => {
      const s = summarizeQuestion(q, byKey(k));
      if (s.type !== "counts" || !s.answered || q.type === "yesno") return [];
      const top = [...s.items].sort((a, b) => b.n - a.n)[0]!;
      return [
        {
          key: `${k}-${q.id}`,
          email: EMAIL_LABEL[k],
          question: q.label,
          top: top.label,
          share: pct(top.n, s.answered),
        },
      ];
    }),
  );

  return (
    <>
      <PageHeader
        title="Avis des comptes"
        description="Réponses aux formulaires des e-mails d'avis. Une réponse par compte et par e-mail."
      />

      <nav aria-label="E-mail" className="flex flex-wrap gap-2">
        <Link
          href="/admin/avis"
          aria-current={!current ? "page" : undefined}
          className={`btn btn--sm ${!current ? "btn--dark" : "btn--outline"}`}
        >
          Synthèse
        </Link>
        {FEEDBACK_KEYS.map((k) => (
          <Link
            key={k}
            href={`/admin/avis?e=${k}`}
            aria-current={k === current ? "page" : undefined}
            className={`btn btn--sm ${k === current ? "btn--dark" : "btn--outline"}`}
          >
            {EMAIL_LABEL[k]}
          </Link>
        ))}
      </nav>

      {!current ? (
        <>
          <dl className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
            <Kpi
              label="Réponses"
              value={rows.length}
              hint={`pour ${totalSent} e-mails envoyés`}
              tone="violet"
            />
            <Kpi label="Taux de réponse" value={pct(rows.length, totalSent)} tone="banane" />
            <Kpi
              label="NPS (10 sessions)"
              value={nps.type === "scale" && nps.nps !== null ? nps.nps : "—"}
              hint={
                nps.type === "scale" && nps.avg !== null
                  ? `moyenne ${String(nps.avg).replace(".", ",")} / 10`
                  : "pas encore de note"
              }
              tone="green"
            />
            <Kpi label="À recontacter" value={toCall.length} hint="appel ou aide acceptés" />
          </dl>

          <Card className="!shadow-none">
            <SectionHeader title="Par e-mail" />
            <div className="overflow-x-auto">
              <table className="t-small w-full text-left">
                <thead>
                  <tr>
                    <th className="py-2 pr-4">E-mail</th>
                    <th className="py-2 pr-4 text-right">Envoyés</th>
                    <th className="py-2 pr-4 text-right">Réponses</th>
                    <th className="py-2 text-right">Taux</th>
                  </tr>
                </thead>
                <tbody>
                  {FEEDBACK_KEYS.map((k) => (
                    <tr key={k} className="border-t-[length:var(--bw)] border-line">
                      <td className="py-2 pr-4">
                        <Link href={`/admin/avis?e=${k}`} className="underline">
                          {EMAIL_LABEL[k]}
                        </Link>
                      </td>
                      <td className="mono py-2 pr-4 text-right">{sent[k] ?? 0}</td>
                      <td className="mono py-2 pr-4 text-right">{byKey(k).length}</td>
                      <td className="mono py-2 text-right">{pct(byKey(k).length, sent[k] ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-4 min-[1100px]:grid-cols-2">
            <Card className="!shadow-none">
              <SectionHeader title="Points clés" aside="réponse la plus fréquente" />
              {highlights.length ? (
                <ul className="flex flex-col gap-3">
                  {highlights.map((h) => (
                    <li key={h.key} className="t-small">
                      <span className="muted">
                        {h.email} · {h.question}
                      </span>
                      <br />
                      <b>{h.top}</b> <span className="mono">({h.share})</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted t-small">Aucune réponse pour l’instant.</p>
              )}
            </Card>
            <Card className="!shadow-none">
              <SectionHeader title="À recontacter" aside="appel de 15 min ou aide au démarrage" />
              <PeopleList rows={toCall} empty="Personne pour l'instant." />
            </Card>
          </div>

          <Card className="!shadow-none">
            <SectionHeader title="Dernières réponses" />
            <PeopleList rows={rows.slice(0, 15)} empty="Aucune réponse pour l'instant." withEmail />
          </Card>
        </>
      ) : (
        <EmailDetail k={current} rows={rows.filter((r) => r.key === current)} sent={sent[current] ?? 0} />
      )}
    </>
  );
}

function PeopleList({ rows, empty, withEmail }: { rows: FeedbackRow[]; empty: string; withEmail?: boolean }) {
  if (!rows.length) return <p className="muted t-small">{empty}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => {
        const href = fiche(r.email);
        return (
          <li key={`${r.key}-${r.email}`} className="t-small flex flex-wrap justify-between gap-2">
            <span>
              {href ? (
                <Link href={href} className="underline">
                  {who(r)}
                </Link>
              ) : (
                who(r)
              )}
              {withEmail && <span className="muted"> · {EMAIL_LABEL[r.key]}</span>}
            </span>
            <span className="mono muted">{formatShort(r.updatedAt.slice(0, 10))}</span>
          </li>
        );
      })}
    </ul>
  );
}

function EmailDetail({ k, rows, sent }: { k: FeedbackKey; rows: FeedbackRow[]; sent: number }) {
  const form = FEEDBACK_FORMS[k];
  const answers: Answers[] = rows.map((r) => r.answers);
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-3">
        <Kpi label="E-mails envoyés" value={sent} />
        <Kpi label="Réponses" value={rows.length} tone="violet" />
        <Kpi label="Taux de réponse" value={pct(rows.length, sent)} tone="banane" />
      </dl>

      <section className="flex flex-col gap-4" aria-label="Résumé des questions">
        {form.questions.map((q, i) => (
          <Card key={q.id} className="!shadow-none">
            <SectionHeader title={`${i + 1}. ${q.label}`} />
            <Summary s={summarizeQuestion(q, answers)} />
            {q.type === "text" && (
              <ul className="mt-3 flex flex-col gap-3">
                {rows
                  .filter((r) => typeof r.answers[q.id] === "string")
                  .map((r) => (
                    <li
                      key={r.email ?? r.updatedAt}
                      className="t-small border-l-[length:var(--bw)] border-line pl-3"
                    >
                      « {String(r.answers[q.id])} »<span className="muted"> · {who(r)}</span>
                    </li>
                  ))}
              </ul>
            )}
          </Card>
        ))}
      </section>

      <Card className="!shadow-none">
        <SectionHeader title="Toutes les réponses" />
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="t-small w-full text-left align-top">
              <thead>
                <tr>
                  <th className="py-2 pr-4">Compte</th>
                  {form.questions.map((q, i) => (
                    <th key={q.id} className="py-2 pr-4" title={q.label}>
                      Q{i + 1}
                    </th>
                  ))}
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const href = fiche(r.email);
                  return (
                    <tr key={r.email ?? r.updatedAt} className="border-t-[length:var(--bw)] border-line">
                      <td className="py-2 pr-4">
                        {href ? (
                          <Link href={href} className="underline">
                            {who(r)}
                          </Link>
                        ) : (
                          who(r)
                        )}
                      </td>
                      {form.questions.map((q) => (
                        <td key={q.id} className="max-w-72 py-2 pr-4">
                          {answerLabel(q, r.answers[q.id]) ?? <span className="muted">—</span>}
                        </td>
                      ))}
                      <td className="mono py-2">{formatShort(r.updatedAt.slice(0, 10))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted t-small">Aucune réponse pour l’instant.</p>
        )}
      </Card>
    </>
  );
}

function Summary({ s }: { s: QuestionSummary }) {
  if (s.type === "text") return <p className="t-small muted">{s.answered} réponse(s) écrite(s).</p>;
  if (s.type === "scale")
    return (
      <div className="flex flex-col gap-3">
        <p className="t-small">
          {s.answered} note(s) · moyenne <b className="mono">{s.avg ?? "—"}</b> · NPS{" "}
          <b className="mono">{s.nps ?? "—"}</b>
        </p>
        <BarList
          label="Répartition des notes"
          color="green"
          items={s.dist.map((n, note) => ({ key: String(note), label: `${note} / 10`, n })).reverse()}
        />
      </div>
    );
  return (
    <BarList
      label="Répartition des réponses"
      items={[...s.items]
        .sort((a, b) => b.n - a.n)
        .map((o) => ({ key: o.v, label: o.label, n: o.n, hint: pct(o.n, s.answered) }))}
      empty="Pas encore de réponse."
    />
  );
}
