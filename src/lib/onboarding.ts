import { z } from "zod";
import { GOALS } from "@/engine/onboarding";
import { ONBOARDING_STEPS } from "./onboarding-answers";
import { dietSchema, equipmentSchema, sessionSchema, slotKeySchema } from "./settings";

/**
 * Données de l'onboarding (§5, refonte « Montrer la semaine avant de tout demander ») : foyer, envies, restrictions,
 * rythme. Seul le foyer est obligatoire ; le reste a des défauts sensés. L'équipement garde la cuisine standard.
 */

/** Recette choisie avant l'inscription (`?recette=`) : identifiant du catalogue, ignoré s'il n'est pas valide. */
export const starterRecipe = z
  .string()
  .regex(/^[a-z0-9_-]{1,80}$/i)
  .optional()
  .catch(undefined);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const memberFields = z.object({
  name: z.string().trim().min(1).max(40),
  kind: z.enum(["adult", "child"]),
  birthdate: isoDate.nullable().default(null),
  /** École de l'association du foyer (SPEC_JANVIER §3 A) et jours de cantine (1 = lundi). */
  schoolId: z.uuid().nullable().default(null),
  canteenDays: z.array(z.number().int().min(1).max(5)).max(5).default([1, 2, 4, 5]),
});
export const onboardingMemberSchema = memberFields.refine((m) => m.kind === "adult" || m.birthdate !== null, {
  message: "birthdate",
  path: ["birthdate"],
});

export const onboardingSchema = z.object({
  household: z.object({
    name: z.string().trim().min(1).max(60),
    // TODO(spec) §16 Q4 : 10 personnes par foyer au plus (proposition à valider).
    members: z.array(onboardingMemberSchema).min(1).max(10),
    alternating: z
      .object({ enabled: z.boolean(), from: isoDate.nullable() })
      .default({ enabled: false, from: null }),
  }),
  diet: dietSchema.pick({ diet: true, allergens: true, refused: true }).extend({
    /** Objectifs cumulables avec l'alimentation : « sportif », « économique ». */
    goals: z.array(z.enum(GOALS)).max(GOALS.length).default([]),
  }),
  rhythm: z.object({
    /** Créneaux décochés de la grille 5 × 2. */
    skip: z.array(slotKeySchema).default([]),
    weekend: z.boolean().default(false),
    /** Absences par membre (index dans la liste) et par créneau : « Léo : cantine le midi en semaine ». */
    absences: z.array(z.object({ member: z.number().int().min(0), slot: slotKeySchema })).default([]),
    session: sessionSchema.pick({ day: true, time: true, maxMinutes: true }),
  }),
  equipment: equipmentSchema,
  habits: z.object({
    shoppingDay: z.number().int().min(1).max(7).default(6),
    dinnerTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .default("17:30"),
    thawTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .default("20:30"),
    store: z.string().trim().max(60).default(""),
  }),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;

const mealAnswer = z.enum(["oui", "certains", "non"]);
const weekdays = z.array(z.number().int().min(1).max(5)).max(5);

/** Brouillon gardé dans l'onglet (`onboarding-draft.ts`) : mêmes données, prénoms et nom du foyer encore vides admis. */
export const onboardingDraftSchema = z.object({
  user: z.string(),
  screen: z.enum(ONBOARDING_STEPS),
  nameTouched: z.boolean(),
  data: onboardingSchema.extend({
    household: onboardingSchema.shape.household.extend({
      name: z.string().max(60),
      members: z
        .array(memberFields.extend({ name: z.string().max(40) }))
        .min(1)
        .max(10),
    }),
  }),
  answers: z.object({
    lunch: mealAnswer,
    lunchDays: weekdays,
    dinner: mealAnswer,
    dinnerDays: weekdays,
    away: z.array(z.object({ lunch: z.boolean(), dinner: z.boolean() })).max(10),
    moment: z.enum(["dimanche", "samedi", "soir"]),
    precise: z.boolean(),
  }),
});
export type OnboardingDraft = z.infer<typeof onboardingDraftSchema>;

/** Valeurs de départ : 1 adulte (le compte), équilibré, tout couvert, dimanche 14 h pendant 3 h, cuisine standard. */
export function onboardingDefaults(displayName: string): OnboardingInput {
  return {
    household: {
      name: "",
      members: [
        { name: displayName, kind: "adult", birthdate: null, schoolId: null, canteenDays: [1, 2, 4, 5] },
      ],
      alternating: { enabled: false, from: null },
    },
    diet: { diet: "omnivore", allergens: [], refused: [], goals: [] },
    rhythm: { skip: [], weekend: false, absences: [], session: { day: 0, time: "14:00", maxMinutes: 180 } },
    equipment: equipmentSchema.parse({}),
    habits: { shoppingDay: 6, dinnerTime: "17:30", thawTime: "20:30", store: "" },
  };
}

export { absencesFrom, plannedMeals, SESSION_MOMENTS, skipFromAnswers } from "./onboarding-answers";
export type { MealAnswer, SessionMoment } from "./onboarding-answers";
