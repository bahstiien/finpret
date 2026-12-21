import Link from "next/link";
import { trialLastDay } from "@/engine/trial";
import { fr } from "@/i18n/fr";
import { formatLong } from "@/lib/dates";
import { loadOffer } from "@/server/entitlements-load";

const t = fr.subscription;

/** Rappel discret de l'essai en cours et de sa date de fin ; rien pour un abonné ou une offre gratuite. */
export async function TrialLine({ householdId, timezone }: { householdId: string; timezone: string }) {
  const last = trialLastDay(await loadOffer(householdId), timezone);
  if (!last) return null;
  return (
    <p className="t-small muted m-0" data-testid="trial-line">
      {t.trialLine(formatLong(last))}{" "}
      <Link href="/settings/subscription" className="lnk">
        {t.trialLineCta}
      </Link>
    </p>
  );
}
