import { expect, type Page, test } from "@playwright/test";
import {
  adminDb,
  dbConfigured,
  householdIdOf,
  signInFromLoginPage,
  uniqueEmail,
  userIdOf,
} from "./helpers/auth";
import { completeOnboarding } from "./helpers/onboarding";
import { signedEvent, stripeTestEnv } from "./helpers/stripe";

// Réglages › Abonnement : offre, paiement, carte, résiliation, factures. Les appels Stripe qui exigent un compte
// réel (liste des factures, carte) sont vérifiés sur leur repli ; seule la création d'un Checkout (clé de test) part vers Stripe.
test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");
test.skip(({ isMobile }) => isMobile, "parcours joué sur le projet desktop");

/** Connexion, puis foyer créé directement en base : l'écran testé ne dépend pas de l'onboarding. */
async function signUpWithHousehold(page: Page, name: string, role: "admin" | "member" = "admin") {
  const email = uniqueEmail("abonnement");
  await page.goto("/login");
  await signInFromLoginPage(page, email);
  const userId = await userIdOf(email);
  const household = await adminDb()
    .insertInto("households")
    .values({ name, created_by: userId, onboarded_at: new Date().toISOString() })
    .returning("id")
    .executeTakeFirstOrThrow();
  await adminDb()
    .insertInto("memberships")
    .values({ household_id: household.id, user_id: userId, role })
    .execute();
  return email;
}

test("une visite sans nouvelle connexion met à jour la dernière visite", async ({ page }) => {
  const email = await signUpWithHousehold(page, "Famille Visite");
  const seen = async () =>
    (
      await adminDb()
        .selectFrom("auth.users")
        .select("last_seen_at")
        .where("email", "=", email)
        .executeTakeFirstOrThrow()
    ).last_seen_at;
  await expect.poll(seen).not.toBeNull();
  const old = "2026-01-01T00:00:00+00:00";
  await adminDb().updateTable("auth.users").set({ last_seen_at: old }).where("email", "=", email).execute();
  await page.goto("/settings/subscription");
  await expect.poll(async () => Date.parse((await seen())!)).toBeGreaterThan(Date.parse(old));
});

test("l'ancienne adresse redirige vers Réglages et l'essai propose les deux formules", async ({ page }) => {
  await signUpWithHousehold(page, "Famille Essai");
  await page.goto("/abonnement?ok=1");
  await expect(page).toHaveURL(/\/settings\/subscription\?ok=1$/);
  await expect(page.getByRole("heading", { level: 1, name: "Abonnement" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Réglages" }).getByRole("link", { name: "Abonnement" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("offer-status")).toContainText("Essai gratuit jusqu'au");
  await expect(page.getByText("Merci ! Ton abonnement est en cours d'activation.")).toBeVisible();
  await expect(page.getByTestId("choose-monthly")).toBeVisible();
  await expect(page.getByTestId("choose-yearly")).toBeVisible();
  // Paiement et parcours associations ouverts : offres cliquables, code d'association proposé.
  await expect(page.getByTestId("choose-monthly")).toBeEnabled();
  await expect(page.getByTestId("choose-yearly")).toBeEnabled();
  await expect(page.getByText("Prochainement")).toHaveCount(0);
  // Premier prélèvement : montant et date de la fin d'essai, rien avant.
  await expect(page.getByTestId("first-charge-monthly")).toHaveText(
    /^Premier prélèvement\s: 5,99\s€ le .+\. Rien avant\.$/,
  );
  await expect(page.getByTestId("first-charge-yearly")).toContainText("49,99 €");
  await expect(page.getByLabel("J'ai un code d'association")).toBeVisible();
  const legal = page.getByTestId("legal-links");
  await expect(legal.getByRole("link", { name: "Conditions générales de vente" })).toHaveAttribute(
    "href",
    "/cgv",
  );
  await expect(legal.getByRole("link", { name: "Confidentialité" })).toHaveAttribute(
    "href",
    "/confidentialite",
  );
});

test("le paiement part vers Stripe Checkout", async ({ page }) => {
  // Checkout exige une URL des conditions d'utilisation dans le Dashboard Stripe (Paramètres › Informations publiques,
  // ex. https://<domaine>/cgv) : sans elle, Stripe refuse la session (consent_collection). À activer une fois configuré.
  test.skip(
    !process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") || !process.env.STRIPE_CHECKOUT_E2E,
    "Checkout Stripe : définir STRIPE_CHECKOUT_E2E=1 avec une clé sk_test_ et l'URL des CGV dans le Dashboard",
  );
  await signUpWithHousehold(page, "Famille Paiement");
  await page.goto("/settings/subscription");
  await page.getByTestId("choose-monthly").click();
  await expect(page).toHaveURL(/checkout\.stripe\.com/, { timeout: 30_000 });
});

test("un abonnement actif affiche l'échéance, un paiement refusé et le repli sans Stripe", async ({
  page,
}) => {
  const email = await signUpWithHousehold(page, "Famille Abonnée");
  const householdId = await householdIdOf(email);
  const suffix = Date.now().toString(36);
  const periodEnd = new Date(Date.now() + 20 * 86_400_000).toISOString();
  await adminDb()
    .updateTable("subscriptions")
    .set({
      plan: "monthly",
      status: "past_due",
      current_period_end: periodEnd,
      stripe_customer_id: `cus_e2e_${suffix}`,
      stripe_subscription_id: `sub_e2e_${suffix}`,
    })
    .where("household_id", "=", householdId)
    .execute();

  await page.goto("/settings/subscription");
  await expect(page.getByTestId("offer-status")).toContainText("Abonnement mensuel actif");
  await expect(page.getByText("Ton dernier paiement a été refusé")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mettre à jour la carte" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Gérer mon abonnement" })).toBeVisible();
  // Clés fictives : Stripe refuse, l'écran reste utilisable et le dit.
  await expect(page.getByText("Tes factures sont momentanément indisponibles.")).toBeVisible();
  await expect(
    page.getByText("Les détails de ton abonnement sont momentanément indisponibles."),
  ).toBeVisible();
});

test("un membre n'a qu'un message : ni paiement, ni factures", async ({ page }) => {
  await signUpWithHousehold(page, "Famille Membre", "member");
  await page.goto("/settings/subscription");
  await expect(page.getByText("Seul l'administrateur du foyer gère l'abonnement")).toBeVisible();
  await expect(page.getByTestId("choose-monthly")).toHaveCount(0);
  await expect(page.getByText("Paiements et factures")).toHaveCount(0);
});

test("paiement confirmé par le webhook Stripe signé : abonné, puis retour au gratuit à la résiliation", async ({
  page,
  request,
}) => {
  const email = await signUpWithHousehold(page, "Famille Webhook");
  const householdId = await householdIdOf(email);
  const suffix = Date.now().toString(36);
  const customer = `cus_e2e_${suffix}`;
  const subscription = {
    id: `sub_e2e_${suffix}`,
    object: "subscription",
    customer,
    status: "active",
    metadata: { household_id: householdId },
    cancel_at_period_end: false,
    items: {
      data: [
        {
          price: { id: stripeTestEnv().STRIPE_PRICE_MONTHLY },
          current_period_end: Math.floor(Date.now() / 1000) + 30 * 86_400,
        },
      ],
    },
  };
  const post = (event: ReturnType<typeof signedEvent>) =>
    request.post("/api/stripe/webhook", {
      headers: { "stripe-signature": event.signature, "content-type": "application/json" },
      data: event.payload,
    });

  // Signature fausse : refusée, rien ne change.
  const forged = signedEvent(
    "checkout.session.completed",
    { client_reference_id: householdId },
    "whsec_autre",
  );
  expect((await post(forged)).status()).toBe(400);

  const checkout = signedEvent("checkout.session.completed", {
    client_reference_id: householdId,
    customer,
    subscription: subscription.id,
  });
  const first = await post(checkout);
  expect(first.status()).toBe(200);
  expect(await first.json()).toMatchObject({ result: "processed" });
  // Stripe renvoie parfois un événement : traité une seule fois.
  expect(await (await post(checkout)).json()).toMatchObject({ result: "duplicate" });
  expect((await post(signedEvent("customer.subscription.created", subscription))).status()).toBe(200);

  await page.goto("/settings/subscription");
  await expect(page.getByTestId("offer-status")).toContainText("Abonnement mensuel actif");
  await expect(page.getByTestId("choose-monthly")).toHaveCount(0);

  expect(
    (
      await post(signedEvent("customer.subscription.deleted", { ...subscription, status: "canceled" }))
    ).status(),
  ).toBe(200);
  await page.reload();
  await expect(page.getByTestId("offer-status")).not.toContainText("Abonnement mensuel actif");
  await expect(page.getByTestId("choose-monthly")).toBeVisible();
});

test("essai annoncé, puis offre gratuite : annulation rendue, lien vers l'abonnement, invitation retrouvée", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("essai");
  await page.goto("/login");
  await signInFromLoginPage(page, email);
  await completeOnboarding(page, "Famille Quota");
  const householdId = await householdIdOf(email);
  await expect(page.getByText("14 jours offerts, sans carte")).toBeVisible();

  // Fin d'essai : le dimanche soir, 14 jours à partir du lundi du premier menu.
  const { trial_ends_at } = await adminDb()
    .selectFrom("subscriptions")
    .select("trial_ends_at")
    .where("household_id", "=", householdId)
    .executeTakeFirstOrThrow();
  const week = await adminDb()
    .selectFrom("weeks")
    .select(["id", "start_date"])
    .where("household_id", "=", householdId)
    .executeTakeFirstOrThrow();
  expect(trial_ends_at!.slice(0, 10)).toBe(
    new Date(Date.parse(week.start_date) + 13 * 86_400_000).toISOString().slice(0, 10),
  );
  await page.goto("/semaine");
  await expect(page.getByTestId("trial-line")).toContainText("Essai gratuit jusqu'au");

  // Essai fini : offre gratuite, 3 changements.
  await adminDb()
    .updateTable("subscriptions")
    .set({ trial_ends_at: new Date(Date.now() - 86_400_000).toISOString() })
    .where("household_id", "=", householdId)
    .execute();
  await page.goto("/semaine");
  await expect(page.getByTestId("trial-line")).toHaveCount(0);
  const left = page.getByTestId("menu-review");
  await expect(left).toContainText("3 changements gratuits");
  await page.getByRole("button", { name: /^Autre idée pour / }).first().click();
  await page.getByTestId("alternatives").getByRole("radio").first().check();
  await page.getByRole("button", { name: /^Mettre .+ au menu$/ }).click();
  await expect(left).toContainText("2 changements gratuits");
  await page.getByTestId("toast").getByRole("button", { name: "Annuler" }).click();
  await expect(left).toContainText("3 changements gratuits");

  // Quota épuisé : le lien mène à l'abonnement.
  await adminDb()
    .insertInto("events")
    .values([1, 2, 3].map(() => ({ name: "menu_swap", household_id: householdId, props: JSON.stringify({ week: week.id }) })))
    .execute();
  await page.reload();
  await page.getByRole("button", { name: /^Autre idée pour / }).first().click();
  await page.getByTestId("swap-quota").getByRole("link", { name: /Passe à l'abonnement/ }).click();
  await expect(page).toHaveURL(/\/settings\/subscription$/);
  await expect(page.getByTestId("offer-status")).toContainText("3 changements de plat par semaine");
  await expect(page.getByTestId("first-charge-monthly")).toContainText("dès aujourd'hui");

  // Invitation perdue : elle bloque, le message le dit, et son lien reste affichable.
  await page.goto("/settings/household");
  await page.getByRole("button", { name: "Créer le lien" }).click();
  const link = await page.getByLabel("Lien à envoyer").inputValue();
  await page.reload();
  await page.getByRole("button", { name: "Créer le lien" }).click();
  await expect(page.getByText("Une invitation en attente occupe déjà la place.")).toBeVisible();
  await page.getByRole("button", { name: /^Voir le lien/ }).click();
  await expect(page.getByLabel("Lien à envoyer")).toHaveValue(link);
});
