import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { render } from "@react-email/render";
import { createElement } from "react";
import {
  AssociationApprovedEmail,
  AssociationReceivedEmail,
  AssociationRejectedEmail,
  ExistingAccountEmail,
  HouseholdInvitationEmail,
  ContactMessageEmail,
  FeedbackEmail,
  GettingStartedEmail,
  MagicLinkEmail,
  PasswordResetEmail,
  PaymentFailedEmail,
  CancellationConfirmedEmail,
  RenewalNoticeEmail,
  StatementEmail,
  TrialEndingEmail,
  VerifyEmail,
  WelcomeEmail,
} from "@/emails/templates";
import type { MessageKey } from "@/engine/getting-started-messages";
import { FEEDBACK_KEYS, type FeedbackKey } from "@/engine/feedback-emails";
import { feedbackFr } from "@/i18n/feedback-emails";
import { type MessageVars, messagesFr } from "@/i18n/getting-started-messages";
import { CONTACT_EMAIL } from "@/lib/tuto";
import { type Email, sendEmail, type SendResult } from "@/server/email";
import type { StatementInput } from "@/server/payouts";
import { formatCents } from "@/engine/payouts";

const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Jeton de désinscription : HMAC du compte, vérifiable sans stockage. */
export function unsubscribeToken(
  userId: string,
  secret = process.env.UNSUBSCRIBE_SECRET ?? process.env.CRON_SECRET ?? "",
): string {
  return createHmac("sha256", secret).update(`unsubscribe:${userId}`).digest("hex");
}

export function verifyUnsubscribeToken(userId: string, token: string, secret?: string): boolean {
  const expected = unsubscribeToken(userId, secret);
  return token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

/** `news` : e-mails d'information ; `reminders` : rappels du planificateur ; `trial` : fin d'essai. */
export type UnsubscribeList = "news" | "reminders" | "trial";

export const unsubscribeUrl = (userId: string, list: UnsubscribeList = "news") =>
  `${appUrl()}/api/unsubscribe?u=${userId}&t=${unsubscribeToken(userId)}${list === "news" ? "" : `&l=${list}`}`;

/** Lien du formulaire d'avis (docs/EMAILS_AVIS.md) : HMAC du compte et de l'e-mail, ouvert sans connexion. */
export function feedbackToken(
  userId: string,
  key: FeedbackKey,
  secret = process.env.UNSUBSCRIBE_SECRET ?? process.env.CRON_SECRET ?? "",
): string {
  return createHmac("sha256", secret).update(`feedback:${userId}:${key}`).digest("hex");
}

export function verifyFeedbackToken(
  userId: string,
  key: FeedbackKey,
  token: string,
  secret?: string,
): boolean {
  const expected = feedbackToken(userId, key, secret);
  return token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

/** Lien de formulaire d'avis valide : clé connue, compte au bon format, signature correcte. */
export const isFeedbackLink = (key: string, userId: string, token: string): key is FeedbackKey =>
  (FEEDBACK_KEYS as readonly string[]).includes(key) &&
  /^[0-9a-f-]{36}$/.test(userId) &&
  verifyFeedbackToken(userId, key as FeedbackKey, token);

export const feedbackFormUrl = (userId: string, key: FeedbackKey) =>
  `${appUrl()}/avis/${key}?u=${userId}&t=${feedbackToken(userId, key)}`;

async function build(
  to: string,
  subject: string,
  element: React.ReactElement,
  extra: Partial<Email> = {},
): Promise<Email> {
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return { to, subject, html, text, ...extra };
}

/** Lien magique de connexion (Better Auth). */
export async function sendMagicLink(to: string, url: string): Promise<SendResult> {
  return sendEmail(
    await build(to, "Ton lien de connexion à Fin Prêt", createElement(MagicLinkEmail, { url })),
  );
}

/** Confirmation de l'adresse à l'inscription par mot de passe (Better Auth). */
export async function sendVerificationEmail(to: string, url: string): Promise<SendResult> {
  return sendEmail(await build(to, "Confirme ton adresse Fin Prêt", createElement(VerifyEmail, { url })));
}

/** Réinitialisation du mot de passe (Better Auth). */
export async function sendPasswordReset(to: string, url: string): Promise<SendResult> {
  return sendEmail(
    await build(to, "Choisis un nouveau mot de passe Fin Prêt", createElement(PasswordResetEmail, { url })),
  );
}

/** Inscription tentée avec une adresse qui a déjà un compte : lien de connexion et lien de réinitialisation. */
export async function sendExistingAccount(to: string, url: string): Promise<SendResult> {
  return sendEmail(
    await build(
      to,
      "Tu as déjà un compte Fin Prêt",
      createElement(ExistingAccountEmail, { url, resetUrl: `${appUrl()}/login/oublie` }),
    ),
  );
}

export type ContactMessage = {
  name: string;
  email: string;
  audience: string;
  subject: string;
  message: string;
  details: string[];
};

/** Message du formulaire de contact : à l'équipe (CONTACT_EMAIL), réponse directe à la personne (Reply-To). */
export async function sendContactMessage(to: string, input: ContactMessage): Promise<SendResult> {
  return sendEmail(
    await build(to, `[Contact] ${input.subject}`, createElement(ContactMessageEmail, input), {
      replyTo: input.email,
    }),
  );
}

export async function sendHouseholdInvitation(
  to: string,
  householdName: string,
  token: string,
): Promise<SendResult> {
  const url = `${appUrl()}/join/${token}`;
  return sendEmail(
    await build(
      to,
      `Rejoins « ${householdName} » sur Fin Prêt`,
      createElement(HouseholdInvitationEmail, { householdName, url }),
    ),
  );
}

export async function sendWelcome(to: string, userId: string, name: string): Promise<SendResult> {
  const unsub = unsubscribeUrl(userId);
  return sendEmail(
    await build(
      to,
      "Bienvenue sur Fin Prêt",
      createElement(WelcomeEmail, { name, url: `${appUrl()}/semaine`, unsubscribeUrl: unsub }),
      {
        unsubscribeUrl: unsub,
      },
    ),
  );
}

/** Message de la séquence de prise en main (SPEC_PRISE_EN_MAIN §4.5) : désinscription en un clic obligatoire. */
export async function sendGettingStartedEmail(
  to: string,
  userId: string,
  key: MessageKey,
  vars: MessageVars,
): Promise<SendResult> {
  const copy = messagesFr[key];
  const unsub = unsubscribeUrl(userId);
  const abs = (path: string) => `${appUrl()}${path}`;
  return sendEmail(
    await build(
      to,
      copy.subject,
      createElement(GettingStartedEmail, {
        title: copy.subject,
        paragraphs: copy.paragraphs(vars),
        cta: copy.cta,
        url: abs(copy.url),
        secondary: copy.secondary && { label: copy.secondary.label, url: abs(copy.secondary.url) },
        unsubscribeUrl: unsub,
      }),
      { unsubscribeUrl: unsub },
    ),
  );
}

export async function sendTrialEnding(to: string, userId: string, days: number): Promise<SendResult> {
  const unsub = unsubscribeUrl(userId, "trial");
  return sendEmail(
    await build(
      to,
      days === 0
        ? "Ton essai Fin Prêt se termine aujourd'hui"
        : `Ton essai Fin Prêt se termine dans ${days} jours`,
      createElement(TrialEndingEmail, { days, url: `${appUrl()}/abonnement`, unsubscribeUrl: unsub }),
      { unsubscribeUrl: unsub },
    ),
  );
}

/** Reconduction de l'abonnement annuel (L215-1) : transactionnel, sans lien de désinscription. */
export async function sendRenewalNotice(
  to: string,
  renewalDate: string,
  priceCents: number,
): Promise<SendResult> {
  return sendEmail(
    await build(
      to,
      `Ton abonnement Fin Prêt sera reconduit le ${renewalDate}`,
      createElement(RenewalNoticeEmail, {
        renewalDate,
        price: formatCents(priceCents),
        url: `${appUrl()}/settings/subscription`,
      }),
    ),
  );
}

/** Confirmation de résiliation (L215-1-1) : transactionnel, sans lien de désinscription. */
export async function sendCancellationConfirmed(
  to: string,
  receivedOn: string,
  endDate: string,
): Promise<SendResult> {
  return sendEmail(
    await build(
      to,
      `Résiliation confirmée : ton abonnement Fin Prêt prend fin le ${endDate}`,
      createElement(CancellationConfirmedEmail, {
        receivedOn,
        endDate,
        url: `${appUrl()}/settings/subscription`,
      }),
    ),
  );
}

export async function sendPaymentFailed(to: string): Promise<SendResult> {
  return sendEmail(
    await build(
      to,
      "Ton paiement Fin Prêt n'a pas abouti",
      createElement(PaymentFailedEmail, { url: `${appUrl()}/abonnement` }),
    ),
  );
}

export async function sendAssociationReceived(to: string, name: string): Promise<SendResult> {
  return sendEmail(
    await build(
      to,
      "Demande reçue : Fin Prêt pour votre association",
      createElement(AssociationReceivedEmail, { name }),
    ),
  );
}

export async function sendAssociationApproved(to: string, name: string, code: string): Promise<SendResult> {
  return sendEmail(
    await build(
      to,
      `${name} est validée sur Fin Prêt`,
      createElement(AssociationApprovedEmail, { name, code, url: `${appUrl()}/asso` }),
    ),
  );
}

export async function sendAssociationRejected(to: string, name: string, reason: string): Promise<SendResult> {
  return sendEmail(
    await build(
      to,
      "Votre demande Fin Prêt n'a pas pu être validée",
      createElement(AssociationRejectedEmail, { name, reason }),
    ),
  );
}

/** Relevé trimestriel : e-mail au bureau avec le PDF en pièce jointe (versement prêt ou payé). */
export async function sendStatement(
  input: StatementInput,
  pdf: Buffer | null,
  paid = false,
): Promise<SendResult> {
  if (!input.associationEmail) return { ok: false, reason: "failed" };
  return sendEmail(
    await build(
      input.associationEmail,
      `Relevé Fin Prêt ${input.quarter}`,
      createElement(StatementEmail, {
        name: input.associationName,
        quarter: input.quarter,
        amount: formatCents(input.amountCents),
        paid,
      }),
      pdf ? { attachments: [{ filename: `releve-${input.quarter}.pdf`, content: pdf }] } : {},
    ),
  );
}

/** Collecte d'avis (docs/EMAILS_AVIS.md) : on y répond directement, la réponse arrive à l'équipe (CONTACT_EMAIL). */
export async function sendFeedbackEmail(
  to: string,
  userId: string,
  key: FeedbackKey,
  name: string,
): Promise<SendResult> {
  const copy = feedbackFr[key];
  const unsub = unsubscribeUrl(userId);
  return sendEmail(
    await build(
      to,
      copy.subject,
      createElement(FeedbackEmail, {
        preview: copy.preview,
        badge: copy.badge,
        title: copy.subject,
        name,
        intro: copy.intro,
        form: { label: copy.formLabel, url: feedbackFormUrl(userId, key) },
        outro: copy.outro,
        cta: copy.cta && { label: copy.cta.label, url: `${appUrl()}${copy.cta.url}` },
        unsubscribeUrl: unsub,
      }),
      { unsubscribeUrl: unsub, replyTo: process.env.CONTACT_EMAIL ?? CONTACT_EMAIL },
    ),
  );
}
