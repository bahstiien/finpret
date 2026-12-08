import type { FeedbackKey } from "@/engine/feedback-emails";

/**
 * Textes des e-mails de collecte d'avis (docs/EMAILS_AVIS.md). Le bouton ouvre le formulaire (/avis/[clé]) ; les
 * questions sont dans src/lib/feedback-form.ts. Répondre à l'e-mail reste possible : Reply-To vers l'équipe.
 */
export type FeedbackCopy = {
  subject: string;
  preview: string;
  badge: string;
  intro: string[];
  formLabel: string;
  outro: string[];
  cta?: { label: string; url: string };
};

export const feedbackFr: Record<FeedbackKey, FeedbackCopy> = {
  no_session: {
    subject: "Qu'est-ce qui t'a arrêté ?",
    preview: "Une réponse en un clic, ça m'aide énormément.",
    badge: "TON AVIS",
    intro: [
      "Tu as créé ton compte Fin Prêt il y a quelques jours, et ta première session de cuisine t'attend. Chacun son rythme, c'est très bien.",
      "Si quelque chose t'a freiné, j'aimerais vraiment le savoir. Un clic suffit :",
    ],
    formLabel: "Dire ce qui m'a freiné",
    outro: [
      "Je lis toutes les réponses moi-même, et elles décident directement de ce qu'on améliore.",
      "Si tu veux te lancer, ta semaine t'attend :",
    ],
    cta: { label: "Choisir mon premier menu", url: "/semaine" },
  },
  session_1: {
    subject: "Alors, ce premier dimanche ?",
    preview: "3 questions, 1 minute.",
    badge: "TON AVIS",
    intro: [
      "Tu viens de cuisiner ta première semaine avec Fin Prêt. Bravo, c'est la session la plus dure : la suite va plus vite.",
      "J'aimerais savoir comment ça s'est vraiment passé : le temps que ça t'a pris, le moment le plus pénible, et ce que tu changerais.",
    ],
    formLabel: "Répondre en 1 minute",
    outro: [
      "Et si tu as une photo de tes boîtes, réponds à cet e-mail avec : je suis preneur.",
      "Merci, ça nous aide beaucoup à rendre la prochaine session plus simple.",
    ],
  },
  no_session_30: {
    subject: "Un mois déjà : on t'aide à démarrer ?",
    preview: "Ton avis, et un coup de main si tu veux.",
    badge: "TON AVIS",
    intro: [
      "Ça fait un mois que tu as créé ton compte Fin Prêt. Ta première session de cuisine est toujours là, prête quand tu le seras.",
      "Je voudrais comprendre ce qui coince, pour l'améliorer. Deux questions, un clic :",
    ],
    formLabel: "Dire ce qui coince",
    outro: [
      "Si tu veux, on peut aussi préparer ta première semaine ensemble : coche-le dans le formulaire, je te recontacte.",
      "Et si tu veux te lancer tout de suite, ta semaine t'attend :",
    ],
    cta: { label: "Choisir mon premier menu", url: "/semaine" },
  },
  session_10: {
    subject: "10 sessions, on peut en parler ?",
    preview: "Ton avis compte encore plus maintenant.",
    badge: "10 SESSIONS",
    intro: [
      "Ça fait 10 sessions que tu cuisines avec Fin Prêt. Une centaine de repas faits maison : chapeau.",
      "Tu connais maintenant l'appli mieux que personne. Est-ce que tu veux bien répondre à quelques questions ? Ce qu'elle a changé pour toi, ce qui pourrait te faire arrêter, et si tu la recommanderais.",
    ],
    formLabel: "Donner mon avis",
    outro: ["Merci d'être là depuis le début."],
  },
};
