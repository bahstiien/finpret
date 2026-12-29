import { nbAll } from "@/lib/typography";
import type { Faq } from "@/seo/menus";

/**
 * Page publique /menu-de-la-semaine/cantine et son outil. Les droits de l'application (essai, abonnement, association)
 * viennent de `src/server/entitlements.ts` : si la règle change, mettre à jour ici.
 */
export const cantineFr = nbAll({
  metaTitle: "Menu du soir selon la cantine : outil gratuit",
  metaDescription:
    "Colle le menu de la cantine et trouve pour chaque midi un dîner qui n'a pas la même base. Outil gratuit, sans compte.",
  title: "Le menu du soir selon la cantine",
  crumb: "Dîners selon la cantine",
  lead: "Colle le menu de la semaine. Pour chaque midi, on te propose un dîner qui ne reprend pas la même base : pas de pâtes le soir s'il y en a eu à midi.",
  tool: {
    title: "Ton menu de cantine",
    label: "Menu de la cantine",
    help: "Un jour par ligne, avec ou sans date. Ton texte reste sur ton appareil.",
    placeholder: "Lundi : salade, poulet, pâtes\nMardi : colin, riz",
    submit: "Trouver mes dîners",
    more: "D'autres idées",
    unreadable: "Aucun jour reconnu. Écris un jour par ligne, par exemple « Lundi : carottes, poulet, riz ».",
    allergens:
      "L'outil ne gère ni allergies ni régimes. Pour les allergènes, fie-toi à l'information de la mairie ou de la cantine.",
    exampleTag: "Exemple",
    exampleTitle: "Voici ce que ça donne",
    resultTitle: "Tes dîners",
    days: ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"],
    lunch: (text: string) => `Midi : ${text}`,
    dinner: (day: string) => `${day} soir`,
    groups: (list: string) => `Bases reconnues : ${list}`,
    noGroups: "Aucune base reconnue ce midi : le dîner est proposé librement.",
    noDinner: "Aucun dîner de notre liste ne convient pour ce midi.",
    // Menu d'exemple : lu par la même fonction que le texte collé.
    example:
      "Lundi : Carottes râpées, poulet rôti, coquillettes\nMardi : Colin pané, riz\nJeudi : Steak haché, frites\nVendredi : Omelette, haricots verts",
  },
  groups: {
    title: "Comment l'outil évite les doublons",
    lead: "Il repère dix bases dans le menu du midi, à partir des mots. Le dîner proposé n'en partage aucune avec le midi, et un même dîner ne revient pas deux fois dans la semaine.",
    note: "La lecture se fait mot par mot : jette un œil à la proposition, surtout si un plat porte un nom inhabituel.",
  },
  where: {
    title: "Où trouver le menu de la cantine",
    items: [
      "Sur le site de la mairie ou de la communauté de communes, souvent en PDF.",
      "Dans l'application ou l'espace famille du prestataire de restauration.",
      "Sur le panneau d'affichage à l'entrée de l'école.",
      "Auprès de l'association de parents d'élèves, qui le relaie parfois.",
    ],
  },
  app: {
    title: "Ce que Fin Prêt fait en plus",
    items: [
      "Importe le menu de la cantine depuis un PDF ou un lien.",
      "Te prévient quand le dîner prévu a la même base que le midi, et propose d'autres plats.",
      "Compose la semaine selon ton foyer et la saison, avec la liste de courses.",
    ],
    price:
      "L'import du menu de cantine et l'alerte doublon sont inclus dans l'essai (14 jours, sans carte) et dans l'abonnement. Ils sont gratuits pour les foyers rattachés à une association de parents partenaire.",
  },
  faqItems: [
    {
      q: "L'outil est-il gratuit ?",
      a: "Oui, sans compte ni inscription. L'application Fin Prêt est un service à part : la cantine y est comprise dans l'essai et l'abonnement, et gratuite avec une association partenaire.",
    },
    {
      q: "Mon texte est-il envoyé quelque part ?",
      a: "Non. Les dîners sont choisis dans ton navigateur : ce que tu colles reste sur ton appareil et n'est pas enregistré.",
    },
    {
      q: "Tient-il compte des allergies et des régimes ?",
      a: "Non, ni des allergies ni des régimes (sans viande, sans porc, sans gluten…). Pour les allergènes à la cantine, fie-toi à l'information de la mairie ou de la cantine ; à la maison, vérifie les étiquettes.",
    },
    {
      q: "Puis-je coller le menu de tout le mois ?",
      a: "Oui, s'il est daté. L'outil garde une seule semaine : la première qui n'est pas passée, sinon la dernière du texte.",
    },
    {
      q: "D'où viennent les dîners proposés ?",
      a: "Des dîners express faciles du catalogue Fin Prêt, ceux qui se cuisinent toute l'année. À choix égal, on évite de répéter la même base d'un soir à l'autre. « D'autres idées » change la proposition.",
    },
  ] satisfies Faq[],
  link: {
    title: "Écoles et associations de parents",
    lead: "Vous gérez le site d'une école ou d'une association de parents ? Faites un lien vers cette page : l'outil est gratuit pour les familles, sans compte. Une association partenaire peut aussi publier les menus de la cantine pour ses parents.",
    cta: "Voir l'offre pour les associations",
  },
  ctaLead: "Fin Prêt compose ta semaine selon ton foyer et la saison, et prépare ta liste de courses.",
  /** Libellé court des liens internes (pieds de page, index des menus). */
  linkLabel: "Dîners selon la cantine",
  teaser: "Colle le menu de la semaine, l'outil propose un dîner différent pour chaque midi.",
  shareFoot: "Sans compte ni inscription",
} as const);
