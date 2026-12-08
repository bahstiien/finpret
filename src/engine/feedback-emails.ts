/**
 * E-mails de collecte d'avis (docs/EMAILS_AVIS.md) : règle d'envoi pure. TypeScript pur (CLAUDE.md, règle 2).
 * - `no_session` : compte créé il y a 3 jours, aucune session commencée dans ses foyers ;
 * - `session_1` : 2 jours après la première session terminée (J+1 est pris par `session_after` de la prise en main) ;
 * - `session_10` : le lendemain de la 10e session terminée ;
 * - `no_session_30` : compte créé il y a 30 jours, toujours aucune session commencée.
 * Chaque message a une fenêtre de rattrapage : un compte ancien ne reçoit pas de message en retard au déploiement.
 */
import { addDays, timeIn, todayIn } from "@/lib/dates";

export const FEEDBACK_KEYS = ["no_session", "session_1", "session_10", "no_session_30"] as const;
export type FeedbackKey = (typeof FEEDBACK_KEYS)[number];

/** Envoi à partir de 10 h, heure du foyer. */
export const FEEDBACK_TIME = "10:00";
/** Jours de retard tolérés après le jour prévu. */
export const CATCH_UP_DAYS = 4;
/** Relance des comptes qui n'ont jamais commencé de session. */
export const NO_SESSION_LATE_DAYS = 30;

export type FeedbackInput = {
  now: Date;
  tz: string;
  signupAt: string;
  sessionStarted: boolean;
  /** Fins de session (`session_done`) des foyers du compte, dans n'importe quel ordre. */
  sessionsDone: string[];
  sent: ReadonlySet<FeedbackKey>;
};

export function feedbackDue(i: FeedbackInput): FeedbackKey | null {
  if (timeIn(i.tz, i.now) < FEEDBACK_TIME) return null;
  const today = todayIn(i.tz, i.now);
  const dayOf = (iso: string) => todayIn(i.tz, new Date(iso));
  const inWindow = (dueDay: string) => today >= dueDay && today <= addDays(dueDay, CATCH_UP_DAYS);
  const done = [...i.sessionsDone].sort();

  const idle = !i.sessionStarted && !done.length;
  const due: Record<FeedbackKey, boolean> = {
    no_session: idle && inWindow(addDays(dayOf(i.signupAt), 3)),
    no_session_30: idle && inWindow(addDays(dayOf(i.signupAt), NO_SESSION_LATE_DAYS)),
    session_1: done.length >= 1 && inWindow(addDays(dayOf(done[0]!), 2)),
    session_10: done.length >= 10 && inWindow(addDays(dayOf(done[9]!), 1)),
  };
  return FEEDBACK_KEYS.find((k) => due[k] && !i.sent.has(k)) ?? null;
}
