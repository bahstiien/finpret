import { expect, test } from "@playwright/test";
import { FEATURES } from "../../src/lib/features";
import { adminDb, dbConfigured, signInFromLoginPage, submitLoginForm, uniqueEmail, userIdOf, waitForMagicLink } from "./helpers/auth";
import { completeOnboarding } from "./helpers/onboarding";

// Parcours des jalons M1 et M4 : nécessite une base Postgres (DATABASE_URL dans .env.local).
test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");
// Un seul navigateur suffit : ces parcours testent le serveur et la base, pas la mise en page.
test.skip(({ isMobile }) => isMobile, "parcours joué sur le projet desktop");

test("une page de l'application demande une connexion", async ({ page }) => {
  await page.goto("/courses");
  await expect(page).toHaveURL(/\/login\?next=%2Fcourses$/);
});

test("le formulaire envoie le lien de connexion", async ({ page }) => {
  await page.goto("/login");
  await submitLoginForm(page, uniqueEmail("formulaire"));
});

test("premier menu après l'onboarding (§5)", async ({ page }) => {
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("onboarding"));
  await completeOnboarding(page, "Les Dupont");
  // 4 plats de batch (dîner + déjeuner du lendemain) et une soupe sur 2 soirs : 10 repas.
  const recap = page.getByTestId("onboarding-recap");
  await expect(recap).toContainText("10");
  await expect(recap).toContainText("prévus cette semaine");
  await page.getByRole("link", { name: "Ouvrir ma semaine" }).click();
  await expect(page).toHaveURL(/\/semaine$/);
  await expect(page.getByTestId("week-title")).toContainText("Semaine du");
  await expect(page.getByTestId("summary-meals")).toHaveText("10");
  // Nouveau foyer : une seule carte d'action, la checklist, ou la Tile de première session la veille et le jour
  // de la session (dimanche par défaut, voir getting-started.spec.ts). Le bandeau de session revient après.
  await expect(page.getByTestId("checklist").or(page.getByTestId("prep-tile"))).toHaveCount(1);
  await expect(page.getByTestId("week-summary")).toHaveCount(0);
  // Semaine pas encore commencée : revue du menu proposé (« Autre idée » à la place de « Changer »).
  await expect(page.getByRole("button", { name: /^Autre idée pour / }).first()).toBeVisible();
  await expect(page.getByTestId("dishes").getByRole("listitem")).toHaveCount(5); // 4 plats et la soupe
});

test("connexion par lien magique, invitation et adhésion ; le paramétrage reste à l'administrateur", async ({
  browser,
}) => {
  const adminEmail = uniqueEmail("admin");
  const guestEmail = uniqueEmail("invite");

  // 1. L'administrateur se connecte et configure son foyer.
  const admin = await (await browser.newContext()).newPage();
  await admin.goto("/login");
  await signInFromLoginPage(admin, adminEmail);
  await completeOnboarding(admin, "Les Martin");

  // 2. Il invite une personne en lecture seule.
  await admin.goto("/settings/household");
  await admin
    .getByLabel("Rôle de la personne invitée")
    .selectOption(FEATURES.viewerRole ? "viewer" : "member");
  await admin.getByLabel(/E-mail/).fill(guestEmail);
  await admin.getByRole("button", { name: "Créer le lien" }).click();
  const link = await admin.getByLabel("Lien à envoyer").inputValue();
  expect(link).toMatch(/\/join\/[0-9a-f]{48}$/);
  await expect(admin.getByTestId("pending-invitations")).toContainText(guestEmail);

  // 3. La personne invitée ouvre le lien, crée son compte, confirme son adresse et retrouve l'invitation.
  // (Avec un compte existant, « Se connecter pour rejoindre » : voir shopping.spec.ts.)
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(link);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Rejoindre « Les Martin »");
  await guest.getByRole("link", { name: "Créer mon compte pour rejoindre" }).click();
  await guest.getByLabel("E-mail", { exact: true }).fill(guestEmail);
  await guest.getByLabel("Mot de passe", { exact: true }).fill("motdepasse-e2e");
  await guest.getByTestId("terms").check();
  await guest.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(guest.getByRole("heading", { name: "Vérifie ta boîte mail" })).toBeVisible();
  await guest.goto(await waitForMagicLink(guestEmail));
  await expect(guest).toHaveURL(new URL(link).pathname);
  await guest.getByRole("button", { name: "Rejoindre le foyer" }).click();
  await expect(guest).toHaveURL(/\/semaine$/);
  await expect(guest.getByTestId("week-title")).toContainText("Semaine du");
  if (FEATURES.viewerRole) await expect(guest.getByRole("button", { name: /^Changer / })).toHaveCount(0); // lecture seule
  // Lecture seule : vue « Au jour le jour », sans grille ni compteur ; sinon la semaine pas commencée s'organise.
  if (FEATURES.viewerRole) await expect(guest.getByTestId("week-board")).toBeVisible();
  else await expect(guest.getByTestId("summary-meals")).toHaveText("10");

  // 4. L'invitation a servi : elle n'est plus en attente et le lien est refusé.
  await admin.reload();
  await expect(admin.getByText("Aucune invitation en attente.")).toBeVisible();
  const third = await (await browser.newContext()).newPage();
  await third.goto(link);
  await expect(third.getByRole("alert").filter({ hasText: "déjà servi" })).toBeVisible();

  if (FEATURES.viewerRole) {
    // 5. Lecture seule : seule la section Profil est accessible (§6).
    for (const section of ["/settings", "/settings/household", "/settings/menu", "/settings/data"]) {
      await guest.goto(section);
      await expect(guest).toHaveURL(/\/settings\/profile$/);
    }
    await expect(guest.getByRole("navigation", { name: "Réglages" }).getByRole("link")).toHaveText([
      "Profil",
    ]);
    const exported = await guest.request.get("/settings/data/export");
    expect(exported.status()).toBe(403);
  }
});

test("un réglage s'enregistre tout seul et peut s'appliquer à la semaine préparée (§6)", async ({ page }) => {
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("reglages"));
  await completeOnboarding(page, "Réglages");
  await page.goto("/settings/menu");
  await page.getByRole("button", { name: "Soirs légers : plus" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Enregistré" })).toBeVisible();
  await expect(page.getByText(/Appliquer ce changement à la semaine du/)).toBeVisible();
  await page.getByRole("button", { name: "Appliquer à cette semaine" }).click();
  await expect(page.getByText("Semaine recomposée avec tes nouveaux réglages.")).toBeVisible({
    timeout: 30_000,
  });
  await page.goto("/semaine");
  await expect(page.getByTestId("summary-meals")).toHaveText("10");

  // L'export des données du foyer est disponible pour l'administrateur ; la semaine a été recomposée :
  // 3 soirs légers = la soupe sur 2 soirs et 1 soir simple (2 soirs légers auparavant, tous en soupe).
  const exported = await page.request.get("/settings/data/export");
  expect(exported.ok()).toBe(true);
  const body = await exported.json();
  expect(body.household.name).toBe("Réglages");
  expect(body.settings.menu.light).toBe(3);
  expect(body.weeks).toHaveLength(1);
  expect(body.weeks[0].plan.soup.days).toHaveLength(2);
  expect(body.weeks[0].plan.simples).toHaveLength(1);
});

// Régression : revalidatePath("/", "layout") périmait aussi les pages SEO à `dynamicParams = false`, en 404 ensuite.
test("enregistrer un réglage rafraîchit l'application sans casser les pages publiques", async ({ page }) => {
  const seoPages = [
    "/recettes/poulet-citron",
    "/menus/semaine-2-personnes-batch-cooking",
    "/menu-de-la-semaine/avec-liste-de-courses",
    "/batch-cooking/famille",
  ];
  const expectSeoPages = async () => {
    for (const path of seoPages) expect((await page.request.get(path)).status(), path).toBe(200);
  };
  const email = uniqueEmail("seo");
  await page.goto("/login");
  await signInFromLoginPage(page, email);
  await completeOnboarding(page, "Avant");
  await expectSeoPages();

  await page.goto("/settings/household");
  await page.getByLabel("Nom du foyer").fill("Après");
  await expect(page.getByRole("status").filter({ hasText: "Enregistré" })).toBeVisible();
  await expectSeoPages();
  for (const path of seoPages) {
    const unknown = path.replace(/[^/]+$/, "slug-inconnu");
    expect((await page.request.get(unknown)).status(), unknown).toBe(404);
  }

  // Prénom et foyer actif : à jour dans l'application sans rechargement de la page.
  const settingsNav = page.getByRole("navigation", { name: "Réglages" });
  await page.locator('input[id^="m-"][id$="-name"]').first().fill("Zoé");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).first().click();
  await expect(page.getByRole("link", { name: /\(Zoé\)/ })).toBeVisible();

  const userId = await userIdOf(email);
  const second = await adminDb()
    .insertInto("households")
    .values({ name: "Second foyer", created_by: userId, onboarded_at: new Date().toISOString() })
    .returning("id")
    .executeTakeFirstOrThrow();
  await adminDb()
    .insertInto("memberships")
    .values({ household_id: second.id, user_id: userId, role: "admin" })
    .execute();
  await settingsNav.getByRole("link", { name: "Profil" }).click();
  await page.getByLabel("Foyer actif sur cet appareil").selectOption("Second foyer");
  await page.getByRole("button", { name: "Changer", exact: true }).click();
  await expect(page.getByRole("link", { name: /\(Zoé\)/ })).toHaveCount(0);
  await settingsNav.getByRole("link", { name: "Foyer", exact: true }).click();
  await expect(page.getByLabel("Nom du foyer")).toHaveValue("Second foyer");
  await expectSeoPages();
});

test("le dernier administrateur ne peut pas quitter son foyer", async ({ page }) => {
  await page.goto("/login");
  await signInFromLoginPage(page, uniqueEmail("solo"));
  await completeOnboarding(page, "Solo");
  await page.goto("/settings/profile");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Quitter ce foyer" }).click();
  // Le message d'erreur, et non l'annonceur de route de Next.js (lui aussi role="alert").
  await expect(page.getByRole("alert").filter({ hasText: "au moins un administrateur" })).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/profile$/);
});
