"use server";

import { isAPIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "kysely";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { ASSOCIATION_COOKIE, normalizeCode } from "@/lib/association-code";
import { FEATURES } from "@/lib/features";
import { starterRecipe } from "@/lib/onboarding";
import { safeNext } from "@/lib/redirect";
import { auth } from "@/server/auth";
import { approvedAssociation } from "@/server/associations";
import { withAdmin } from "@/server/db";
import { allow, clientIp } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import { hasAcceptedTerms, recordTermsAcceptance } from "@/server/terms";

export type LoginState =
  { status: "idle" } | { status: "sent"; email: string } | { status: "error"; message: string };

const emailSchema = z.object({
  email: z.email().max(254),
  next: z.string().optional(),
});

/** Saisie renvoyée au formulaire après une erreur : tout sauf le mot de passe. */
export type SignupFields = { email?: string; code?: string; terms?: boolean; news?: boolean };

/** Champ en cause : le formulaire y écrit le message et le fait trembler. */
type AuthFieldName = "email" | "password" | "code";

/** Résultat des formulaires à mot de passe : `verify` quand un lien de confirmation vient de partir. */
export type PasswordState =
  | { status: "idle" }
  | { status: "error"; message: string; field?: AuthFieldName; fields?: SignupFields }
  | { status: "verify"; email: string; next: string; fields: SignupFields; unsent?: boolean }
  | { status: "sent"; email: string }
  | { status: "done" };

/** Échec inattendu (base ou envoi en panne) : noté dans le journal, l'écran ne dit que « réessaie ». */
const logFailure = (what: string, e: unknown) => console.error(`[auth] ${what} :`, e);

const emailField = z.string().trim().toLowerCase().pipe(z.email().max(254));
const passwordField = z.string().min(8).max(128);

const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1).max(128),
  remember: z.string().optional(),
  next: z.string().optional(),
});

/** Connexion par e-mail et mot de passe ; sans la case « Se souvenir de moi », la session s'arrête avec le navigateur. */
export async function signInWithPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { status: "error", message: fr.login.badCredentials, field: "password" };
  const { email, password, remember } = parsed.data;
  const fields = { email };

  // 10 essais par quart d'heure et par adresse, et par adresse IP : freine la devinette de mots de passe.
  const ip = await clientIp();
  if (!allow(`pwlogin:${email}`, 10, 900_000) || !allow(`pwlogin-ip:${ip}`, 30, 900_000))
    return { status: "error", message: fr.login.tooManyLogins, fields };

  const next = safeNext(parsed.data.next ?? "/semaine");
  try {
    await auth().api.signInEmail({
      body: { email, password, rememberMe: remember === "on", callbackURL: next },
      headers: await headers(),
    });
  } catch (e) {
    // `isAPIError` et non `instanceof` : Next embarque deux copies de la librairie, donc deux classes APIError.
    const code = isAPIError(e) ? e.statusCode : undefined;
    if (code === 401) return { status: "error", message: fr.login.badCredentials, field: "password", fields };
    // 403 : bon mot de passe, adresse pas encore confirmée.
    if (code === 403) {
      try {
        await sendConfirmation(email, next);
      } catch (sendError) {
        logFailure("envoi de la confirmation", sendError);
        return { status: "error", message: fr.login.notVerifiedUnsent, fields };
      }
      return { status: "error", message: fr.login.notVerified, fields };
    }
    logFailure("connexion", e);
    return { status: "error", message: fr.login.failed, fields };
  }
  redirect(next);
}

const signupSchema = z.object({
  email: emailField,
  password: passwordField,
  code: z.string().optional(),
  news: z.string().optional(),
  terms: z.literal("on"),
  next: z.string().optional(),
});

/** Inscription par e-mail et mot de passe : le compte s'ouvre une fois l'adresse confirmée par le lien reçu. */
export async function signUpWithPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const raw = Object.fromEntries(formData);
  const fields: SignupFields = {
    email: String(raw.email ?? ""),
    code: String(raw.code ?? ""),
    terms: raw.terms === "on",
    news: raw.news === "on",
  };
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) {
    const invalid = new Set(parsed.error.issues.map((i) => i.path[0]));
    return {
      status: "error",
      message: invalid.has("terms")
        ? fr.login.termsRequired
        : invalid.has("email")
          ? fr.login.invalidEmail
          : fr.login.passwordTooShort,
      field: (["email", "password"] as const).find((f) => !invalid.has("terms") && invalid.has(f)),
      fields,
    };
  }
  const { email, password, news } = parsed.data;
  if (!allow(`signup-ip:${await clientIp()}`, 10, 3_600_000))
    return { status: "error", message: fr.login.tooManyAttempts, fields };

  // Un code saisi doit désigner une association approuvée : sinon on le dit, plutôt que de l'ignorer en silence.
  const code = normalizeCode(parsed.data.code ?? "");
  const association = code ? await approvedAssociation(code) : null;
  if (code && !association) return { status: "error", message: fr.login.codeUnknown, field: "code", fields };

  const next = safeNext(parsed.data.next ?? "/onboarding", "/onboarding");
  let unsent = false;
  try {
    const res = await auth().api.signUpEmail({
      // Le prénom est demandé une seule fois, à l'étape Foyer de l'onboarding.
      body: { name: "", email, password, callbackURL: next },
      headers: await headers(),
    });
    // Adresse déjà inscrite : Better Auth renvoie un compte fictif, absent de la base. L'écran reste le même (ne pas
    // révéler l'existence du compte), l'explication part par e-mail.
    const created = await withAdmin((db) =>
      db.selectFrom("auth.users").select("id").where("id", "=", res.user.id).executeTakeFirst(),
    );
    if (created) {
      await recordTermsAcceptance(res.user.id);
      if (news === "on") await enableMarketingEmails(res.user.id);
    }
    const send = async () => {
      if (created) await sendConfirmation(email, next);
      else if (allow(`existing:${email}`, 3, 3_600_000)) await sendExistingAccountLink(email, next);
    };
    await atLeastOneSecond(send()).catch((e) => {
      logFailure("envoi du lien d'inscription", e);
      unsent = true;
    });
  } catch (e) {
    logFailure("inscription", e);
    return { status: "error", message: fr.login.signupFailed, fields };
  }
  if (association) {
    (await cookies()).set(ASSOCIATION_COOKIE, association.code, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return { status: "verify", email, next, fields, unsent };
}

/** Durée plancher : le temps de réponse ne doit pas dire si l'adresse a un compte. */
const atLeastOneSecond = (send: Promise<void>) => Promise.all([send, new Promise((r) => setTimeout(r, 1000))]);

/** E-mail de confirmation de l'adresse ; échoue si l'envoi échoue. */
async function sendConfirmation(email: string, next: string) {
  await auth().api.sendVerificationEmail({ body: { email, callbackURL: next }, headers: await headers() });
}

async function enableMarketingEmails(userId: string) {
  await withAdmin((db) =>
    db
      .updateTable("user_settings")
      .set({ notifications: sql`notifications || '{"marketingEmails": true}'::jsonb` })
      .where("user_id", "=", userId)
      .execute(),
  );
}

/** E-mail « tu as déjà un compte » : lien de connexion (lien magique, donc valable aussi pour un compte non confirmé). */
async function sendExistingAccountLink(email: string, next: string) {
  await auth().api.signInMagicLink({
    body: { email, callbackURL: next, errorCallbackURL: errorUrl(next), metadata: { existingAccount: true } },
    headers: await headers(),
  });
}

const resendSchema = z.object({ email: emailField, next: z.string().optional() });

/** « Renvoyer le lien » de l'écran « Vérifie ta boîte mail » : même réponse que l'adresse ait un compte ou non. */
export async function resendSignupLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = resendSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: fr.login.invalidEmail };
  const { email } = parsed.data;
  if (!allow(`resend:${email}`, 3, 3_600_000) || !allow(`resend-ip:${await clientIp()}`, 20, 3_600_000))
    return { status: "error", message: fr.login.tooMany };
  const next = safeNext(parsed.data.next, "/onboarding");
  const send = async () => {
    const user = await withAdmin((db) =>
      db.selectFrom("auth.users").select("email_verified").where("email", "=", email).executeTakeFirst(),
    );
    if (user?.email_verified) await sendExistingAccountLink(email, next);
    else await sendConfirmation(email, next);
  };
  try {
    await atLeastOneSecond(send());
  } catch (e) {
    logFailure("renvoi du lien", e);
    return { status: "error", message: fr.login.unsent };
  }
  return { status: "sent", email };
}

const forgotSchema = z.object({ email: emailField });

/** Demande de réinitialisation : la réponse est la même que l'adresse ait un compte ou non. */
export async function requestPasswordReset(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const parsed = forgotSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: fr.login.invalidEmail };
  const { email } = parsed.data;
  if (!allow(`reset-ip:${await clientIp()}`, 20, 3_600_000) || !allow(`reset:${email}`, 5, 3_600_000))
    return { status: "error", message: fr.login.tooMany };
  try {
    await auth().api.requestPasswordReset({
      body: { email, redirectTo: "/login/nouveau" },
      headers: await headers(),
    });
  } catch (e) {
    logFailure("mot de passe oublié", e);
    return { status: "error", message: fr.login.failed };
  }
  return { status: "sent", email };
}

const resetSchema = z.object({ token: z.string().min(1).max(512), password: passwordField });

/** Nouveau mot de passe, avec le jeton du lien reçu par e-mail. */
export async function resetPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const parsed = resetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: fr.login.passwordTooShort };
  try {
    await auth().api.resetPassword({ body: { newPassword: parsed.data.password, token: parsed.data.token } });
  } catch (e) {
    if (isAPIError(e)) return { status: "error", message: fr.login.resetInvalid };
    logFailure("nouveau mot de passe", e);
    return { status: "error", message: fr.errors.generic };
  }
  return { status: "done" };
}

/** En cas d'échec, Better Auth revient sur cette page avec `?error=…` (lien expiré, refus du fournisseur). */
const errorUrl = (next: string) => `/login?next=${encodeURIComponent(next)}`;

/** Lien magique par e-mail (Better Auth). */
export async function signInWithEmail(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = emailSchema.safeParse({
    email: String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return { status: "error", message: fr.login.invalidEmail };

  // 5 liens par heure et par adresse (SPEC_JANVIER §8), 20 par adresse IP : freine l'envoi en rafale, même vers des inconnus.
  if (!allow(`login-ip:${await clientIp()}`, 20, 3_600_000) || !allow(`login:${parsed.data.email}`, 5, 3_600_000))
    return { status: "error", message: fr.login.tooMany };
  const next = safeNext(parsed.data.next ?? "/semaine");
  try {
    await auth().api.signInMagicLink({
      body: { email: parsed.data.email, callbackURL: next, errorCallbackURL: errorUrl(next) },
      headers: await headers(),
    });
  } catch (e) {
    logFailure("lien de connexion", e);
    return { status: "error", message: fr.login.failed };
  }
  return { status: "sent", email: parsed.data.email };
}

const oauthSchema = z.object({
  provider: z
    .enum(["apple", "google"])
    .refine((p) => FEATURES.appleSignIn || p !== "apple")
    .refine((p) => FEATURES.googleSignIn || p !== "google"),
  next: z.string().optional(),
});

/** Connexion Apple ou Google (OAuth). */
export async function signInWithProvider(formData: FormData) {
  const parsed = oauthSchema.safeParse({
    provider: formData.get("provider"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) redirect("/login?error=provider");

  const next = safeNext(parsed.data.next ?? "/semaine");
  const result = await auth()
    .api.signInSocial({
      body: { provider: parsed.data.provider, callbackURL: next, errorCallbackURL: errorUrl(next) },
      headers: await headers(),
    })
    .catch(() => null);
  if (!result?.url) redirect("/login?error=provider");
  redirect(result.url);
}

export async function signOut() {
  await auth().api.signOut({ headers: await headers() });
  redirect("/");
}

/**
 * Écran d'accord de l'onboarding : les comptes ouverts par lien magique ou Google n'ont pas vu la case de
 * l'inscription par mot de passe ; ils acceptent les CGU ici avant de paramétrer leur foyer.
 */
export async function acceptTerms(formData: FormData) {
  const user = await requireUser("/onboarding");
  if (formData.get("terms") === "on" && !(await hasAcceptedTerms(user.id)))
    await recordTermsAcceptance(user.id);
  const recipe = starterRecipe.parse(formData.get("recette"));
  redirect(recipe ? `/onboarding?recette=${recipe}` : "/onboarding");
}
