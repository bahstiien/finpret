/**
 * Formulaires d'avis (docs/EMAILS_AVIS.md) : questions de chaque e-mail, lecture d'une réponse envoyée et synthèse
 * pour le back-office (/admin/avis). TypeScript pur : partagé par la page publique, l'action serveur et l'admin.
 * Les réponses stockent les `v` des options (stables), jamais leurs libellés.
 */
import type { FeedbackKey } from "@/engine/feedback-emails";

type Option = { v: string; label: string };
export type Question =
  | { id: string; type: "choice"; label: string; options: Option[]; required?: boolean }
  | { id: string; type: "multi"; label: string; options: Option[] }
  | { id: string; type: "scale"; label: string; minLabel: string; maxLabel: string; required?: boolean }
  | { id: string; type: "yesno"; label: string }
  | { id: string; type: "text"; label: string; placeholder?: string };

export type Answers = Record<string, string | string[] | number>;

export const TEXT_MAX = 2000;

export const FEEDBACK_FORMS: Record<FeedbackKey, { title: string; lead: string; questions: Question[] }> = {
  no_session: {
    title: "Qu'est-ce qui t'a arrêté ?",
    lead: "Une minute, et ça décide directement de ce qu'on améliore.",
    questions: [
      {
        id: "frein",
        type: "choice",
        label: "Qu'est-ce qui t'a freiné pour ta première session ?",
        required: true,
        options: [
          { v: "temps", label: "Pas encore eu le temps, j'attends le bon week-end" },
          { v: "recettes", label: "Les recettes ne me tentaient pas, ou ne collaient pas à mon foyer" },
          { v: "duree", label: "Cuisiner 2 h 30 d'affilée, ça me fait un peu peur" },
          { v: "compris", label: "Je n'ai pas bien compris par où commencer" },
          { v: "prix", label: "Le prix de l'abonnement après l'essai" },
          { v: "autre", label: "Autre chose" },
        ],
      },
      { id: "precision", type: "text", label: "Tu veux en dire plus ?", placeholder: "Deux mots suffisent." },
    ],
  },
  session_1: {
    title: "Alors, ce premier dimanche ?",
    lead: "3 questions, 1 minute. Ça nous aide à rendre la prochaine session plus simple.",
    questions: [
      {
        id: "duree",
        type: "choice",
        label: "Combien de temps ça t'a pris, à peu près ? (on annonce 2 h 30)",
        required: true,
        options: [
          { v: "lt2", label: "Moins de 2 h" },
          { v: "2-2h30", label: "Entre 2 h et 2 h 30" },
          { v: "2h30-3h30", label: "Entre 2 h 30 et 3 h 30" },
          { v: "gt3h30", label: "Plus de 3 h 30" },
        ],
      },
      {
        id: "penible",
        type: "choice",
        label: "Le moment le plus pénible ?",
        options: [
          { v: "courses", label: "Les courses" },
          { v: "preparation", label: "La préparation" },
          { v: "etapes", label: "Suivre les étapes" },
          { v: "vaisselle", label: "La vaisselle" },
          { v: "boites", label: "Le rangement en boîtes" },
          { v: "rien", label: "Rien de pénible" },
        ],
      },
      {
        id: "changer",
        type: "text",
        label: "Une chose que tu changerais dans l'appli ou dans les recettes ?",
      },
    ],
  },
  no_session_30: {
    title: "Qu'est-ce qui coince ?",
    lead: "Deux questions, une minute. Tes réponses décident de ce qu'on améliore.",
    questions: [
      {
        id: "frein",
        type: "choice",
        label: "Qu'est-ce qui t'a tenu éloigné de ta première session ?",
        required: true,
        options: [
          { v: "temps", label: "Le temps : jamais le bon week-end" },
          { v: "recettes", label: "Les recettes ne me tentaient pas, ou ne collaient pas à mon foyer" },
          { v: "duree", label: "Cuisiner 2 h 30 d'affilée, ça me fait un peu peur" },
          { v: "compris", label: "Je n'ai pas bien compris par où commencer" },
          { v: "prix", label: "Le prix de l'abonnement" },
          { v: "ailleurs", label: "J'ai trouvé une autre solution" },
          { v: "autre", label: "Autre chose" },
        ],
      },
      { id: "revenir", type: "text", label: "Qu'est-ce qui te donnerait envie de t'y mettre ?" },
      { id: "aide", type: "yesno", label: "Veux-tu qu'on prépare ta première semaine ensemble ?" },
    ],
  },
  session_10: {
    title: "10 sessions, on peut en parler ?",
    lead: "Tu connais l'appli mieux que personne : ton avis compte encore plus maintenant.",
    questions: [
      {
        id: "change",
        type: "multi",
        label: "Qu'est-ce que Fin Prêt a changé dans tes semaines ?",
        options: [
          { v: "temps", label: "Du temps gagné" },
          { v: "budget", label: "Des économies" },
          { v: "charge", label: "Moins de charge mentale" },
          { v: "gaspi", label: "Moins de gaspillage" },
          { v: "mieux", label: "On mange mieux" },
        ],
      },
      {
        id: "manque",
        type: "text",
        label: "Qu'est-ce qui te manquerait le plus si l'appli disparaissait demain ?",
      },
      { id: "arret", type: "text", label: "Qu'est-ce qui pourrait te faire arrêter ?" },
      {
        id: "nps",
        type: "scale",
        label: "De 0 à 10, recommanderais-tu Fin Prêt à un proche ?",
        minLabel: "Pas du tout",
        maxLabel: "Sans hésiter",
        required: true,
      },
      {
        id: "appel",
        type: "yesno",
        label: "Accepterais-tu un appel de 15 minutes pour en parler de vive voix ?",
      },
    ],
  },
};

/** Lit les champs envoyés (`get(name)` rend toutes les valeurs du champ). Ignore ce qui ne correspond à rien. */
export function parseAnswers(
  questions: Question[],
  get: (name: string) => string[],
): { ok: true; answers: Answers } | { ok: false; missing: string[] } {
  const answers: Answers = {};
  for (const q of questions) {
    const raw = get(q.id).map((s) => s.trim());
    const known = (v: string) => "options" in q && q.options.some((o) => o.v === v);
    if (q.type === "choice" && raw[0] && known(raw[0])) answers[q.id] = raw[0];
    if (q.type === "multi") {
      const picked = [...new Set(raw.filter(known))];
      if (picked.length) answers[q.id] = picked;
    }
    if (q.type === "scale" && /^(10|[0-9])$/.test(raw[0] ?? "")) answers[q.id] = Number(raw[0]);
    if (q.type === "yesno" && (raw[0] === "oui" || raw[0] === "non")) answers[q.id] = raw[0];
    if (q.type === "text" && raw[0]) answers[q.id] = raw[0].slice(0, TEXT_MAX);
  }
  const missing = questions
    .filter((q) => "required" in q && q.required && !(q.id in answers))
    .map((q) => q.id);
  return missing.length ? { ok: false, missing } : { ok: true, answers };
}

export type QuestionSummary =
  | { type: "counts"; answered: number; items: { v: string; label: string; n: number }[] }
  | { type: "scale"; answered: number; avg: number | null; nps: number | null; dist: number[] }
  | { type: "text"; answered: number };

/** Synthèse d'une question sur toutes les réponses : répartition, moyenne et NPS, ou nombre de textes. */
export function summarizeQuestion(q: Question, rows: Answers[]): QuestionSummary {
  const values = rows.map((r) => r[q.id]).filter((v) => v !== undefined);
  if (q.type === "scale") {
    const nums = values.filter((v): v is number => typeof v === "number");
    const dist = Array.from({ length: 11 }, (_, i) => nums.filter((n) => n === i).length);
    if (!nums.length) return { type: "scale", answered: 0, avg: null, nps: null, dist };
    const promoters = nums.filter((n) => n >= 9).length;
    const detractors = nums.filter((n) => n <= 6).length;
    return {
      type: "scale",
      answered: nums.length,
      avg: Math.round((nums.reduce((s, n) => s + n, 0) / nums.length) * 10) / 10,
      nps: Math.round(((promoters - detractors) / nums.length) * 100),
      dist,
    };
  }
  if (q.type === "text") return { type: "text", answered: values.length };
  const options =
    q.type === "yesno"
      ? [
          { v: "oui", label: "Oui" },
          { v: "non", label: "Non" },
        ]
      : q.options;
  const flat = values.flatMap((v) => (Array.isArray(v) ? v : [String(v)]));
  return {
    type: "counts",
    answered: values.length,
    items: options.map((o) => ({ ...o, n: flat.filter((v) => v === o.v).length })),
  };
}

/** Libellé lisible d'une réponse (fiche d'une réponse dans le back-office). */
export function answerLabel(q: Question, value: Answers[string] | undefined): string | null {
  if (value === undefined) return null;
  if (q.type === "choice" || q.type === "multi") {
    const list = Array.isArray(value) ? value : [String(value)];
    return list.map((v) => q.options.find((o) => o.v === v)?.label ?? v).join(", ");
  }
  if (q.type === "yesno") return value === "oui" ? "Oui" : "Non";
  return String(value);
}
