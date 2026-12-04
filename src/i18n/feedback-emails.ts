import type { FeedbackKey } from "@/engine/feedback-emails";

/** Textes des e-mails de collecte d'avis (docs/EMAILS_AVIS.md). On y répond directement : Reply-To vers l'équipe. */
export type FeedbackCopy = {
  subject: string;
  preview: string;
  badge: string;
  intro: string[];
  questions: string[];
  outro: string[];
  cta?: { label: string; url: string };
};

export const feedbackFr: Record<FeedbackKey, FeedbackCopy> = {
  no_session: {
    subject: "Qu'est-ce qui t'a arrêté ?",
    preview: "Une réponse en un chiffre, ça m'aide énormément.",
    badge: "TON AVIS",
    intro: [
      "Tu as créé ton compte Fin Prêt il y a quelques jours, et ta première session de cuisine t'attend. Chacun son rythme, c'est très bien.",
      "Si quelque chose t'a freiné, j'aimerais vraiment le savoir. Réponds simplement à cet e-mail avec le chiffre qui te correspond :",
    ],
    questions: [
      "Pas encore eu le temps, j'attends le bon week-end",
      "Les recettes ne me tentaient pas, ou ne collaient pas à mon foyer (enfants, régime, allergies…)",
      "Cuisiner 2 h 30 d'affilée, ça me fait un peu peur",
      "Je n'ai pas bien compris par où commencer",
      "Le prix de l'abonnement après l'essai",
      "Autre chose (dis-m'en deux mots)",
    ],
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
      "J'aimerais savoir comment ça s'est vraiment passé. Réponds à cet e-mail, même en vrac :",
    ],
    questions: [
      "Combien de temps ça t'a pris, à peu près ? (on annonce 2 h 30 : on est loin ?)",
      "Le moment le plus pénible : les courses, la préparation, suivre les étapes, la vaisselle, ou le rangement en boîtes ?",
      "Une chose que tu changerais dans l'appli ou dans les recettes.",
    ],
    outro: [
      "Et si tu as une photo de tes boîtes, je suis preneur.",
      "Merci, ça nous aide beaucoup à rendre la prochaine session plus simple.",
    ],
  },
  session_10: {
    subject: "10 sessions, on peut en parler ?",
    preview: "Ton avis compte encore plus maintenant.",
    badge: "10 SESSIONS",
    intro: [
      "Ça fait 10 sessions que tu cuisines avec Fin Prêt. Une centaine de repas faits maison : chapeau.",
      "Tu connais maintenant l'appli mieux que personne. Est-ce que tu veux bien répondre à ces quelques questions ?",
    ],
    questions: [
      "Qu'est-ce que Fin Prêt a changé dans tes semaines ? (temps, budget, charge mentale, gaspillage…)",
      "Qu'est-ce qui te manquerait le plus si l'appli disparaissait demain ?",
      "Qu'est-ce qui pourrait te faire arrêter ?",
      "De 0 à 10, recommanderais-tu Fin Prêt à un proche ?",
    ],
    outro: [
      "Et une dernière : accepterais-tu un appel de 15 minutes pour en parler de vive voix ? Réponds « oui » et je te propose un créneau.",
      "Merci d'être là depuis le début.",
    ],
  },
};
