"use server";

import * as Sentry from "@sentry/nextjs";
import { sql } from "kysely";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ASSOCIATION_COOKIE } from "@/lib/association-code";
import { mondayOf, nextMonday, todayIn } from "@/lib/dates";
import { dietPreset, sportifMinProtein } from "@/engine/onboarding";
import { type OnboardingInput, onboardingSchema, starterRecipe } from "@/lib/onboarding";
import { defaultSettings, notificationsSchema, SETTINGS_VERSION } from "@/lib/settings";
import { pinRecipe, shortSkip, withoutWeekdayPicks } from "@/engine/starter";
import { json, rpc, withAdmin } from "@/server/db";
import { toUserMessage } from "@/server/errors";
import {
  ACTIVE_HOUSEHOLD_COOKIE,
  getActiveHousehold,
  requireHousehold,
  requireUser,
  withSession,
} from "@/server/session";
import { approvedAssociation, attachHousehold } from "@/server/associations";
import { runGettingStartedMessages } from "@/server/getting-started-messages";
import { trackEvent } from "@/server/events";
import { startTrial } from "@/server/trial-start";
import { generateAndStore } from "@/server/weeks";
import { loadHouseholdContext } from "@/server/household-context";
import { fr } from "@/i18n/fr";

/**
 * En cas de succès, l'action redirige vers le récapitulatif ; elle ne renvoie que les erreurs. `retry` : le foyer est
 * enregistré mais la semaine n'a pas pu se composer, on la relance avec `retryFirstWeek` sans rien ressaisir.
 */
export type OnboardingResult = { ok: false; error: string; retry?: true };

/**
 * Fin de l'onboarding (§5) : foyer (créé ou complété), membres, présence, réglages, puis génération
 * de la première semaine, en brouillon, pour le lundi suivant.
 */
export async function completeOnboarding(
  raw: OnboardingInput,
  recipe?: string,
): Promise<OnboardingResult | void> {
  const user = await requireUser("/onboarding");
  const parsed = onboardingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: fr.onboarding.invalid };
  const input = parsed.data;

  // Foyer : celui en cours d'onboarding (créé sans être paramétré), sinon un nouveau.
  const active = await getActiveHousehold();
  let householdId: string;
  if (active && active.role === "admin") {
    const done = await withSession(async (db) => {
      const data = await db
        .selectFrom("households")
        .select("onboarded_at")
        .where("id", "=", active.id)
        .executeTakeFirst();
      // Paramétré mais sans semaine (génération échouée, « Revoir mes réponses ») : on peut corriger les réponses.
      const week = await db
        .selectFrom("weeks")
        .select("id")
        .where("household_id", "=", active.id)
        .executeTakeFirst();
      if (data?.onboarded_at && week) return true;
      await db
        .updateTable("households")
        .set({ name: input.household.name })
        .where("id", "=", active.id)
        .execute();
      return false;
    });
    if (done) return { ok: false, error: fr.onboarding.alreadyDone };
    householdId = active.id;
  } else {
    try {
      householdId = await withSession(async (db) => {
        // Double clic sur « Terminer » : la seconde requête attend la première et reprend le foyer qu'elle vient de créer.
        await sql`select pg_advisory_xact_lock(hashtext(${`create-household:${user.id}`}))`.execute(db);
        const justCreated = await db
          .selectFrom("households")
          .select("id")
          .where("created_by", "=", user.id)
          .where("created_at", ">", sql<string>`now() - interval '1 minute'`)
          .orderBy("created_at", "desc")
          .executeTakeFirst();
        return justCreated?.id ?? rpc<string>(db, "create_household", { p_name: input.household.name });
      });
    } catch (e) {
      return { ok: false, error: toUserMessage(e) };
    }
  }
  (await cookies()).set(ACTIVE_HOUSEHOLD_COOKIE, householdId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  // Membres (le premier adulte est le compte qui fait l'onboarding) et présence.
  let members: { id: string }[];
  try {
    members = await withSession(async (db) => {
      await db.deleteFrom("members").where("household_id", "=", householdId).execute();
      return db
        .insertInto("members")
        .values(
          input.household.members.map((m, i) => ({
            household_id: householdId,
            name: m.name,
            kind: m.kind,
            birthdate: m.kind === "child" ? m.birthdate : null,
            user_id: i === 0 && m.kind === "adult" ? user.id : null,
          })),
        )
        .returning("id")
        .execute();
    });
  } catch (e) {
    return { ok: false, error: toUserMessage(e) };
  }
  // Prénom absent de l'inscription : celui du premier adulte nomme le compte (e-mails, partage du foyer).
  const first = input.household.members[0]!;
  if (first.kind === "adult")
    await withAdmin(async (db) => {
      await db
        .updateTable("auth.users")
        .set({ name: first.name })
        .where("id", "=", user.id)
        .where((eb) => eb.or([eb("name", "is", null), eb("name", "=", "")]))
        .execute();
      // Sans prénom, le profil a reçu la partie locale de l'e-mail (déclencheur `handle_new_user`).
      await db
        .updateTable("profiles")
        .set({ display_name: first.name })
        .where("user_id", "=", user.id)
        .where("display_name", "=", (user.email ?? "").split("@")[0]!.slice(0, 60))
        .execute();
    }).catch((e) => Sentry.captureException(e, { extra: { householdId } }));
  // Code d'association (cookie fp_asso) : rattachement du foyer, essai de 30 jours, puis enfants reliés à leur école.
  const jar = await cookies();
  const association = await approvedAssociation(jar.get(ASSOCIATION_COOKIE)?.value);
  if (association) {
    const attached = await attachHousehold(householdId, association.id, user.id);
    jar.delete(ASSOCIATION_COOKIE);
    if (attached.ok) {
      const allowed = new Set(association.schools.map((s) => s.id));
      const links = input.household.members.flatMap((m, i) =>
        m.kind === "child" && m.schoolId && allowed.has(m.schoolId) && members[i]
          ? [{ member_id: members[i].id, school_id: m.schoolId, canteen_days: m.canteenDays }]
          : [],
      );
      // Échec signalé sans bloquer la fin de l'onboarding : le foyer est déjà rattaché à l'association.
      if (links.length)
        await withSession((db) => db.insertInto("member_schools").values(links).execute()).catch((e) =>
          Sentry.captureException(e, { extra: { householdId, associationId: association.id } }),
        );
    }
  }
  const absences = input.rhythm.absences.filter((a) => members[a.member]);
  if (absences.length) {
    try {
      await withSession((db) =>
        db
          .insertInto("presence_rules")
          .values(
            absences.map((a) => {
              const [weekday, meal] = a.slot.split("-") as [string, "lunch" | "dinner"];
              return { member_id: members[a.member]!.id, weekday: Number(weekday), meal, present: false };
            }),
          )
          .execute(),
      );
    } catch (e) {
      return { ok: false, error: toUserMessage(e) };
    }
  }

  // Réglages : les envies (alimentation, objectifs) deviennent des réglages ordinaires, modifiables ensuite.
  const defaults = defaultSettings();
  const { goals, ...diet } = input.diet;
  const preset = dietPreset(diet.diet);
  const settings = {
    diet: {
      ...defaults.diet,
      ...diet,
      minVeg: preset.minVeg,
      minProtein: goals.includes("sportif") ? sportifMinProtein(diet.diet) : 0,
      economical: goals.includes("economique"),
    },
    menu: {
      ...defaults.menu,
      proteinCaps: preset.proteinCaps,
      skip: input.rhythm.skip,
      weekend: input.rhythm.weekend,
    },
    session: { ...defaults.session, ...input.rhythm.session },
    shopping: { ...defaults.shopping, shoppingDay: input.habits.shoppingDay, store: input.habits.store },
    equipment: input.equipment,
  };
  const values = {
    version: SETTINGS_VERSION,
    diet: json(settings.diet),
    menu: json(settings.menu),
    session: json(settings.session),
    shopping: json(settings.shopping),
    equipment: json(settings.equipment),
  };
  try {
    await withSession((db) =>
      db
        .insertInto("household_settings")
        .values({ household_id: householdId, ...values })
        .onConflict((oc) => oc.column("household_id").doUpdateSet(values))
        .execute(),
    );
  } catch (e) {
    return { ok: false, error: toUserMessage(e) };
  }

  const household = await withSession(async (db) => {
    const row = await db
      .selectFrom("households")
      .select("timezone")
      .where("id", "=", householdId)
      .executeTakeFirst();
    await db
      .updateTable("households")
      .set({
        onboarded_at: new Date().toISOString(),
        alternating_from:
          input.household.alternating.enabled && input.household.alternating.from
            ? mondayOf(input.household.alternating.from)
            : null,
      })
      .where("id", "=", householdId)
      .execute();
    return row;
  });
  const today = todayIn(household?.timezone ?? "Europe/Paris");

  await trackEvent("onboarding_done", { userId: user.id, householdId, props: { diet: diet.diet, goals } });
  await trackEvent("trial_started", { userId: user.id, householdId });

  // Heures de notification du compte (le consentement aux notifications se donne plus tard, §4).
  await withSession(async (db) => {
    const row = await db
      .selectFrom("user_settings")
      .select("notifications")
      .where("user_id", "=", user.id)
      .executeTakeFirst();
    await db
      .updateTable("user_settings")
      .set({
        notifications: json(
          notificationsSchema.parse({
            // Les choix déjà faits (refus des e-mails d'information…) survivent à l'onboarding.
            ...(row?.notifications as object | undefined),
            dinner: { enabled: true, time: input.habits.dinnerTime },
            thaw: { enabled: true, time: input.habits.thawTime },
          }),
        ),
      })
      .where("user_id", "=", user.id)
      .execute();
  });

  // Première semaine.
  return firstWeek(householdId, user.id, nextMonday(today), recipe);
}

const recapUrl = (start: string, recipe: string | undefined, extra = "") =>
  `/onboarding/recap?week=${start}${recipe ? `&recette=${recipe}` : ""}${extra}`;

/** Première semaine (avec la recette choisie avant l'inscription), début de l'essai, bienvenue, récapitulatif. */
async function firstWeek(
  householdId: string,
  userId: string,
  start: string,
  rawRecipe: unknown,
): Promise<OnboardingResult> {
  const recipe = starterRecipe.parse(rawRecipe);
  const generated = await generateAndStore(householdId, start, {
    adjust: recipe ? (env, plan) => pinRecipe(env, plan, recipe) : undefined,
  });
  if (!generated.ok) return { ok: false, error: fr.onboarding.generationFailed, retry: true };
  // En cas d'échec, l'essai garde la date posée à la création du foyer.
  await withAdmin((db) => startTrial(db, householdId)).catch((e) =>
    Sentry.captureException(e, { extra: { householdId } }),
  );
  await welcome(householdId, userId);
  redirect(recapUrl(start, recipe));
}

/**
 * Récapitulatif : recompose la première semaine en session courte (2 plats), ou complète. Réservé à la première
 * semaine tant qu'elle n'a pas commencé.
 */
export async function resizeFirstWeek(formData: FormData): Promise<void> {
  const { household } = await requireHousehold("/onboarding/recap");
  const ctx = await loadHouseholdContext(household.id);
  const week = ctx.weeks[0];
  const start = formData.get("start");
  if (
    household.role === "viewer" ||
    ctx.weeks.length !== 1 ||
    !week ||
    week.start_date !== start ||
    week.frozen ||
    week.start_date <= todayIn(ctx.timezone)
  )
    redirect("/semaine");
  const recipe = starterRecipe.parse(formData.get("recette"));
  const skip =
    formData.get("courte") === "1" ? shortSkip(ctx.settings.menu.skip, ctx.settings.menu.light) : null;
  const res = await generateAndStore(household.id, start, {
    ...(skip && { skip, short: true }),
    adjust: (env, drawn) => {
      const plan = withoutWeekdayPicks(drawn);
      return recipe ? pinRecipe(env, plan, recipe) : plan;
    },
  });
  revalidatePath("/semaine", "layout");
  redirect(recapUrl(start, recipe, res.ok ? (skip ? "&courte=1" : "") : "&erreur=1"));
}

/** J0 de la séquence de prise en main (SPEC_PRISE_EN_MAIN §4.5) : bienvenue avec le menu prêt ; ne bloque jamais le parcours. */
async function welcome(householdId: string, userId: string) {
  await runGettingStartedMessages((process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, ""), new Date(), {
    householdId,
    userId,
  }).catch((error) => console.error("message de bienvenue :", error));
}

/** Relance la génération de la première semaine après un échec (foyer déjà enregistré). */
export async function retryFirstWeek(recipe?: string): Promise<OnboardingResult | void> {
  const { user, household } = await requireHousehold("/onboarding");
  const row = await withSession((db) =>
    db.selectFrom("households").select("timezone").where("id", "=", household.id).executeTakeFirst(),
  );
  const start = nextMonday(todayIn(row?.timezone ?? "Europe/Paris"));
  return firstWeek(household.id, user.id, start, recipe);
}
