import { describe, expect, it } from "vitest";
import { FEEDBACK_KEYS } from "@/engine/feedback-emails";
import { FEEDBACK_FORMS, parseAnswers, summarizeQuestion } from "./feedback-form";

const form = (fields: Record<string, string | string[]>) => (name: string) => {
  const v = fields[name];
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
};
const q10 = FEEDBACK_FORMS.session_10.questions;

describe("parseAnswers", () => {
  it("garde les réponses valides, ignore les valeurs inconnues", () => {
    const r = parseAnswers(
      q10,
      form({
        change: ["temps", "pirate", "temps"],
        nps: "9",
        appel: "peut-être",
        manque: "  Les courses  ",
        arret: "",
      }),
    );
    expect(r).toEqual({ ok: true, answers: { change: ["temps"], nps: 9, manque: "Les courses" } });
  });

  it("refuse une réponse sans question obligatoire ou hors échelle", () => {
    expect(parseAnswers(q10, form({ nps: "11" }))).toEqual({ ok: false, missing: ["nps"] });
    expect(parseAnswers(FEEDBACK_FORMS.no_session.questions, form({ frein: "x" }))).toEqual({
      ok: false,
      missing: ["frein"],
    });
  });

  it("des identifiants uniques dans chaque formulaire", () => {
    for (const key of FEEDBACK_KEYS) {
      const ids = FEEDBACK_FORMS[key].questions.map((q) => q.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe("summarizeQuestion", () => {
  it("NPS : promoteurs moins détracteurs, moyenne et répartition", () => {
    const nps = q10.find((q) => q.id === "nps")!;
    const s = summarizeQuestion(nps, [{ nps: 10 }, { nps: 9 }, { nps: 7 }, { nps: 3 }, {}]);
    expect(s).toMatchObject({ type: "scale", answered: 4, avg: 7.3, nps: 25 });
    expect(s.type === "scale" && s.dist[10]).toBe(1);
  });

  it("choix multiples et oui/non comptés par option", () => {
    const change = q10.find((q) => q.id === "change")!;
    const s = summarizeQuestion(change, [{ change: ["temps", "gaspi"] }, { change: ["temps"] }]);
    expect(s.type === "counts" && s.items.find((i) => i.v === "temps")?.n).toBe(2);
    const appel = summarizeQuestion(
      q10.find((q) => q.id === "appel")!,
      [{ appel: "oui" }, { appel: "non" }, {}],
    );
    expect(appel).toMatchObject({
      answered: 2,
      items: [
        { v: "oui", n: 1 },
        { v: "non", n: 1 },
      ],
    });
  });
});
