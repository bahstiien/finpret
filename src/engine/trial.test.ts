import { describe, expect, it } from "vitest";
import { checkoutTrialEnd, offerTrialEnd, trialDaysLeft, trialLastDay, trialReminderDue } from "./trial";

const TZ = "Europe/Paris";

describe("fin d'essai", () => {
  it("compte les jours à la date locale du foyer", () => {
    // 10 h à Paris le 10 janvier (09:00 UTC).
    const now = new Date("2027-01-10T09:00:00Z");
    expect(trialDaysLeft("2027-01-13T12:00:00Z", TZ, now)).toBe(3);
    expect(trialDaysLeft("2027-01-10T23:30:00Z", TZ, now)).toBe(1);
    expect(trialDaysLeft("2027-01-10T11:00:00Z", TZ, now)).toBe(0);
    expect(trialDaysLeft("2027-01-08T11:00:00Z", TZ, now)).toBe(-2);
  });
  it("rappelle à J-3 et J0, à 10 h, une seule fenêtre de 15 minutes", () => {
    const end = "2027-01-13T12:00:00Z";
    expect(trialReminderDue(end, TZ, new Date("2027-01-10T09:05:00Z"))).toBe(3);
    expect(trialReminderDue(end, TZ, new Date("2027-01-13T09:00:00Z"))).toBe(0);
  });
  it("ne rappelle ni à une autre heure, ni un autre jour", () => {
    const end = "2027-01-13T12:00:00Z";
    expect(trialReminderDue(end, TZ, new Date("2027-01-10T09:15:00Z"))).toBeNull();
    expect(trialReminderDue(end, TZ, new Date("2027-01-10T10:00:00Z"))).toBeNull();
    expect(trialReminderDue(end, TZ, new Date("2027-01-11T09:00:00Z"))).toBeNull();
    expect(trialReminderDue(end, TZ, new Date("2027-01-14T09:00:00Z"))).toBeNull();
  });
  it("n'annonce pas « se termine aujourd'hui » pour un essai déjà fini à 10 h", () => {
    // Fin à 8 h à Paris (07:00 UTC) : le rappel J0 de 10 h arriverait après la fin.
    expect(trialReminderDue("2027-01-13T07:00:00Z", TZ, new Date("2027-01-13T09:00:00Z"))).toBeNull();
  });
});

describe("checkoutTrialEnd", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  it("reporte la fin d'essai en secondes Unix", () => {
    expect(checkoutTrialEnd("2026-12-20T12:00:00Z", now)).toBe(Date.parse("2026-12-20T12:00:00Z") / 1000);
  });
  it("ignore un essai absent, échu, trop proche (< 48 h) ou trop lointain (> 730 j)", () => {
    expect(checkoutTrialEnd(null, now)).toBeNull();
    expect(checkoutTrialEnd("2026-12-01T00:00:00Z", now)).toBeNull();
    expect(checkoutTrialEnd("2026-12-10T12:00:00Z", now)).toBeNull();
    expect(checkoutTrialEnd("2029-01-01T00:00:00Z", now)).toBeNull();
  });
});

describe("affichage de l'essai et du premier prélèvement", () => {
  const now = new Date("2026-12-28T12:00:00Z");
  const trial = { plan: "trial", trialEndsAt: "2027-01-10T19:00:00Z" };
  it("donne le dernier jour à la date du foyer, et rien si l'essai est fini ou remplacé par un abonnement", () => {
    expect(trialLastDay(trial, TZ, now)).toBe("2027-01-10");
    expect(trialLastDay({ ...trial, trialEndsAt: "2027-01-11T01:00:00Z" }, "America/Martinique", now)).toBe("2027-01-10");
    expect(trialLastDay(trial, TZ, new Date("2027-01-10T19:00:01Z"))).toBeNull();
    expect(trialLastDay({ ...trial, plan: "monthly" }, TZ, now)).toBeNull();
  });
  it("reporte le prélèvement seulement pendant l'essai", () => {
    expect(offerTrialEnd(trial, now)).toBe(Date.parse(trial.trialEndsAt) / 1000);
    expect(offerTrialEnd(trial, new Date("2027-01-09T12:00:00Z"))).toBeNull();
    expect(offerTrialEnd({ ...trial, plan: "free" }, now)).toBeNull();
  });
});
