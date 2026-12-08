import "server-only";
import { lineForInvoice, refundLine } from "@/engine/payouts";
import { sql } from "kysely";
import { type Db, json } from "@/server/db";
import { trackEvent } from "@/server/events";
import { planOfPrice, type StripeConfig } from "@/server/stripe";

/**
 * Traitement des événements Stripe (SPEC_JANVIER §6). Idempotent : l'événement est d'abord inscrit dans
 * `stripe_events` (clé primaire = event.id) ; un doublon est ignoré. Si le traitement échoue, l'inscription
 * est retirée pour que la nouvelle tentative de Stripe soit traitée.
 * Les objets Stripe sont lus de façon tolérante : la forme des factures a changé entre versions de l'API.
 */

export type StripeEventLike = { id: string; type: string; data: { object: unknown } };
type Obj = Record<string, unknown>;

const asObj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number => (typeof v === "number" ? v : 0);
const idOf = (v: unknown): string | null => str(v) ?? str(asObj(v).id);
const iso = (seconds: unknown) =>
  typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null;

export type WebhookResult = "processed" | "duplicate" | "ignored";

export const HANDLED_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.closed",
] as const;

type InvoicePaymentsClient = {
  invoicePayments: {
    list(params: { payment: { type: "payment_intent"; payment_intent: string }; limit: number }): Promise<{
      data: { invoice: string | { id: string } }[];
    }>;
  };
};

/**
 * Facture d'un charge remboursé ou contesté. Stripe a retiré `charge.invoice` (SDK 18+) : elle se retrouve par le
 * paiement (`payment_intent`, présent sur le charge comme sur le litige) dans les paiements de facture.
 */
export async function chargeInvoiceId(
  stripe: InvoicePaymentsClient,
  charge: unknown,
): Promise<string | null> {
  const paymentIntent = idOf(asObj(charge).payment_intent);
  if (!paymentIntent) return null;
  const payments = await stripe.invoicePayments.list({
    payment: { type: "payment_intent", payment_intent: paymentIntent },
    limit: 1,
  });
  return idOf(payments.data[0]?.invoice);
}

/** Prix d'une facture : `lines.data[0].price.id` (ancienne forme) ou `pricing.price_details.price` (récente). */
export function invoicePriceId(invoice: Obj): string | null {
  const line = asObj(
    asObj(asObj(invoice.lines).data instanceof Array ? (asObj(invoice.lines).data as unknown[])[0] : null),
  );
  return idOf(line.price) ?? idOf(asObj(asObj(line.pricing).price_details).price);
}

/** Foyer indiqué par les métadonnées de l'abonnement, selon la forme de la facture. */
function invoiceHint(invoice: Obj): string | null {
  const fromDetails = (d: unknown) => str(asObj(asObj(d).metadata).household_id);
  return fromDetails(invoice.subscription_details) ?? fromDetails(asObj(invoice.parent).subscription_details);
}

async function householdOfCustomer(
  db: Db,
  customerId: string | null,
  hint?: string | null,
): Promise<string | null> {
  if (hint) return hint;
  if (!customerId) return null;
  const data = await db
    .selectFrom("subscriptions")
    .select("household_id")
    .where("stripe_customer_id", "=", customerId)
    .executeTakeFirst();
  return data?.household_id ?? null;
}

export type WebhookHooks = {
  paymentFailed?: (householdId: string) => Promise<void>;
  /** Résiliation programmée (Réglages ou portail) : confirmation sur support durable (L215-1-1). `endsAt` : fin de l'accès payé. */
  cancellationScheduled?: (householdId: string, endsAt: string) => Promise<void>;
};

export async function handleStripeEvent(
  db: Db,
  event: StripeEventLike,
  cfg: StripeConfig,
  hooks: WebhookHooks = {},
): Promise<WebhookResult> {
  if (!(HANDLED_EVENTS as readonly string[]).includes(event.type)) return "ignored";

  const inserted = await db
    .insertInto("stripe_events")
    .values({ id: event.id, type: event.type, payload: json(event) })
    .onConflict((oc) => oc.column("id").doNothing())
    .returning("id")
    .executeTakeFirst();
  if (!inserted) return "duplicate";
  // Point de reprise : une erreur SQL du traitement annule ses écritures sans bloquer la suite de la transaction.
  await sql`savepoint stripe_event`.execute(db);
  try {
    await process(db, event, cfg, hooks);
    await sql`release savepoint stripe_event`.execute(db);
    return "processed";
  } catch (error) {
    await sql`rollback to savepoint stripe_event`.execute(db);
    await db.deleteFrom("stripe_events").where("id", "=", event.id).execute();
    throw error;
  }
}

async function process(db: Db, event: StripeEventLike, cfg: StripeConfig, hooks: WebhookHooks) {
  const obj = asObj(event.data.object);
  switch (event.type) {
    case "checkout.session.completed": {
      const householdId = str(obj.client_reference_id);
      if (!householdId) return;
      await db
        .updateTable("subscriptions")
        .set({
          stripe_customer_id: idOf(obj.customer),
          stripe_subscription_id: idOf(obj.subscription),
          updated_at: new Date().toISOString(),
        })
        .where("household_id", "=", householdId)
        .execute();
      return;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const customerId = idOf(obj.customer);
      const householdId = await householdOfCustomer(db, customerId, str(asObj(obj.metadata).household_id));
      if (!householdId) return;
      const items = asObj(obj.items).data;
      const priceId = Array.isArray(items) ? idOf(asObj(asObj(items[0]).price)) : null;
      const plan = planOfPrice(priceId, cfg);
      const status = str(obj.status) ?? "active";
      const active = ["active", "trialing", "past_due"].includes(status);
      const periodEnd =
        iso(obj.current_period_end) ?? iso(asObj(Array.isArray(items) ? items[0] : {}).current_period_end);
      const before = await db
        .selectFrom("subscriptions")
        .select(["plan", "status", "cancel_at_period_end"])
        .where("household_id", "=", householdId)
        .executeTakeFirst();
      const cancelScheduled = obj.cancel_at_period_end === true || obj.cancel_at != null;
      await db
        .updateTable("subscriptions")
        .set({
          stripe_customer_id: customerId,
          stripe_subscription_id: str(obj.id),
          plan: active && plan ? plan : active ? (before?.plan ?? "free") : "free",
          status,
          current_period_end: periodEnd,
          // Résiliation programmée (Réglages ou portail) : pas de rappel de reconduction (L215-1).
          cancel_at_period_end: cancelScheduled,
          updated_at: new Date().toISOString(),
        })
        .where("household_id", "=", householdId)
        .execute();
      if (
        active &&
        plan &&
        !(before && before.plan === plan && ["active", "trialing", "past_due"].includes(before.status))
      ) {
        await trackEvent("subscribed", { householdId, props: { plan } });
      }
      const endsAt = iso(obj.cancel_at) ?? periodEnd;
      if (active && cancelScheduled && !before?.cancel_at_period_end && endsAt) {
        await hooks.cancellationScheduled?.(householdId, endsAt);
      }
      return;
    }
    case "customer.subscription.deleted": {
      const householdId = await householdOfCustomer(
        db,
        idOf(obj.customer),
        str(asObj(obj.metadata).household_id),
      );
      if (!householdId) return;
      // Données conservées : seul le droit retombe à « gratuit ».
      await db
        .updateTable("subscriptions")
        .set({
          plan: "free",
          status: "canceled",
          current_period_end: null,
          cancel_at_period_end: false,
          updated_at: new Date().toISOString(),
        })
        .where("household_id", "=", householdId)
        .execute();
      return;
    }
    case "invoice.paid": {
      const householdId = await householdOfCustomer(db, idOf(obj.customer), invoiceHint(obj));
      // Foyer introuvable (facture arrivée avant la fin du paiement) : erreur, Stripe renverra l'événement.
      if (!householdId) throw new Error(`foyer introuvable pour la facture ${str(obj.id)}`);
      await db
        .updateTable("subscriptions")
        .set({ status: "active", updated_at: new Date().toISOString() })
        .where("household_id", "=", householdId)
        .execute();
      const household = await db
        .selectFrom("households")
        .select("association_id")
        .where("id", "=", householdId)
        .executeTakeFirst();
      const associationId = household?.association_id;
      const invoiceId = str(obj.id);
      if (!associationId || !invoiceId) return;
      const asso = await db
        .selectFrom("associations")
        .select(["status", "retribution_yearly_cents", "retribution_monthly_cents"])
        .where("id", "=", associationId)
        .executeTakeFirst();
      // Partenariat terminé ou suspendu : plus de reversement sur les paiements encaissés ensuite (contrat, art. 10.5).
      if (asso?.status !== "approved") return;
      const line = lineForInvoice(planOfPrice(invoicePriceId(obj), cfg), num(obj.amount_paid), {
        yearly: asso?.retribution_yearly_cents,
        monthly: asso?.retribution_monthly_cents,
      });
      if (!line) return;
      // Une facture ne compte qu'une fois (index unique) : un doublon est normal, pas une erreur.
      await db
        .insertInto("payout_lines")
        .values({
          association_id: associationId,
          household_id: householdId,
          stripe_invoice_id: invoiceId,
          kind: line.kind,
          amount_cents: line.amount,
        })
        .onConflict((oc) => oc.doNothing())
        .execute();
      return;
    }
    case "invoice.payment_failed": {
      const householdId = await householdOfCustomer(db, idOf(obj.customer), invoiceHint(obj));
      if (!householdId) throw new Error(`foyer introuvable pour la facture ${str(obj.id)}`);
      await db
        .updateTable("subscriptions")
        .set({ status: "past_due", updated_at: new Date().toISOString() })
        .where("household_id", "=", householdId)
        .execute();
      await hooks.paymentFailed?.(householdId);
      return;
    }
    case "charge.refunded":
    case "charge.dispute.created": {
      // Facture du paiement : ajoutée par la route (`charge_invoice`), ou sur le charge avec une ancienne version d'API.
      const invoiceId = idOf(obj.invoice) ?? str(obj.charge_invoice);
      if (!invoiceId) return;
      // Stripe envoie aussi `charge.refunded` pour un remboursement partiel : seul un remboursement total annule la part.
      if (event.type === "charge.refunded" && obj.refunded !== true) return;
      // Remboursement et litige d'une même facture traités en même temps : un seul passe la vérification ci-dessous.
      await sql`select pg_advisory_xact_lock(hashtext(${`payout-refund:${invoiceId}`}))`.execute(db);
      const counted = await db
        .selectFrom("payout_lines")
        .select(["association_id", "household_id", "amount_cents"])
        .where("stripe_invoice_id", "=", invoiceId)
        .where("kind", "<>", "refund")
        .executeTakeFirst();
      if (!counted) return; // facture jamais comptée : rien à annuler
      const already = await db
        .selectFrom("payout_lines")
        .select("id")
        .where("stripe_invoice_id", "=", invoiceId)
        .where("kind", "=", "refund")
        .executeTakeFirst();
      if (already) return;
      const r = refundLine(counted);
      await db
        .insertInto("payout_lines")
        .values({
          association_id: counted.association_id,
          household_id: counted.household_id,
          stripe_invoice_id: invoiceId,
          kind: r.kind,
          amount_cents: r.amount,
        })
        .execute();
      return;
    }
    case "charge.dispute.closed": {
      // Litige gagné : la part retirée à l'ouverture du litige revient à l'association.
      if (obj.status !== "won") return;
      const invoiceId = idOf(obj.invoice) ?? str(obj.charge_invoice);
      if (!invoiceId) return;
      await sql`select pg_advisory_xact_lock(hashtext(${`payout-refund:${invoiceId}`}))`.execute(db);
      const refunds = await db
        .selectFrom("payout_lines")
        .select(["id", "association_id", "household_id", "amount_cents", "payout_id"])
        .where("stripe_invoice_id", "=", invoiceId)
        .where("kind", "=", "refund")
        .execute();
      const balance = refunds.reduce((sum, l) => sum + l.amount_cents, 0);
      if (balance >= 0) return; // rien de retiré, ou déjà rendu
      const unpaid = refunds.find((l) => l.amount_cents === balance && !l.payout_id);
      if (unpaid) {
        // Trimestre pas encore clôturé : la ligne négative disparaît simplement.
        await db.deleteFrom("payout_lines").where("id", "=", unpaid.id).execute();
        return;
      }
      // Déjà déduite d'un versement : ligne positive de compensation sur le trimestre en cours.
      const first = refunds[0]!;
      await db
        .insertInto("payout_lines")
        .values({
          association_id: first.association_id,
          household_id: first.household_id,
          stripe_invoice_id: invoiceId,
          kind: "refund",
          amount_cents: -balance,
        })
        .execute();
      return;
    }
  }
}
