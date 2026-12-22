import "server-only";
import { sql } from "kysely";
import type { Db } from "./db";

/**
 * L'essai se compte à partir du lundi du premier menu, pas de la création du foyer : 14 jours (30 avec le code d'une
 * association), jusqu'au dimanche soir à l'heure du foyer. Ne raccourcit jamais un essai et ne dépend que de la
 * première semaine : générer d'autres menus ne le prolonge pas. `db` : clé de service (`withAdmin`).
 */
export async function startTrial(db: Db, householdId: string): Promise<void> {
  await sql`
    update public.subscriptions s
    set trial_ends_at = greatest(s.trial_ends_at,
          ((w.start + case when h.association_id is null then 14 else 30 end)::timestamp at time zone h.timezone)
            - interval '1 minute'),
        updated_at = now()
    from public.households h,
      (select min(start_date) as start from public.weeks where household_id = ${householdId}) w
    where h.id = ${householdId} and s.household_id = h.id and s.plan = 'trial' and w.start is not null
  `.execute(db);
}
