import Stripe from "stripe";

/**
 * Stripe hors ligne pour les tests : une clé de test fictive (le webhook n'appelle pas l'API pour vérifier une
 * signature), un secret de webhook connu des tests et des prix fictifs. Une vraie clé sk_test_ de .env.local est gardée.
 */
export const stripeTestEnv = () => ({
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_")
    ? process.env.STRIPE_SECRET_KEY
    : "sk_test_e2e_offline",
  STRIPE_WEBHOOK_SECRET: "whsec_e2e_offline",
  STRIPE_PRICE_MONTHLY: process.env.STRIPE_PRICE_MONTHLY || "price_e2e_monthly",
  STRIPE_PRICE_YEARLY: process.env.STRIPE_PRICE_YEARLY || "price_e2e_yearly",
});

/** Corps et en-tête `stripe-signature` d'un événement, signé comme le ferait Stripe. */
export function signedEvent(
  type: string,
  object: Record<string, unknown>,
  secret = stripeTestEnv().STRIPE_WEBHOOK_SECRET,
) {
  const payload = JSON.stringify({
    id: `evt_e2e_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e9)}`,
    object: "event",
    type,
    data: { object },
  });
  return { payload, signature: Stripe.webhooks.generateTestHeaderString({ payload, secret }) };
}
