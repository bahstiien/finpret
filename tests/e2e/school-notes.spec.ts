import { expect, type Page, test } from "@playwright/test";
import { FEATURES } from "../../src/lib/features";
import {
  adminDb,
  createUser,
  dbConfigured,
  householdIdOf,
  signInFromLoginPage,
  uniqueEmail,
  userIdOf,
} from "./helpers/auth";
import { cronSecret } from "./helpers/cron";
import { completeOnboarding } from "./helpers/onboarding";

// Mots de l'école (spec-papiers-ecole.md §13). Le drapeau `schoolPapers` décide quels parcours sont joués.
test.skip(!dbConfigured, "Postgres n'est pas configuré (DATABASE_URL, voir .env.example)");

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Un foyer neuf avec un enfant, Léo. */
async function family(page: Page, name: string) {
  const email = uniqueEmail(name);
  await page.goto("/login");
  await signInFromLoginPage(page, email);
  await completeOnboarding(page, "École");
  const db = adminDb();
  const householdId = await householdIdOf(email);
  const leo = await db
    .insertInto("members")
    .values({ household_id: householdId, name: "Léo", kind: "child", birthdate: "2018-03-01" })
    .returning("id")
    .executeTakeFirstOrThrow();
  const lines = () =>
    db
      .selectFrom("school_items")
      .selectAll()
      .where("household_id", "=", householdId)
      .orderBy("date")
      .execute();
  return { email, db, householdId, leo: leo.id, lines };
}

const line = (householdId: string, memberId: string, label: string, date: string) => ({
  household_id: householdId,
  member_id: memberId,
  paper_id: crypto.randomUUID(),
  kind: "bring" as const,
  label,
  date,
});

test("l'export contient les mots de l'école, et ils s'effacent 30 jours après leur date (AC-11, AC-16)", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { db, householdId, leo, lines } = await family(page, "ecole-export");
  // 30 jours : la dernière date gardée, même si un autre test lance le planificateur au même moment.
  await db
    .insertInto("school_items")
    .values([
      line(householdId, leo, "gourde", addDays(today(), -30)),
      line(householdId, leo, "cahier", today()),
    ])
    .execute();

  const exported = await (await page.request.get("/settings/data/export")).json();
  expect(exported.schoolItems.map((i: { label: string }) => i.label)).toEqual(["gourde", "cahier"]);
  expect(exported.canteenMenus).toEqual([]);

  // Le planificateur efface à 31 jours, que la fonction soit ouverte ou non.
  await db
    .insertInto("school_items")
    .values(line(householdId, leo, "bonnet", addDays(today(), -31)))
    .execute();
  const res = await page.request.get("/api/cron/notify", {
    headers: { authorization: `Bearer ${cronSecret()}` },
  });
  expect(res.ok()).toBe(true);
  expect((await lines()).map((i) => i.label)).toEqual(["gourde", "cahier"]);
});

test("drapeau coupé : ni écran, ni bouton, ni entrée de menu (AC-17)", async ({ page }) => {
  test.skip(FEATURES.schoolPapers, "Drapeau schoolPapers allumé");
  test.setTimeout(120_000);
  const { db, householdId, leo } = await family(page, "ecole-coupe");
  await db
    .insertInto("school_items")
    .values(line(householdId, leo, "maillot", today()))
    .execute();

  // Page introuvable ; le code HTTP reste 200 à cause de l'écran de chargement de l'app.
  for (const path of ["/semaine/ecole", "/semaine/ecole/ajouter"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Cette page n’existe pas" })).toBeVisible();
    await expect(page.getByTestId("school-form")).toHaveCount(0);
  }
  await page.goto("/semaine?vue=semaine");
  await expect(page.getByTestId("week-board")).toBeVisible();
  await expect(page.getByTestId("school-block")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Ajouter un mot de l'école" })).toHaveCount(0);
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await expect(page.getByRole("link", { name: "Mots de l'école" })).toHaveCount(0);
});

test("saisie à la main avec répétition : une date retirée, cochée, supprimée puis reprise", async ({
  page,
}) => {
  test.skip(!FEATURES.schoolPapers, "Drapeau schoolPapers coupé");
  test.setTimeout(150_000);
  const { db, householdId, lines } = await family(page, "ecole-saisie");

  // Une date de la semaine affichée, à partir d'aujourd'hui, pour la retrouver dans sa carte-jour.
  const weeks = await db
    .selectFrom("weeks")
    .select("start_date")
    .where("household_id", "=", householdId)
    .orderBy("start_date")
    .execute();
  const start =
    weeks.map((w) => w.start_date).find((s) => s <= today() && today() <= addDays(s, 6)) ??
    weeks[0]!.start_date;
  const first = start > today() ? start : today();

  await page.goto("/semaine?vue=semaine");
  await page.getByRole("link", { name: "Ajouter un mot de l'école" }).click();
  await expect(page.getByRole("heading", { name: "Un mot de l'école ?" })).toBeVisible();
  // Un seul enfant : déjà choisi.
  await expect(page.getByRole("button", { name: "Léo" })).toHaveAttribute("aria-pressed", "true");

  // Abandonner la saisie ne laisse rien, ni dans la base ni dans le navigateur (AC-02).
  await page.getByLabel("Texte").fill("secret-abandonné");
  await page.getByRole("link", { name: /^Retour/ }).click();
  await expect(page).toHaveURL(/\/semaine\/ecole$/);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain("secret");
  expect(await lines()).toEqual([]);
  await expect(page.getByText("Rien pour l'instant.")).toBeVisible();

  await page.getByRole("link", { name: "Ajouter un mot", exact: true }).click();
  await page.getByLabel("Texte").fill("maillot, bonnet, serviette");
  await page.getByLabel("Date", { exact: true }).fill(first);
  await page.getByRole("switch", { name: "Chaque semaine" }).check({ force: true });
  await page.getByLabel("Jusqu'au").fill(addDays(first, 21));
  const dates = page.getByTestId("school-dates").getByRole("checkbox");
  await expect(dates).toHaveCount(4);
  await expect(page.getByTestId("school-dates")).toContainText(
    "Les vacances scolaires ne sont pas retirées.",
  );
  await dates.nth(1).uncheck();
  await page.getByRole("button", { name: "Enregistrer" }).click();

  await expect(page.getByTestId("toast")).toContainText("C'est noté.");
  await expect(page).toHaveURL(/\/semaine\/ecole$/);
  expect((await lines()).map((i) => i.date)).toEqual([first, addDays(first, 14), addDays(first, 21)]);
  const upcoming = page.getByTestId("school-upcoming");
  await expect(upcoming.getByRole("checkbox")).toHaveCount(1);
  await expect(upcoming).toContainText("Léo · maillot, bonnet, serviette");
  await expect(upcoming).toContainText(/chaque \S+ jusqu'au/);

  // La carte du jour : le bloc École, coché depuis la semaine.
  await page.goto("/semaine?vue=semaine");
  const block = page.getByTestId("school-block");
  await expect(block).toHaveCount(1);
  await block.getByRole("checkbox", { name: /^Léo, maillot, bonnet, serviette, / }).check();
  await expect.poll(async () => (await lines())[0]!.done_at).not.toBeNull();

  // La suivante prend sa place sur la page École ; la cochée passe dans « Fait ou passé ».
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("link", { name: "Mots de l'école" }).click();
  await expect(upcoming.getByRole("checkbox")).toHaveCount(1);
  await expect(upcoming.getByRole("checkbox")).not.toBeChecked();
  await page.getByText("Fait ou passé").click();
  await expect(page.getByTestId("school-past").getByRole("checkbox")).toBeChecked();

  // Supprimer une répétition : toutes les dates à venir, puis « Annuler ».
  await upcoming.getByRole("button", { name: /^Supprimer : Léo, maillot/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Toutes les dates à venir" }).click();
  await expect.poll(async () => (await lines()).length).toBe(1);
  await page.getByTestId("toast").getByRole("button", { name: "Annuler" }).click();
  await expect.poll(async () => (await lines()).length).toBe(3);
  await expect(upcoming).toContainText(/chaque \S+ jusqu'au/);

  // Hors ligne : consultation, et un message à la place de la modification.
  await page.context().setOffline(true);
  await upcoming.getByRole("checkbox").click();
  await expect(page.getByTestId("toast")).toContainText("Reconnecte-toi pour modifier.");
  await expect(upcoming.getByRole("checkbox")).not.toBeChecked();
  await page.context().setOffline(false);
});

test("rappel de la veille : la carte d'activation, puis un message par compte sauf si l'un a coché", async ({
  page,
}) => {
  test.skip(!FEATURES.schoolPapers, "Drapeau schoolPapers coupé");
  test.setTimeout(150_000);
  const { email, db, householdId, leo } = await family(page, "ecole-rappel");
  const tomorrow = addDays(today(), 1);
  await db
    .insertInto("school_items")
    .values(line(householdId, leo, "autorisation piscine", tomorrow))
    .execute();
  const parent = await userIdOf(email);
  const other = await createUser(uniqueEmail("ecole-autre"));
  await db
    .insertInto("memberships")
    .values({ household_id: householdId, user_id: other, role: "member" })
    .execute();
  const users = [parent, other];
  const settingsOf = async () =>
    (
      await db
        .selectFrom("user_settings")
        .select(["notifications", "tips_seen"])
        .where("user_id", "=", parent)
        .executeTakeFirstOrThrow()
    ).notifications as { email?: boolean; consentAt?: string; school?: { enabled: boolean; time: string } };
  const card = page.getByTestId("school-reminder");

  // Ce compte ne reçoit rien : la carte le propose, « Par e-mail » suffit (§2.7).
  await page.goto("/semaine/ecole");
  await expect(card).toContainText("Un seul message, à 19");
  // Un parent coche avant que les rappels soient acceptés : le planificateur d'un autre test ne peut rien envoyer avant.
  const box = page.getByRole("checkbox", { name: /^Léo, autorisation piscine/ });
  // `click` et non `check` : la ligne cochée part dans « Fait ou passé », replié.
  await box.click();
  await expect
    .poll(
      async () =>
        (
          await db
            .selectFrom("school_items")
            .select("done_at")
            .where("household_id", "=", householdId)
            .executeTakeFirstOrThrow()
        ).done_at,
    )
    .not.toBeNull();
  await card.getByRole("button", { name: "Par e-mail" }).click();
  await expect(card).toHaveCount(0);
  // Un seul message promis : les autres rappels sont coupés, leurs heures gardées.
  expect(await settingsOf()).toMatchObject({
    email: true,
    school: { enabled: true, time: "19:00" },
    dinner: { enabled: false, time: "17:30" },
    thaw: { enabled: false, time: "20:30" },
    shoppingReady: false,
    sessionStart: false,
  });
  expect((await settingsOf()).consentAt).toBeTruthy();
  const accepted = JSON.stringify(await settingsOf());
  await db
    .insertInto("user_settings")
    .values({ user_id: other, notifications: accepted })
    .onConflict((oc) => oc.column("user_id").doUpdateSet({ notifications: accepted }))
    .execute();

  // Aujourd'hui, 19 h 05 à Paris.
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    hourCycle: "h23",
  });
  const offset = Number(hour.format(new Date(`${today()}T12:00:00Z`))) - 12;
  const at = `${today()}T${19 - offset}:05:00Z`;
  const cron = async () => {
    const res = await page.request.get(`/api/cron/notify?at=${encodeURIComponent(at)}`, {
      headers: { authorization: `Bearer ${cronSecret()}` },
    });
    expect(res.ok()).toBe(true);
  };
  const log = () =>
    db
      .selectFrom("notification_log")
      .select(["user_id", "kind", "day", "payload"])
      .where("user_id", "in", users)
      .where("kind", "=", "school")
      .execute();

  // Tout est coché : personne ne reçoit rien (AC-08).
  await cron();
  expect(await log()).toEqual([]);

  // Décoché : un message par compte, une seule fois (AC-07), sans prénom ni objet dans le journal (AC-09).
  await page.getByText("Fait ou passé").click();
  await box.click();
  await expect
    .poll(
      async () =>
        (
          await db
            .selectFrom("school_items")
            .select("done_at")
            .where("household_id", "=", householdId)
            .executeTakeFirstOrThrow()
        ).done_at,
    )
    .toBeNull();
  await cron();
  await cron();
  const sent = await log();
  expect(sent.map((l) => l.user_id).sort()).toEqual([...users].sort());
  expect(sent[0]).toMatchObject({ day: today(), payload: { body: "", url: "/semaine/ecole" } });
  expect(JSON.stringify(sent)).not.toMatch(/Léo|piscine/);

  // Le réglage se retrouve dans le profil.
  await page.goto("/settings/profile");
  await expect(page.getByRole("switch", { name: "Mots de l'école, la veille" })).toBeChecked();
});

test("« Non merci » : la carte de rappel ne revient pas", async ({ page }) => {
  test.skip(!FEATURES.schoolPapers, "Drapeau schoolPapers coupé");
  test.setTimeout(120_000);
  const { db, householdId, leo, email } = await family(page, "ecole-non");
  await db
    .insertInto("school_items")
    .values(line(householdId, leo, "cahier", today()))
    .execute();
  await page.goto("/semaine/ecole");
  await page.getByTestId("school-reminder").getByRole("button", { name: "Non merci" }).click();
  await expect(page.getByTestId("school-reminder")).toHaveCount(0);
  const parent = await userIdOf(email);
  await expect
    .poll(
      async () =>
        (
          await db
            .selectFrom("user_settings")
            .select("tips_seen")
            .where("user_id", "=", parent)
            .executeTakeFirstOrThrow()
        ).tips_seen,
    )
    .toContain("school_reminder");
  await page.reload();
  await expect(page.getByTestId("school-upcoming")).toBeVisible();
  await expect(page.getByTestId("school-reminder")).toHaveCount(0);
});
