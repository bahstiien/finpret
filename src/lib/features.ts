/**
 * Drapeaux des fonctionnalités REPORTÉES par SPEC_JANVIER §2 : le code existe (jalons M7, M8, M8b, M10 de la SPEC V1)
 * mais n'est pas proposé au lancement de janvier. Passer un drapeau à `true` suffit à le réactiver.
 * Constantes de build (pas d'environnement) : une fonctionnalité masquée ne doit pas pouvoir s'activer par erreur en production.
 */
export const FEATURES = {
  /** Apple comme fournisseur de connexion (REPORTÉ). */
  appleSignIn: false,
  /** Rôle `viewer` (lecture seule) proposé à l'invitation et dans l'équipe (REPORTÉ). */
  viewerRole: false,
  /** Étape « habitudes » de l'onboarding (REPORTÉ) : valeurs par défaut utilisées. */
  onboardingHabits: false,
  /** Garde alternée (REPORTÉ). */
  alternatingCustody: false,
  /** Réserve congélateur et restes après la session (M7, REPORTÉ). */
  freezerAndLeftovers: false,
  /** Import de recettes par lien (M8b, REPORTÉ). */
  recipeImport: false,
  /** Synchronisation de la session entre appareils (M8, REPORTÉ). */
  sharedSession: false,
  /** Écriture hors ligne des courses avec rejeu (REPORTÉ) ; la lecture hors ligne reste active. */
  offlineWrites: false,
  /** Rappels « courses prêtes » et « début de session » (REPORTÉ) : seuls dîner, décongélation, menus publiés et fin d'essai partent. */
  shoppingSessionNotifications: false,
  /** Achats réels (journal `purchase_events`, courses réelles L1) : activation par foyer pilote, distincte de l'écriture hors ligne. */
  realPurchases: false,
  /** Connexion Google : aucun bouton tant que le drapeau est à `false`. */
  googleSignIn: false,
  /** Paiement en ligne (Stripe Checkout), ouvert sur le web (roadmap-stores 1.2) : `false` réaffiche « Prochainement » sur les offres. */
  onlinePayment: true,
  /** Parcours associations (liens d'entrée, code d'association), ouvert sur le web (roadmap-stores 1.2) : `false` réaffiche « Prochainement ». */
  associations: true,
  /** Cantine saisie par enfant ou par lien (M10) : remplacée par les menus d'école publiés par l'association. */
  householdCanteen: true,
  /** Mots de l'école (spec-papiers-ecole.md) : saisie, page École, bloc de la semaine et rappel de la veille. */
  schoolPapers: false,
} as const;
