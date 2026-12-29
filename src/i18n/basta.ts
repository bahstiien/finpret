import { subscriptionFr } from "@/i18n/asso";
import { home } from "@/i18n/landing";
import { nbAll } from "@/lib/typography";
import { FREE_SWAPS_PER_WEEK, MEMBER_LIMIT } from "@/server/entitlements";
import type { IconName } from "@/components/ui/Icon";

/**
 * Page comparative : publicité comparative (Code de la consommation, L122-1 et suivants). Elle argumente pour Fin Prêt
 * (choix des arguments), mais chaque fait reste objectif, vérifiable et sans dénigrement.
 * Tout ce qui est dit de Basta vient de app-basta.com et de ses fiches App Store et Google Play (voir `sources`).
 * Avant de changer un fait sur Basta ou d'avancer `BASTA_CHECKED`, relire ces trois sources.
 */
export const BASTA_PATH = "/alternative-basta-batchcooking";
export const BASTA_CHECKED = "2026-12-29";

const checked = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(BASTA_CHECKED));
const eur = (amount: string) => `${amount}\u00a0€`;
/** Prix de Fin Prêt : ceux du code, avec une espace insécable avant « € ». */
const price = (p: string) => p.replace(" €", "\u00a0€");
const monthly = price(subscriptionFr.firstChargeAmounts.monthly);
const yearly = price(subscriptionFr.firstChargeAmounts.yearly);
const trialDays = home.offer[0];

type Mark = "yes" | "no" | "unknown";
type Row = { icon: IconName; label: string; basta: string; finpret: string; marks?: [Mark, Mark] };
type Reason = { icon: IconName; title: string; text: string };

export const bastaFr = nbAll({
  metaTitle: "Alternative à Basta Batchcooking : prix et comparatif",
  metaDescription:
    "L'alternative à Basta Batchcooking : offre gratuite, 5,99 € par mois, 14 jours d'essai sans carte. Comparatif des prix et fonctions, sources à l'appui.",
  crumb: "Alternative à Basta",
  title: "Alternative à Basta Batchcooking",
  lead: `Le batch cooking en famille à partir de ${eur("0")}. Fin Prêt coûte ${monthly} par mois ou ${yearly} par an, contre ${eur("9,99")} et ${eur("59,99")} affichés par Basta.`,
  checked: `Informations vérifiées le ${checked}. Page écrite par Fin Prêt, l'une des deux applications comparées.`,
  duel: {
    label: "Les deux offres face à face",
    perMonth: "par mois",
    sides: [
      {
        name: "Fin Prêt",
        month: monthly,
        year: `${yearly} par an`,
        days: Number(trialDays),
        trial: `${trialDays} jours d'essai, sans carte`,
        free: "Puis offre gratuite, sans limite de durée",
      },
      {
        name: "Basta",
        month: eur("9,99"),
        year: `${eur("59,99")} par an`,
        days: 7,
        trial: "7 jours d'essai sur la formule annuelle",
        free: "Après l'essai, créer une session est payant",
      },
    ],
  },
  why: {
    title: "Pourquoi choisir Fin Prêt",
    items: [
      { icon: "tag", title: "Moins cher", text: `${monthly} par mois contre ${eur("9,99")}, ${yearly} par an contre ${eur("59,99")}.` },
      { icon: "sparkle", title: "Gratuit pour de bon", text: "Menu, liste de courses et session restent gratuits après l'essai." },
      { icon: "clock", title: "Deux fois plus d'essai", text: `${trialDays} jours sans carte, contre 7 jours chez Basta.` },
      { icon: "users", title: "Pensé pour la famille", text: "Portions selon l'âge, midis à la cantine retirés, foyer partagé." },
      {
        icon: "chefHat",
        title: "Plus de 1\u00a0000 recettes",
        text: "Dont plus de 800 plats, soupes et dîners express. Le site de Basta en annonce plus de 500.",
      },
      { icon: "compass", title: "Rien à installer", text: "Ça s'ouvre dans ton navigateur, sur téléphone comme sur ordinateur." },
    ] as Reason[],
  },
  compare: {
    title: "Le comparatif",
    head: ["Critère", "Fin Prêt", "Basta"],
    rows: [
      { icon: "tag", label: "Au mois", finpret: monthly, basta: eur("9,99") },
      { icon: "calendar", label: "À l'année", finpret: yearly, basta: eur("59,99") },
      {
        icon: "sparkle",
        label: "Gratuit dans la durée",
        finpret: `Oui : menu, courses, session, ${FREE_SWAPS_PER_WEEK} changements de plat par semaine, ${MEMBER_LIMIT.free} comptes`,
        basta: "Non : après l'essai, créer une session devient payant",
        marks: ["yes", "no"],
      },
      { icon: "clock", label: "Essai", finpret: `${trialDays} jours, sans carte`, basta: "7 jours, affiché sur la formule annuelle" },
      { icon: "chefHat", label: "Recettes", finpret: "Plus de 1\u00a0000, goûters compris", basta: "Plus de 500, annonce son site" },
      {
        icon: "scales",
        label: "Portions des enfants",
        finpret: "Oui : calculées selon l'âge",
        basta: "Non précisé sur son site",
        marks: ["yes", "unknown"],
      },
      {
        icon: "users",
        label: "Foyer partagé",
        finpret: `Oui : ${MEMBER_LIMIT.free} comptes en gratuit, ${MEMBER_LIMIT.subscribed} avec l'abonnement`,
        basta: "Non précisé sur son site",
        marks: ["yes", "unknown"],
      },
      {
        icon: "sliders",
        label: "Régimes",
        finpret: "Végétarien, pescétarien, flexitarien, 14 allergènes, ingrédients à éviter",
        basta: "Végétarien, végan, sans porc, sans gluten, allergies",
      },
      {
        icon: "basket",
        label: "Liste de courses",
        finpret: "Automatique, par rayon, lisible sans réseau",
        basta: "Automatique",
      },
      { icon: "timer", label: "Session de cuisine", finpret: "Pas à pas, avec minuteurs", basta: "Pas à pas, avec minuteur" },
      {
        icon: "fridge",
        label: "Conservation",
        finpret: "Frigo ou congélateur, et quoi faire le soir même",
        basta: "Conseils de conservation et de réchauffage",
      },
      {
        icon: "compass",
        label: "Où l'utiliser",
        finpret: "Dans le navigateur, rien à télécharger",
        basta: "Application iPhone (iOS 16 ou plus) et Android",
      },
    ] as Row[],
  },
  screens: {
    title: "Fin Prêt en images",
    courses: "La liste de courses, triée par rayon",
    session: "La session, étape par étape",
  },
  cost: {
    title: "Combien ça coûte sur un an",
    rows: [
      ["Abonnement annuel", yearly, eur("59,99")],
      ["Au mois, pendant 12 mois", eur("71,88"), eur("119,88")],
      ["Sans abonnement", eur("0"), "Plus de nouvelle session après l'essai"],
    ],
    note: `Tarifs publics au ${checked}. La fiche App Store de Basta liste aussi d'autres montants (de ${eur("7,99")} à ${eur("9,99")} par mois, de ${eur("39,99")} à ${eur("74,99")} par an) sans dire quand ils s'appliquent : vérifie le prix affiché avant de payer.`,
  },
  faq: [
    {
      q: "Combien coûte Basta Batchcooking ?",
      a: `Son site affiche ${eur("9,99")} par mois ou ${eur("59,99")} par an (consulté le ${checked}). La fiche App Store liste aussi d'autres montants : fie-toi au prix affiché dans l'application. Fin Prêt coûte ${monthly} par mois ou ${yearly} par an, et garde une offre gratuite.`,
    },
    {
      q: "Basta Batchcooking est-elle gratuite ?",
      a: "L'application se télécharge gratuitement et propose un essai. D'après sa fiche App Store, la création de session devient ensuite payante. Avec Fin Prêt, le menu, les courses et la session restent gratuits.",
    },
    {
      q: "Combien de temps dure l'essai gratuit ?",
      a: `Fin Prêt offre ${trialDays} jours sans carte, comptés à partir du lundi de ton premier menu. Basta annonce 7 jours, affichés sur sa formule annuelle.`,
    },
    {
      q: "Existe-t-il une alternative gratuite à Basta ?",
      a: `Fin Prêt a une offre gratuite sans limite de durée : menu de la semaine, liste de courses, session guidée et ${FREE_SWAPS_PER_WEEK} changements de plat par semaine, pour ${MEMBER_LIMIT.free} comptes. Les changements illimités, les invités et les rappels sont payants.`,
    },
    {
      q: "Fin Prêt fonctionne-t-il sur mon téléphone ?",
      a: "Oui, sur iPhone et Android, sans rien télécharger : tu l'ouvres dans le navigateur et tu peux l'ajouter à l'écran d'accueil. Il n'est ni sur l'App Store ni sur Google Play.",
    },
  ],
  sources: {
    title: "Sources",
    intro: `Consultées le ${checked} :`,
    links: [
      ["Le site de Basta", "https://www.app-basta.com/"],
      ["Sa fiche App Store", "https://apps.apple.com/fr/app/id6752601333"],
      ["Sa fiche Google Play", "https://play.google.com/store/apps/details?id=com.app.bastacooking&hl=fr"],
    ],
    trademark:
      "Le nom Basta Batchcooking et la marque Basta appartiennent à leur éditeur. Fin Prêt n'a aucun lien avec lui.",
  },
  /** Ancre des liens entrants (/batch-cooking et /faq). */
  link: "Basta Batchcooking ou Fin Prêt : le comparatif",
});
