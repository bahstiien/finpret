import { expect, type Page, test } from "@playwright/test";
import {
  adminDb,
  dbConfigured,
  randomIp,
  signInFromLoginPage,
  uniqueEmail,
  userIdOf,
  waitForMagicLink,
} from "./helpers/auth";
import { fr } from "../../src/i18n/fr";
import { completeOnboarding } from "./helpers/onboarding";

// Inscription et connexion par mot de passe (audit du 21/12/2026, constats 1, 2, 4, 5, 22 et 23).
test.skip(!dbConfigured, "DATABASE_URL n'est pas configurée (voir .env.example)");

// Une adresse IP par test : l'inscription est limitée à 10 par heure et par adresse.
test.beforeEach(async ({ context }) => context.setExtraHTTPHeaders(randomIp()));

const PASSWORD = "motdepasse-e2e";

async function fillSignup(page: Page, email: string) {
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByTestId("terms").check();
}

async function signUp(page: Page, email: string) {
  await page.goto("/login?mode=inscription");
  await fillSignup(page, email);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: "Vérifie ta boîte mail" })).toBeVisible();
}

async function mailPrefs(email: string) {
  const row = await adminDb()
    .selectFrom("user_settings")
    .select("notifications")
    .where("user_id", "=", await userIdOf(email))
    .executeTakeFirstOrThrow();
  const { marketingEmails, trialEmail } = row.notifications as Record<string, boolean>;
  return { marketingEmails, trialEmail };
}

// Le rappel de fin d'essai, message de service, ne dépend pas de l'accord aux nouveautés.
const WITHOUT_NEWS = { marketingEmails: false, trialEmail: true };

test("nouveautés : décochées par défaut, le refus survit à l'onboarding, réglable dans le Profil", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "parcours joué sur le projet desktop");
  test.setTimeout(120_000);
  const email = uniqueEmail("news");
  await page.goto("/login?mode=inscription");
  await expect(page.getByLabel("Recevoir les nouveautés Fin Prêt par e-mail")).not.toBeChecked();
  await signUp(page, email);
  await page.goto(await waitForMagicLink(email));
  await completeOnboarding(page, "Les Discrets");
  expect(await mailPrefs(email)).toEqual(WITHOUT_NEWS);

  await page.goto("/settings/profile");
  const toggle = page.getByRole("switch", { name: /Nouveautés et conseils/ });
  await expect(toggle).not.toBeChecked();
  await page.getByText(/Nouveautés et conseils/).click();
  await expect.poll(() => mailPrefs(email)).toEqual({ marketingEmails: true, trialEmail: true });
  await page.getByText(/Rappel de fin d’essai/).click();
  await expect.poll(() => mailPrefs(email)).toEqual({ marketingEmails: true, trialEmail: false });
});

test("compte ouvert par lien magique : pas d'e-mails d'information sans accord", async ({ page }) => {
  const email = uniqueEmail("news-magique");
  await page.goto("/login");
  await signInFromLoginPage(page, email);
  await expect(page).toHaveURL(/\/onboarding$/);
  expect(await mailPrefs(email)).toEqual(WITHOUT_NEWS);
});

test("compte non confirmé : le dit et renvoie le lien ; mauvais mot de passe : autre message", async ({ page }) => {
  const email = uniqueEmail("nonconfirme");
  await signUp(page, email);
  await page.goto("/login");
  const login = async (password: string) => {
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Me connecter" }).click();
  };
  await login("pas-le-bon");
  await expect(page.getByRole("alert").filter({ hasText: "ne vont pas ensemble" })).toBeVisible();
  await login(PASSWORD);
  await expect(page.getByRole("alert").filter({ hasText: "pas encore confirmée" })).toBeVisible();
});

test("code d'association faux : message visible avec le focus, saisie conservée", async ({ page }) => {
  await page.goto("/login?mode=inscription");
  await fillSignup(page, uniqueEmail("code"));
  await page.getByText(fr.login.assoCodeToggle).click();
  await page.getByLabel(/Code de ton association/).fill("FAUXCODE");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "n’est pas reconnu" });
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel(/Code de ton association/)).toBeFocused();
  await expect(page.getByLabel(/Code de ton association/)).toHaveValue("FAUXCODE");
  await expect(page.getByTestId("terms")).toBeChecked();
});

test("adresse déjà inscrite : même écran, et le lien reçu connecte", async ({ page }) => {
  const email = uniqueEmail("deja");
  await signUp(page, email);
  await page.goto(await waitForMagicLink(email));
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.context().clearCookies();

  const since = Date.now();
  await signUp(page, email);
  const link = await waitForMagicLink(email, since + 1000);
  expect(link).toContain("/magic-link/verify");
  await page.goto(link);
  await expect(page).toHaveURL(/\/onboarding$/);
});

test("écran « Vérifie ta boîte mail » : renvoyer le lien, changer d'adresse", async ({ page }) => {
  const email = uniqueEmail("renvoi");
  await signUp(page, email);
  const since = Date.now();
  await page.getByRole("button", { name: "Renvoyer le lien" }).click();
  await expect(page.getByRole("status")).toContainText("un nouveau lien arrive");
  expect(await waitForMagicLink(email, since + 1000)).toContain("/verify-email");

  await page.getByRole("button", { name: "Changer d’adresse" }).click();
  await expect(page.getByLabel("E-mail", { exact: true })).toBeFocused();
  await expect(page.getByLabel("E-mail", { exact: true })).toHaveValue(email);
  await expect(page.getByTestId("terms")).toBeChecked();
});

test("nouveau mot de passe : les appareils déjà connectés sont déconnectés", async ({ page, browser }) => {
  const email = uniqueEmail("reset");
  await signUp(page, email);
  await page.goto(await waitForMagicLink(email));
  await expect(page).toHaveURL(/\/onboarding$/);

  const other = await browser.newContext({ extraHTTPHeaders: randomIp() });
  const device = await other.newPage();
  await device.goto("/login/oublie");
  const since = Date.now();
  await device.getByLabel("E-mail", { exact: true }).fill(email);
  await device.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(device.getByRole("status")).toContainText("un lien vient de partir");
  await device.goto(await waitForMagicLink(email, since + 1000));
  await device.getByLabel("Mot de passe", { exact: true }).fill("un-autre-mot-de-passe");
  await device.getByRole("button", { name: "Enregistrer" }).click();
  await expect(device.getByRole("status")).toContainText("tous tes appareils sont déconnectés");
  await other.close();

  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("l'API de connexion n'est pas ouverte à côté des formulaires et de leurs limites", async ({ request }) => {
  for (const path of ["sign-in/email", "sign-up/email", "sign-in/magic-link", "request-password-reset"]) {
    const res = await request.post(`/api/auth/${path}`, { data: { email: uniqueEmail("api"), password: PASSWORD } });
    expect(res.status(), path).toBe(404);
  }
});

test("pas de bouton Google tant qu'il ne marche pas", async ({ page }) => {
  for (const url of ["/login", "/login?mode=inscription"]) {
    await page.goto(url);
    await expect(page.getByRole("button", { name: /Google/ })).toHaveCount(0);
  }
});
