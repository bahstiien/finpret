import { nbAll } from "@/lib/typography";

/**
 * Textes de l'accueil. Tutoiement, espaces insécables avant « ? : ; ! ».
 *
 * Règle éditoriale : chaque chiffre ou fonction annoncé ici doit exister dans le produit. Les chiffres de
 * l'exemple de semaine (`example`) et du catalogue sont vérifiés par `src/engine/landing-example.test.ts`,
 * qui régénère la semaine avec le vrai moteur. Fonctions reportées (`src/lib/features.ts`) : ne pas les citer.
 */

const hm = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
/** Exemple de semaine : sortie du moteur (graine 1, semaine du 1er mars 2027, réglages par défaut, plus un mixeur plongeant). */
export const landingExample = {
  weekStart: "2027-03-01",
  household: "2 adultes et 2 enfants de 7 et 4 ans, qui mangent à la cantine le midi en semaine",
  meals: 10,
  recipes: 5,
  portions: 26.25,
  /** Durée estimée par l'application (minutes) : niveau « à l'aise », puis niveau « débutant » (+20 % par étape). */
  sessionMinutes: 163,
  beginnerMinutes: 166,
  /** Fourchette des estimations sur 24 semaines générées pour ce foyer (4 dates × 6 graines). */
  rangeMinutes: [130, 232],
  boxes: 10,
  fridgeMeals: 7,
  freezerMeals: 3,
  recipesList: [
    {
      id: "pates_saumon",
      name: "Pâtes saumon-poireaux",
      meals: [
        ["lundi soir", 3.25],
        ["mardi midi", 2],
      ],
      gestures: [
        {
          kind: "Assembler",
          text: "cuire les pâtes, réchauffer doucement la sauce, ajouter le fromage blanc hors du feu.",
        },
      ],
    },
    {
      id: "x2_hp_bolognaise_dinde_lentilles",
      name: "Bolognaise dinde-lentilles",
      meals: [
        ["mercredi soir", 3.25],
        ["jeudi midi", 2],
      ],
      gestures: [
        { kind: "Réchauffer", text: "2 min au micro-ondes ; pâtes et sauce sont dans des boîtes à part." },
        { kind: "Décongeler", text: "la boîte de jeudi midi sort du congélateur mercredi soir." },
      ],
    },
    {
      id: "x2_an_agneau_confit_pommes_de_terre",
      name: "Agneau confit-pommes de terre",
      meals: [
        ["lundi midi", 2],
        ["vendredi soir", 3.25],
      ],
      gestures: [
        { kind: "Réchauffer", text: "2 min au micro-ondes." },
        { kind: "Décongeler", text: "la boîte de vendredi soir sort du congélateur jeudi soir." },
      ],
    },
    {
      id: "x_curry_pois_chiches_epinards",
      name: "Curry pois chiches-épinards",
      meals: [
        ["mercredi midi", 2],
        ["vendredi midi", 2],
      ],
      gestures: [
        { kind: "Réchauffer", text: "2 min au micro-ondes ; riz et curry sont dans la même boîte." },
        { kind: "Décongeler", text: "la boîte de vendredi midi sort du congélateur jeudi soir." },
      ],
    },
    {
      id: "veloute_choufleur",
      name: "Velouté chou-fleur",
      meals: [
        ["mardi soir", 3.25],
        ["jeudi soir", 3.25],
      ],
      gestures: [{ kind: "Réchauffer", text: "puis pois chiches, parmesan râpé et pain à table." }],
    },
  ],
  shopping: [
    {
      aisle: "Viande et poisson",
      items: [
        "Pavés de saumon : 3 pavés de 125 g",
        "Haché de dinde : 790 g",
        "Épaule d'agneau désossée : 920 g",
      ],
    },
    {
      aisle: "Fruits et légumes",
      items: [
        "Poireaux : 4",
        "Citrons : 2",
        "Carottes : 3",
        "Pommes de terre : 1,2 kg",
        "Épinards frais : 1 sachet de 500 g",
        "Gingembre frais : 1",
        "Chou-fleur : 1,3 kg",
      ],
    },
    {
      aisle: "Crèmerie et œufs",
      items: ["Fromage blanc : 1 pot de 500 g", "Parmesan râpé : 100 g", "Œufs : 1"],
    },
    {
      aisle: "Épicerie",
      items: [
        "Pâtes complètes : 2 paquets de 500 g",
        "Lentilles corail : 1 sachet de 500 g",
        "Tomates concassées : 4 boîtes de 400 g",
        "Pois chiches : 5 boîtes de 400 g",
        "Lait de coco light : 1 boîte de 200 ml",
        "Noix : 60 g",
      ],
    },
    { aisle: "Boulangerie", items: ["Pain complet (tranches) : 13"] },
  ],
  /** Étapes de la session telles que le moteur les ordonne : minute de départ et libellé. */
  sessionSteps: [
    { at: 0, text: "Mise en place : four préchauffé, boîtes et pots prêts." },
    { at: 5, text: "Agneau confit-pommes de terre : découpe, puis four (90 min)." },
    { at: 23, text: "Velouté chou-fleur : découpe, cuisson (25 min), mixage." },
    { at: 34, text: "Bolognaise dinde-lentilles : découpe, mijotage (25 min), pâtes." },
    { at: 57, text: "Curry pois chiches-épinards : découpe, curry (20 min), riz." },
    { at: 72, text: "Pâtes saumon-poireaux : découpe, poireaux, saumon." },
    { at: 113, text: "Refroidissement : minuteur de 25 min." },
    { at: 138, text: "Portionnage : 10 boîtes étiquetées." },
    { at: 153, text: "Rangement : 7 repas au frigo, 3 au congélateur." },
  ],
} as const;

const ex = landingExample;
export const shoppingCount = ex.shopping.reduce((n, g) => n + g.items.length, 0);

/** Questions de l'essentiel (page /faq). */
export const faqEssentiel = nbAll([
  {
    q: "Qu'est-ce que le batch cooking ?",
    a: "C'est cuisiner en une session plusieurs repas de la semaine, puis les conserver au frigo ou au congélateur. Fin Prêt compose le menu, prépare la liste de courses et te guide pendant la session.",
  },
  {
    q: "Faut-il une carte bancaire pour essayer ?",
    a: "Non. Tu crées ton compte avec ton e-mail et les 14 jours se comptent à partir du lundi de ton premier menu. Tu ne donnes une carte que si tu choisis de t'abonner.",
  },
  {
    q: "« 10 repas », ça veut dire 10 recettes ?",
    a: "Non. Les 10 repas sont les déjeuners et dîners du lundi au vendredi. Une recette couvre en général deux repas : avec les réglages par défaut, une semaine compte environ 5 recettes. Les portions dépendent des personnes présentes à chaque repas.",
  },
  {
    q: "Combien de temps dure la session ?",
    a: `Ça dépend de la semaine. L'application estime la durée à partir des recettes, de ton équipement et de ton niveau, et t'avertit si elle dépasse la durée maximale que tu as fixée. Dans notre exemple, l'estimation est de ${hm(ex.sessionMinutes)}. Ce n'est pas une durée mesurée.`,
  },
  {
    q: "Faut-il cuisiner le dimanche ?",
    a: "Non, le dimanche est un exemple. Tu choisis le jour de ta session dans les réglages. Une session reste une seule séance : elle n'est pas découpée en plusieurs.",
  },
  {
    q: "Mes enfants mangent à la cantine le midi.",
    a: "Indique qui est à table à chaque repas : les midis passent à 2 personnes, les quantités et la liste suivent.",
  },
  { q: "Et si on mange dehors un soir ?", a: "Retire le repas : la liste et la session s'ajustent." },
  {
    q: "Ça marche pour un foyer végétarien ?",
    a: "Oui. Choisis tes filtres régime et allergènes, le menu s'y plie.",
  },
  {
    q: "Et sans réseau au supermarché ?",
    a: "Ta liste reste lisible hors ligne. Pour cocher un article, il faut du réseau.",
  },
  { q: "Combien ça coûte ?", a: "5,99 € par mois, ou 49,99 € par an (soit 4,17 € par mois)." },
] as const);

/** Accueil « Cuisine dimanche. Mange toute la semaine. ». Les couples et triplets isolent le groupe de mots à ne pas couper. */
export const home = nbAll({
  nav: { home: "Fin Prêt, accueil", login: "Connexion" },
  cta: "Préparer ma semaine",
  offer: ["14", "jours offerts,", "sans carte"],
  hero: {
    h1: [
      ["Cuisine", "dimanche."],
      ["Mange toute", "la semaine."],
    ],
    lead: ["L'application de batch cooking en famille :", "cinq plats, dix repas, une session."],
  },
  week: {
    label: "Un exemple de semaine : cinq recettes, dix repas",
    note: ["Semaine", "d'exemple"],
    lunch: "Midi",
    dinner: "Soir",
    /** Recettes de l'exemple : la clé est la classe CSS et la photo détourée (`public/accueil/<clé>.webp`). */
    dishes: {
      agneau: { id: "x2_an_agneau_confit_pommes_de_terre", name: "agneau confit" },
      pates: { id: "pates_saumon", name: "pâtes au saumon" },
      veloute: { id: "veloute_choufleur", name: "velouté chou-fleur" },
      curry: { id: "x_curry_pois_chiches_epinards", name: "curry pois chiches" },
      bolo: { id: "x2_hp_bolognaise_dinde_lentilles", name: "bolognaise" },
    },
    /** [jour, midi, soir] : la semaine d'exemple du moteur. */
    days: [
      ["Lundi", "agneau", "pates"],
      ["Mardi", "pates", "veloute"],
      ["Mercredi", "curry", "bolo"],
      ["Jeudi", "bolo", "veloute"],
      ["Vendredi", "curry", "agneau"],
    ],
  },
  sunday: {
    title: ["Fin Prêt fait la liste.", "Toi, tu cuisines."],
    lead: `Les courses sont triées par rayon. Dimanche, l'application te dit quoi lancer, et quand : cinq plats en ${hm(ex.sessionMinutes)} environ.`,
    shopping: `Écran Courses de l'application : articles triés par rayon, 8 sur ${shoppingCount} déjà cochés.`,
    session:
      "Écran de session de l'application : étape 15 sur 21, à l'heure, fondre les poireaux des pâtes au saumon, minuteur de 12 minutes.",
    dish: "Les pâtes au saumon, terminées",
  },
  evening: {
    title: ["Mercredi soir.", "Deux minutes."],
    lead: [
      "La bolognaise passe au",
      "micro-ondes",
      ". Les pâtes au saumon demandent 15 à 25 minutes. L'application te dit la veille quoi décongeler.",
    ],
    dish: "Assiette de bolognaise de dinde et lentilles, prête à servir",
  },
  pricing: {
    title: "14 jours pour goûter.",
    lead: "Sans carte. Ensuite, gratuit ou abonnement.",
    plans: [
      { name: "Gratuit", price: "0 €", text: "Menu, courses, session. Trois changements par semaine." },
      { name: "Au mois, sans engagement", price: "5,99 €", text: "En plus : changements illimités, invités, rappels." },
      { name: "À l'année", price: "49,99 €", text: "Soit 4,17 € par mois." },
    ],
  },
  faq: {
    title: "Et chez toi ?",
    items: [
      { q: "Forcément le dimanche ?", a: "Non. Tu choisis le jour de ta session." },
      { q: "Et la cantine ?", a: "Tu dis qui est à table à chaque repas. Les quantités et la liste suivent." },
      { q: "Un plat ne plaît pas ?", a: "Tu le changes. Le catalogue compte plus de 1 000 recettes, goûters compris." },
      { q: "Allergies, végétarien ?", a: "Oui, avec des filtres. En cas d'allergie, vérifie toujours les étiquettes." },
    ],
    more: "Autres questions",
  },
  footer: {
    title: ["Dimanche prochain,", "tu es fin prêt."],
    nav: "Pied de page",
    legal: "Informations légales",
    /** Pages publiques du catalogue : liens toujours actifs, pour que les robots les découvrent depuis l'accueil. */
    explore: [
      { href: "/recettes", label: "Recettes" },
      { href: "/menus", label: "Menus de la semaine" },
      { href: "/batch-cooking", label: "Guides batch cooking" },
      { href: "/menu-de-la-semaine/cantine", label: "Dîners selon la cantine" },
    ],
    links: [{ href: "/associations", label: "Associations de parents" }],
    legalLinks: [
      { href: "/cgu", label: "CGU" },
      { href: "/cgv", label: "CGV" },
      { href: "/confidentialite", label: "Confidentialité" },
      { href: "/mentions-legales", label: "Mentions légales" },
    ],
  },
} as const);
