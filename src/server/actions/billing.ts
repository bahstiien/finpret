"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { normalizeCode } from "@/lib/association-code";
import { fr } from "@/i18n/fr";
import { approvedAssociation, attachHousehold } from "@/server/associations";
import { FEATURES } from "@/lib/features";
import { offerTrialEnd } from "@/engine/trial";
import { hasAssociationDiscount, stripeAvailable, stripeClient, stripeConfig } from "@/server/stripe";
import { requireHousehold, withSession } from "@/server/session";

const t = fr.subscription;

export type BillingState = { error?: string; ok?: string };

/** Page Réglages › Abonnement (l’ancienne adresse /abonnement y redirige). */
const BASE = "/settings/subscription";
const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/**
 * Stripe Checkout (mode abonnement) : e-mail du compte, foyer en `client_reference_id`, coupon d'association
 * appliqué automatiquement à l'annuel d'un foyer rattaché, jours d'essai restants conservés. Franchise en base de TVA
 * (art. 293 B du CGI) : pas de taxe calculée ; la mention figure dans le pied de facture par défaut du compte Stripe.
 */
export async function createCheckoutSession(formData: FormData) {
  if (!FEATURES.onlinePayment) redirect(`${BASE}?error=notConfigured`);
  const { user, household } = await requireHousehold(BASE);
  if (household.role !== "admin") redirect(`${BASE}?error=notAdmin`);
  const plan = z.enum(["monthly", "yearly"]).safeParse(formData.get("plan"));
  if (!plan.success) redirect(`${BASE}?error=generic`);
  const cfg = stripeConfig();
  if (!stripeAvailable() || !cfg.monthlyPrice || !cfg.yearlyPrice) redirect(`${BASE}?error=notConfigured`);

  const [h, sub] = await withSession((db) =>
    Promise.all([
      db.selectFrom("households").select("association_id").where("id", "=", household.id).executeTakeFirst(),
      db
        .selectFrom("subscriptions")
        .select(["stripe_customer_id", "plan", "trial_ends_at"])
        .where("household_id", "=", household.id)
        .executeTakeFirst(),
    ]),
  );
  // S'abonner pendant l'essai ne fait pas perdre les jours restants : premier prélèvement à la fin de l'essai.
  const trialEnd = sub ? offerTrialEnd({ plan: sub.plan, trialEndsAt: sub.trial_ends_at }) : null;
  const useCoupon = hasAssociationDiscount(h?.association_id, plan.data, cfg);

  let url: string | null = null;
  try {
    const session = await stripeClient().checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: plan.data === "yearly" ? cfg.yearlyPrice : cfg.monthlyPrice, quantity: 1 }],
      ...(sub?.stripe_customer_id ? { customer: sub.stripe_customer_id } : { customer_email: user.email }),
      client_reference_id: household.id,
      subscription_data: {
        metadata: { household_id: household.id },
        ...(trialEnd ? { trial_end: trialEnd } : {}),
      },
      // Stripe n'accepte pas `discounts` et `allow_promotion_codes` ensemble : le coupon d'association prime.
      ...(useCoupon ? { discounts: [{ coupon: cfg.associationCoupon }] } : { allow_promotion_codes: true }),
      automatic_tax: { enabled: false },
      // Pays et code postal seulement quand la carte l'exige : moins de champs, la franchise 293 B ne calcule pas de TVA.
      billing_address_collection: "auto",
      // Case « J'accepte les CGV et demande l'exécution immédiate » : URL des CGV et texte réglés dans le tableau de bord Stripe.
      consent_collection: { terms_of_service: "required" },
      custom_text: { submit: { message: t.checkoutReassurance } },
      locale: "fr",
      success_url: `${appUrl()}${BASE}?ok=1`,
      cancel_url: `${appUrl()}${BASE}`,
    });
    url = session.url;
  } catch (error) {
    console.error("Stripe Checkout :", error instanceof Error ? error.message : error);
  }
  if (!url) redirect(`${BASE}?error=generic`);
  redirect(url);
}

/** Portail client Stripe : changer de formule, carte, résiliation, factures. */
export async function createPortalSession() {
  const { household } = await requireHousehold(BASE);
  if (household.role !== "admin") redirect(`${BASE}?error=notAdmin`);
  if (!stripeAvailable()) redirect(`${BASE}?error=notConfigured`);
  const sub = await withSession((db) =>
    db
      .selectFrom("subscriptions")
      .select("stripe_customer_id")
      .where("household_id", "=", household.id)
      .executeTakeFirst(),
  );
  if (!sub?.stripe_customer_id) redirect(`${BASE}?error=generic`);
  let url: string | null = null;
  try {
    const session = await stripeClient().billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${appUrl()}${BASE}`,
    });
    url = session.url;
  } catch (error) {
    console.error("Stripe portail :", error instanceof Error ? error.message : error);
  }
  if (!url) redirect(`${BASE}?error=generic`);
  redirect(url);
}

/** « J'ai un code d'association » : rattache le foyer (D11) et prolonge l'essai à 30 jours. */
export async function applyAssociationCode(_prev: BillingState, formData: FormData): Promise<BillingState> {
  if (!FEATURES.associations) return { error: t.errors.generic };
  const { user, household } = await requireHousehold(BASE);
  if (household.role !== "admin") return { error: t.errors.notAdmin };
  const association = await approvedAssociation(normalizeCode(String(formData.get("code") ?? "")));
  if (!association) return { error: t.codeInvalid };
  const res = await attachHousehold(household.id, association.id, user.id);
  if (!res.ok) return { error: t.codeLocked };
  return { ok: t.codeOk };
}

/** Abonnement Stripe du foyer pour une action d'administrateur ; redirige avec une erreur sinon. */
async function adminSubscription() {
  const { household } = await requireHousehold(BASE);
  if (household.role !== "admin") redirect(`${BASE}?error=notAdmin`);
  if (!stripeAvailable()) redirect(`${BASE}?error=notConfigured`);
  const sub = await withSession((db) =>
    db
      .selectFrom("subscriptions")
      .select(["stripe_customer_id", "stripe_subscription_id"])
      .where("household_id", "=", household.id)
      .executeTakeFirst(),
  );
  if (!sub?.stripe_subscription_id) redirect(`${BASE}?error=generic`);
  return { customerId: sub.stripe_customer_id, subscriptionId: sub.stripe_subscription_id };
}

/** Résiliation à la fin de la période payée (rien n'est remboursé, rien ne s'arrête tout de suite). */
async function setCancelAtPeriodEnd(cancel: boolean) {
  const { subscriptionId } = await adminSubscription();
  try {
    await stripeClient().subscriptions.update(subscriptionId, { cancel_at_period_end: cancel });
  } catch (error) {
    console.error("Stripe résiliation :", error instanceof Error ? error.message : error);
    redirect(`${BASE}?error=generic`);
  }
  revalidatePath(BASE);
  redirect(`${BASE}?ok=${cancel ? "canceled" : "resumed"}`);
}

export async function cancelSubscription() {
  await setCancelAtPeriodEnd(true);
}

export async function resumeSubscription() {
  await setCancelAtPeriodEnd(false);
}

/** Passage du mensuel à l'annuel (ou l'inverse) : prorata calculé par Stripe, effet immédiat. */
export async function changePlan(formData: FormData) {
  const plan = z.enum(["monthly", "yearly"]).safeParse(formData.get("plan"));
  if (!plan.success) redirect(`${BASE}?error=generic`);
  const cfg = stripeConfig();
  const price = plan.data === "yearly" ? cfg.yearlyPrice : cfg.monthlyPrice;
  if (!price) redirect(`${BASE}?error=notConfigured`);
  const { subscriptionId } = await adminSubscription();
  try {
    const stripe = stripeClient();
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    const item = sub.items.data[0];
    if (!item) throw new Error("Abonnement sans ligne.");
    await stripe.subscriptions.update(subscriptionId, {
      items: [{ id: item.id, price }],
      proration_behavior: "create_prorations",
      cancel_at_period_end: false,
    });
  } catch (error) {
    console.error("Stripe changement de formule :", error instanceof Error ? error.message : error);
    redirect(`${BASE}?error=generic`);
  }
  revalidatePath(BASE);
  redirect(`${BASE}?ok=changed`);
}

/** Portail Stripe ouvert directement sur la mise à jour de la carte. */
export async function updatePaymentMethod() {
  const { customerId } = await adminSubscription();
  if (!customerId) redirect(`${BASE}?error=generic`);
  let url: string | null = null;
  try {
    const session = await stripeClient().billingPortal.sessions.create({
      customer: customerId,
      return_url: `${appUrl()}${BASE}`,
      flow_data: { type: "payment_method_update" },
    });
    url = session.url;
  } catch (error) {
    console.error("Stripe carte :", error instanceof Error ? error.message : error);
  }
  if (!url) redirect(`${BASE}?error=generic`);
  redirect(url);
}
