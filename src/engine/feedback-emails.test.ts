import { describe, expect, it } from "vitest";
import { type FeedbackInput, feedbackDue } from "./feedback-emails";

// Europe/Paris en hiver (UTC+1) : inscription le lundi 4 janvier 2027.
const base: FeedbackInput = {
  now: new Date("2027-01-07T10:00:00Z"),
  tz: "Europe/Paris",
  signupAt: "2027-01-04T09:00:00Z",
  sessionStarted: false,
  sessionsDone: [],
  sent: new Set(),
};
const at = (iso: string) => new Date(iso);
const sessions = (n: number) =>
  Array.from({ length: n }, (_, k) => `2027-01-${String(10 + k).padStart(2, "0")}T15:00:00Z`);

describe("feedbackDue", () => {
  it("no_session : J+3 à 10 h, pas avant", () => {
    expect(feedbackDue(base)).toBe("no_session");
    expect(feedbackDue({ ...base, now: at("2027-01-07T08:59:00Z") })).toBeNull();
    expect(feedbackDue({ ...base, now: at("2027-01-06T12:00:00Z") })).toBeNull();
  });
  it("no_session : rattrapage limité à 4 jours", () => {
    expect(feedbackDue({ ...base, now: at("2027-01-11T12:00:00Z") })).toBe("no_session");
    expect(feedbackDue({ ...base, now: at("2027-01-12T12:00:00Z") })).toBeNull();
  });
  it("no_session : pas si une session a été commencée ou s'il est déjà envoyé", () => {
    expect(feedbackDue({ ...base, sessionStarted: true })).toBeNull();
    expect(feedbackDue({ ...base, sent: new Set(["no_session"]) })).toBeNull();
  });
  it("no_session_30 : un mois après l'inscription si aucune session, une seule fois", () => {
    const late = { ...base, sent: new Set(["no_session"] as const) };
    expect(feedbackDue({ ...late, now: at("2027-02-02T12:00:00Z") })).toBeNull();
    expect(feedbackDue({ ...late, now: at("2027-02-03T12:00:00Z") })).toBe("no_session_30");
    expect(feedbackDue({ ...late, now: at("2027-02-08T12:00:00Z") })).toBeNull();
    expect(feedbackDue({ ...late, sessionStarted: true, now: at("2027-02-03T12:00:00Z") })).toBeNull();
    expect(
      feedbackDue({
        ...late,
        sent: new Set(["no_session", "no_session_30"] as const),
        now: at("2027-02-03T12:00:00Z"),
      }),
    ).toBeNull();
  });
  it("session_1 : deux jours après la première session", () => {
    const i = { ...base, sessionStarted: true, sessionsDone: ["2027-01-10T15:00:00Z"] };
    expect(feedbackDue({ ...i, now: at("2027-01-11T12:00:00Z") })).toBeNull();
    expect(feedbackDue({ ...i, now: at("2027-01-12T12:00:00Z") })).toBe("session_1");
  });
  it("session_10 : le lendemain de la 10e session, quel que soit l'ordre", () => {
    const i = {
      ...base,
      sessionStarted: true,
      sessionsDone: sessions(10).reverse(),
      sent: new Set(["session_1"] as const),
    };
    expect(feedbackDue({ ...i, now: at("2027-01-19T12:00:00Z") })).toBeNull();
    expect(feedbackDue({ ...i, now: at("2027-01-20T12:00:00Z") })).toBe("session_10");
    expect(feedbackDue({ ...i, sessionsDone: sessions(9), now: at("2027-01-20T12:00:00Z") })).toBeNull();
  });
});
