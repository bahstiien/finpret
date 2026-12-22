import { beforeEach, describe, expect, it, vi } from "vitest";
import { type OnboardingDraft, onboardingDefaults } from "./onboarding";
import { clearDraft, readDraft, saveDraft } from "./onboarding-draft";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

const draft = (): OnboardingDraft => {
  const data = onboardingDefaults("Camille");
  // En cours de saisie : prénom, naissance et nom du foyer encore vides.
  data.household.members.push({
    name: "",
    kind: "child",
    birthdate: null,
    schoolId: null,
    canteenDays: [1, 2, 4, 5],
  });
  data.diet.allergens = ["gluten"];
  return {
    user: "u1",
    screen: "restrictions",
    nameTouched: false,
    data,
    answers: {
      lunch: "certains",
      lunchDays: [1, 3],
      dinner: "oui",
      dinnerDays: [1, 2, 3, 4, 5],
      away: [{ lunch: true, dinner: false }],
      moment: "samedi",
      precise: false,
    },
  };
};

describe("brouillon de l'onboarding", () => {
  it("rend au même compte ses réponses et son étape, même incomplètes", async () => {
    saveDraft(draft());
    expect(await readDraft("u1")).toEqual(draft());
  });

  it("ne montre rien à un autre compte, et efface le brouillon", async () => {
    saveDraft(draft());
    expect(await readDraft("u2")).toBeNull();
    expect(store.size).toBe(0);
  });

  it.each([
    ["JSON coupé", '{"user":"u1","da'],
    ["autre forme", '{"user":"u1"}'],
    ["valeur inconnue", JSON.stringify({ ...draft(), screen: "generating" })],
  ])("repart de zéro si le contenu est invalide : %s", async (_, raw) => {
    store.set("fp:onboarding", raw);
    expect(await readDraft("u1")).toBeNull();
    expect(store.size).toBe(0);
  });

  it("s'efface, et ne casse rien si le stockage est refusé", async () => {
    saveDraft(draft());
    clearDraft();
    expect(store.size).toBe(0);
    vi.stubGlobal("sessionStorage", undefined);
    expect(() => saveDraft(draft())).not.toThrow();
    expect(() => clearDraft()).not.toThrow();
    expect(await readDraft("u1")).toBeNull();
  });
});
