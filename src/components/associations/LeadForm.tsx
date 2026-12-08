"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { FormMessage, TextField } from "@/components/ui/Field";
import { associationsFr } from "@/i18n/associations";
import { type LeadState, submitLead } from "@/server/actions/public";

const t = associationsFr.lead;

/** Demande de présentation par e-mail. Le champ « website » est un piège à robots : invisible, jamais rempli par un humain. */
export function LeadForm() {
  const [state, action, pending] = useActionState<LeadState, FormData>(submitLead, {});
  if (state.ok) return <FormMessage tone="success">{t.sent}</FormMessage>;
  return (
    <form action={action} className="card flex flex-col gap-4 min-[900px]:p-8" id="presentation">
      <h3 className="t-2">{t.title}</h3>
      <p className="muted t-small">{t.intro}</p>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Ne pas remplir
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <TextField id="lead-email" name="email" type="email" label={t.email} required autoComplete="email" />
      <TextField id="lead-asso" name="association" label={t.association} required maxLength={160} />
      <label className="flex items-start gap-3">
        <input type="checkbox" name="consent" required className="cb mt-1" />
        <span className="t-small">{t.consent}</span>
      </label>
      {state.error && <FormMessage tone="error">{state.error}</FormMessage>}
      <Button type="submit" busy={pending} className="self-start">
        {t.submit}
      </Button>
    </form>
  );
}
