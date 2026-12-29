import { subscriptionFr } from "@/i18n/asso";
import { home } from "@/i18n/landing";
import { nbAll } from "@/lib/typography";
import { FREE_SWAPS_PER_WEEK, MEMBER_LIMIT } from "@/server/entitlements";
import type { IconName } from "@/components/ui/Icon";

/**
 * Page « Alternative à Mealime » : comparaison avec un service qui a annoncé sa fermeture, avec les mêmes règles que la
 * page Basta (Code de la consommation, L122-1 et suivants) : faits objectifs, vérifiables, sans dénigrement.
 * Tout ce qui est dit de Mealime vient de ces deux pages, à garder ici comme preuve :
 * https://www.mealime.com/closing — « Mealime will be discontinued as of October 21, 2026 » ; propriétaire : Albertsons
 *   Companies depuis 2021 ; successeur « Meals Hub » (100 % gratuit, recettes Mealime comprises) dans les applications et
 *   sites des magasins Albertsons ; abonnements Pro arrêtés ; « All personal data will be deleted when the Mealime
 *   application is shut down » ; aucun export cité.
 * https://www.mealime.com/ — « It's Free », menus de la semaine, liste de courses triée par catégorie, repas en 30 minutes
 *   environ, mode mains libres, régimes, allergies, aliments écartés, nombre de portions, badges App Store et Google Play.
 * Le prix de Mealime Pro et les langues de l'application n'y figurent pas : ne pas les citer.
 * Avant de changer un fait sur Mealime ou d'avancer `MEALIME_CHECKED`, relire ces deux pages.
 */
export const MEALIME_PATH = "/alternative-mealime";
export const MEALIME_CHECKED = "2026-12-29";

const checked = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(
  new Date(MEALIME_CHECKED),
);
/** Prix de Fin Prêt : ceux du code, avec une espace insécable avant « € ». */
const price = (p: string) => p.replace(" €", "\u00a0€");
const monthly = price(subscriptionFr.firstChargeAmounts.monthly);
const yearly = price(subscriptionFr.firstChargeAmounts.yearly);
const trialDays = home.offer[0];

type Reason = { icon: IconName; title: string; text: string };
type Row = { icon: IconName; label: string; cells: [string, string]; marks?: ["yes", "no"] };

export const mealimeFr = nbAll({
  metaTitle: "Alternative à Mealime en français : menus et courses",
  metaDescription:
    "Après Mealime : Fin Prêt, en français. Menu de la semaine, liste de courses et batch cooking, avec une offre gratuite sans limite de durée.",
  crumb: "Alternative à Mealime",
  title: "Alternative à Mealime en français",
  lead: "Mealime a annoncé sa fermeture au 21 octobre 2026. Fin Prêt compose le menu de la semaine et la liste de courses, en français, à partir de 0\u00a0€.",
  checked: `Informations vérifiées le ${checked}. Page écrite par Fin Prêt.`,
  closing: {
    title: "Ce que Mealime a annoncé",
    items: [
      { title: "La date", text: "Arrêt du service à compter du 21 octobre 2026." },
      {
        title: "Tes données",
        text: "Les données personnelles sont supprimées à la fermeture. L'annonce ne mentionne aucun export.",
      },
      {
        title: "La suite",
        text: "Albertsons, propriétaire de Mealime, renvoie vers Meals Hub, dans les applications et sites de ses supermarchés américains.",
      },
    ],
    source: `D'après la page mealime.com/closing, consultée le ${checked}.`,
  },
  why: {
    title: "Pourquoi choisir Fin Prêt",
    items: [
      { icon: "check", title: "En français", text: "Menus, recettes, étapes et liste de courses." },
      {
        icon: "sparkle",
        title: "Une offre gratuite",
        text: "Menu, liste de courses et session restent gratuits après l'essai.",
      },
      {
        icon: "clock",
        title: "Une session, plusieurs repas",
        text: "Tu prépares plusieurs repas en une fois ; ensuite, il reste à réchauffer ou à assembler.",
      },
      {
        icon: "users",
        title: "Pensé pour la famille",
        text: "Portions selon l'âge, midis à la cantine retirés, foyer partagé.",
      },
      {
        icon: "chefHat",
        title: "Plus de 1\u00a0000 recettes",
        text: "Dont plus de 800 plats, soupes et dîners express, et des goûters.",
      },
      {
        icon: "compass",
        title: "Rien à installer",
        text: "Ça s'ouvre dans ton navigateur, sur téléphone comme sur ordinateur.",
      },
    ] as Reason[],
  },
  offer: {
    title: "Gratuit et payant",
    plans: [
      {
        name: "Gratuit",
        amount: "0\u00a0€",
        unit: "sans limite de durée",
        items: [
          "Menu de la semaine et liste de courses",
          "Session de cuisine pas à pas",
          `${FREE_SWAPS_PER_WEEK} changements de plat par semaine`,
          `${MEMBER_LIMIT.free} comptes dans le foyer`,
        ],
      },
      {
        name: "Abonnement",
        amount: monthly,
        unit: `par mois, ou ${yearly} par an`,
        items: [
          "Changements de plat illimités, plats déplacés",
          "Garde-manger",
          "Cantine : menu de l'école et alerte si un dîner fait doublon",
          "Invités, rappels, impression",
          `Jusqu'à ${MEMBER_LIMIT.subscribed} comptes`,
        ],
      },
    ],
    note: `${trialDays} jours d'essai, sans carte, comptés à partir du lundi de ton premier menu. La cantine est gratuite avec une association de parents partenaire.`,
  },
  compare: {
    title: "Le comparatif",
    head: ["Critère", "Fin Prêt", "Mealime"],
    rows: [
      {
        icon: "calendar",
        label: "Disponibilité",
        cells: ["Ouvert aux inscriptions", "Arrêt annoncé au 21 octobre 2026"],
        marks: ["yes", "no"],
      },
      { icon: "info", label: "Langue", cells: ["Français", "Site officiel en anglais"] },
      {
        icon: "tag",
        label: "Prix",
        cells: [
          `Gratuit, ou ${monthly} par mois, ${yearly} par an`,
          "Gratuit, avec une offre payante Mealime Pro",
        ],
      },
      {
        icon: "clock",
        label: "Façon de cuisiner",
        cells: [
          "Une session pour la semaine, certains soirs cuisinés le jour même",
          "Des repas en 30 minutes environ",
        ],
      },
      {
        icon: "basket",
        label: "Liste de courses",
        cells: ["Automatique, par rayon, lisible sans réseau", "Automatique, triée par catégorie"],
      },
      {
        icon: "scales",
        label: "Portions",
        cells: ["Calculées selon l'âge de chacun", "Nombre de portions au choix"],
      },
      {
        icon: "sliders",
        label: "Régimes",
        cells: [
          "Végétarien, pescétarien, flexitarien, 14 allergènes, ingrédients à éviter",
          "Régimes (dont végétarien), allergies, aliments écartés",
        ],
      },
      {
        icon: "timer",
        label: "En cuisine",
        cells: ["Pas à pas, avec minuteurs, écran qui reste allumé", "Mode mains libres"],
      },
      {
        icon: "compass",
        label: "Où l'utiliser",
        cells: [
          "Application web installable, absente des stores",
          "Application mobile (App Store, Google Play)",
        ],
      },
    ] as Row[],
    note: `Colonne Mealime : ce que présente mealime.com, consulté le ${checked}.`,
  },
  screens: {
    title: "Fin Prêt en images",
    courses: "La liste de courses, triée par rayon",
    session: "La session, étape par étape",
  },
  faq: [
    {
      q: "Mealime a-t-il fermé ?",
      a: `Mealime a annoncé l'arrêt de son service à compter du 21 octobre 2026, sur sa page mealime.com/closing (consultée le ${checked}).`,
    },
    {
      q: "Puis-je transférer mes recettes Mealime dans Fin Prêt ?",
      a: "Non, Fin Prêt n'importe ni compte ni recettes Mealime. L'annonce de Mealime ne mentionne aucun export et indique que les données personnelles sont supprimées à la fermeture. Sur Fin Prêt, tu repars d'un nouveau foyer : qui mange, à quels repas, avec quels régimes.",
    },
    {
      q: "Qu'est-ce que Meals Hub ?",
      a: "Le successeur annoncé par Albertsons, propriétaire de Mealime : gratuit, avec les recettes de Mealime, dans les applications et sites de ses supermarchés américains.",
    },
    {
      q: "Existe-t-il une alternative gratuite à Mealime en français ?",
      a: `Fin Prêt a une offre gratuite sans limite de durée : menu de la semaine, liste de courses, session guidée et ${FREE_SWAPS_PER_WEEK} changements de plat par semaine, pour ${MEMBER_LIMIT.free} comptes.`,
    },
    {
      q: "Qu'est-ce qui est payant dans Fin Prêt ?",
      a: `Les changements de plat illimités, les plats déplacés, le garde-manger, la cantine (menu de l'école et alerte doublon), les invités, les rappels et l'impression : ${monthly} par mois ou ${yearly} par an. La cantine est gratuite avec une association de parents partenaire.`,
    },
    {
      q: "Fin Prêt fonctionne-t-il sur mon téléphone ?",
      a: "Oui, sur iPhone et Android, sans rien télécharger : tu l'ouvres dans le navigateur et tu peux l'ajouter à l'écran d'accueil. Il n'est ni sur l'App Store ni sur Google Play.",
    },
  ],
  trademark:
    "Le nom Mealime appartient à son éditeur. Fin Prêt n'a aucun lien avec Mealime, Albertsons ni Meals Hub.",
  /** Ancre des liens entrants (/batch-cooking et /faq). */
  link: "Alternative à Mealime en français",
});
