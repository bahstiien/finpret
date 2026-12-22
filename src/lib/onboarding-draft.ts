import type { OnboardingDraft } from "./onboarding";

/**
 * Réponses de l'onboarding gardées dans l'onglet, pour survivre à un rechargement. Prénoms, naissances et allergies :
 * jamais au-delà de l'onglet, lues par le seul compte qui les a saisies, effacées à la validation et à la déconnexion.
 */
const KEY = "fp:onboarding";

export function saveDraft(draft: OnboardingDraft) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Stockage plein ou refusé : le parcours continue sans reprise.
  }
}

export function clearDraft() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Stockage refusé : il n'y a rien à effacer.
  }
}

/** Brouillon de ce compte, ou null s'il est absent, illisible, périmé ou à quelqu'un d'autre (il est alors effacé). */
export async function readDraft(user: string): Promise<OnboardingDraft | null> {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    // zod n'est chargé que s'il y a un brouillon à relire.
    const { onboardingDraftSchema } = await import("./onboarding");
    const draft = onboardingDraftSchema.parse(JSON.parse(raw));
    if (draft.user === user) return draft;
  } catch {
    // Illisible : on repart de zéro.
  }
  clearDraft();
  return null;
}
