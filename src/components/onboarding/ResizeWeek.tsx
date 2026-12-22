"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { fr } from "@/i18n/fr";
import { resizeFirstWeek } from "@/server/actions/onboarding";

const t = fr.onboarding.flow.recap.resize;

/** Première semaine : passer à une session courte (2 plats), ou revenir à la semaine complète. */
export function ResizeWeek({ start, short, recipe }: { start: string; short: boolean; recipe?: string }) {
  return (
    <form
      action={resizeFirstWeek}
      className="nb-sm tone-session flex flex-col gap-3 p-4"
      data-testid="resize-week"
    >
      <input type="hidden" name="start" value={start} />
      {!short && <input type="hidden" name="courte" value="1" />}
      {recipe && <input type="hidden" name="recette" value={recipe} />}
      <p className="t-ui m-0">{short ? t.fullTitle : t.shortTitle}</p>
      <p className="t-small m-0">{short ? t.fullLead : t.shortLead}</p>
      <Submit label={short ? t.fullCta : t.shortCta} />
    </form>
  );
}

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <div>
      <Button type="submit" variant="outline" size="sm" busy={pending}>
        {label}
      </Button>
    </div>
  );
}
