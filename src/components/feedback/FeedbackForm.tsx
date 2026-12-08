"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormMessage, TextArea } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { type Answers, type Question, TEXT_MAX } from "@/lib/feedback-form";
import { type FeedbackState, submitFeedback } from "@/server/actions/feedback";

const optionRow = "row cursor-pointer border-[length:var(--bw)] border-line px-3";

/** Questions d'un formulaire d'avis ; une réponse déjà envoyée pré-remplit les champs (un nouvel envoi la remplace). */
export function FeedbackForm({
  feedbackKey,
  userId,
  token,
  questions,
  initial,
}: {
  feedbackKey: string;
  userId: string;
  token: string;
  questions: Question[];
  initial: Answers | null;
}) {
  const [state, action, pending] = useActionState<FeedbackState, FormData>(submitFeedback, {
    status: "idle",
  });

  if (state.status === "sent") {
    return (
      <Card tone="green">
        <div role="status" className="flex flex-col items-start gap-4">
          <span className="nb-sm grid size-14 place-items-center bg-surface text-ink" aria-hidden="true">
            <Icon name="check" className="ic-lg" />
          </span>
          <h2 className="t-2">Merci, c’est bien reçu</h2>
          <p className="t-body">Je lis toutes les réponses moi-même. Bastien, de Fin Prêt</p>
          <Link href="/semaine" className="btn btn--primary">
            Retour à l’appli
            <Icon name="arrowRight" className="size-5" />
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <form action={action} className="flex flex-col gap-7">
        <input type="hidden" name="key" value={feedbackKey} />
        <input type="hidden" name="u" value={userId} />
        <input type="hidden" name="t" value={token} />
        {initial && (
          <FormMessage tone="success">
            Tu as déjà répondu : tu peux modifier tes réponses et renvoyer.
          </FormMessage>
        )}
        {questions.map((q, i) => (
          <Field key={q.id} q={q} n={i + 1} value={initial?.[q.id]} />
        ))}
        {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
        <Button type="submit" busy={pending} className="self-start">
          Envoyer mes réponses
        </Button>
      </form>
    </Card>
  );
}

function Field({ q, n, value }: { q: Question; n: number; value: Answers[string] | undefined }) {
  const required = "required" in q && q.required;
  const legend = (
    <legend className="t-ui mb-3 font-bold">
      {n}. {q.label}
      {required && <span aria-hidden="true"> *</span>}
    </legend>
  );

  if (q.type === "text")
    return (
      <TextArea
        id={`avis-${q.id}`}
        name={q.id}
        label={`${n}. ${q.label}`}
        placeholder={q.placeholder}
        maxLength={TEXT_MAX}
        rows={3}
        defaultValue={typeof value === "string" ? value : undefined}
      />
    );

  if (q.type === "scale")
    return (
      <fieldset>
        {legend}
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 11 }, (_, k) => (
            <label
              key={k}
              className="flex cursor-pointer flex-col items-center gap-1 border-[length:var(--bw)] border-line px-2 py-1"
            >
              <span className="mono t-ui">{k}</span>
              <input
                type="radio"
                name={q.id}
                value={k}
                required={required}
                defaultChecked={value === k}
                className="size-5 accent-ink"
              />
            </label>
          ))}
        </div>
        <p className="t-small muted mt-2 flex justify-between gap-4">
          <span>0 : {q.minLabel}</span>
          <span>10 : {q.maxLabel}</span>
        </p>
      </fieldset>
    );

  const options =
    q.type === "yesno"
      ? [
          { v: "oui", label: "Oui" },
          { v: "non", label: "Non" },
        ]
      : q.options;
  const multi = q.type === "multi";
  return (
    <fieldset>
      {legend}
      {multi && <p className="t-small muted -mt-2 mb-3">Plusieurs réponses possibles.</p>}
      <div className="flex flex-col gap-2">
        {options.map((o) => (
          <label key={o.v} className={optionRow}>
            <input
              type={multi ? "checkbox" : "radio"}
              name={q.id}
              value={o.v}
              required={required}
              defaultChecked={Array.isArray(value) ? value.includes(o.v) : value === o.v}
              className="size-5 accent-ink"
            />
            <span className="row-main t-ui">{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
