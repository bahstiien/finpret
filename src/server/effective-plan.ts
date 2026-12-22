import { sql } from "kysely";
import { FEATURES } from "@/lib/features";
import type { AdminPlan } from "@/lib/admin-board";

/**
 * Offre affichée au back-office (table `subscriptions` en alias `s`) : la colonne `plan` reste à `trial` après
 * l'échéance, l'essai y devient `expired`. Même règle que `tierOf` : sans paiement ouvert, un essai ne se périme pas.
 */
export const effectivePlan = FEATURES.onlinePayment
  ? sql<AdminPlan>`case when s.plan = 'trial' and coalesce(s.trial_ends_at <= now(), true) then 'expired' else s.plan end`
  : sql<AdminPlan>`s.plan`;
