/**
 * Textes de l'accueil (« Ce soir ? Déjà prêt. »). Tutoiement, espaces insécables avant « ? : ; ! ».
 *
 * Règle éditoriale : chaque chiffre ou fonction annoncé ici doit exister dans le produit. Les chiffres de
 * l'exemple de semaine (`example`) et du catalogue sont vérifiés par `src/engine/landing-example.test.ts`,
 * qui régénère la semaine avec le vrai moteur. Fonctions reportées (`src/lib/features.ts`) : ne pas les citer.
 */

const hm = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
/** Personnes à table à un repas de l'exemple : 4 le soir (3,25 portions), 2 le midi (les enfants sont à la cantine). */
export const atTable = (portions: number) => (portions > 2 ? 4 : 2);

/** Exemple de semaine : sortie du moteur (graine 1, semaine du 1er mars 2027, réglages et équipement par défaut). */
export const landingExample = {
  weekStart: "2027-03-01",
  household: "2 adultes et 2 enfants de 7 et 4 ans, qui mangent à la cantine le midi en semaine",
  meals: 10,
  recipes: 5,
  portions: 26.25,
  /** Durée estimée par l'application (minutes) : niveau « à l'aise », puis niveau « débutant » (+20 % par étape). */
  sessionMinutes: 163,
  beginnerMinutes: 167,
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
    { at: 23, text: "Velouté chou-fleur : découpe, puis deux fournées de 25 min." },
    { at: 34, text: "Bolognaise dinde-lentilles : découpe, mijotage (25 min), pâtes." },
    { at: 60, text: "Curry pois chiches-épinards : découpe, curry (20 min), riz." },
    { at: 75, text: "Pâtes saumon-poireaux : découpe, poireaux, saumon." },
    { at: 113, text: "Refroidissement : minuteur de 25 min." },
    { at: 138, text: "Portionnage : 10 boîtes étiquetées." },
    { at: 153, text: "Rangement : 7 repas au frigo, 3 au congélateur." },
  ],
} as const;

const ex = landingExample;
export const shoppingCount = ex.shopping.reduce((n, g) => n + g.items.length, 0);

/**
 * Compte rond par défaut, préfixé de « + » : à la dizaine sous 100, à la cinquantaine au-delà
 * (59 → « +50 », 249 → « +200 », 1 020 → « +1 000 »). Toujours inférieur ou égal au vrai nombre.
 */
export const plusRound = (n: number) => {
  const step = n < 100 ? 10 : 50;
  return `+${(n - (n % step)).toLocaleString("fr-FR").replace(/\s/g, " ")}`;
};

/** Questions de l'essentiel (page /faq) ; l'accueil en reprend quatre. */
export const faqEssentiel = [
  {
    q: "Qu'est-ce que le batch cooking ?",
    a: "C'est cuisiner en une session plusieurs repas de la semaine, puis les conserver au frigo ou au congélateur. Fin Prêt compose le menu, prépare la liste de courses et te guide pendant la session.",
  },
  {
    q: "Faut-il une carte bancaire pour essayer ?",
    a: "Non. Tu te connectes avec ton e-mail et tout est ouvert. Les 14 jours comptent à partir de ta première session prévue. Tu ne donnes une carte que si tu choisis de t'abonner.",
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
] as const;

const faqHome = [1, 4, 5, 7].map((i) => faqEssentiel[i]!);

/** Accueil « Ce soir ? Déjà prêt. » : typographie géante, téléphone animé, aplats du DS. */
export const home = {
  nav: { pill: "Ta semaine, en quatre écrans", login: "Connexion", start: "Commencer" },
  hero: {
    h1: "Batch cooking en famille : ce soir ? Déjà prêt.",
    sticker: "Batch cooking en famille",
    /** Deux lignes géantes ; le mot de droite se remplit pendant l'histoire du téléphone (insécable avant « ? »). */
    words: ["Ce", "Soir ?", "Déjà", "Prêt."],
    lead: "Fin Prêt choisit le menu de saison de ton foyer, trie les courses par rayon et te guide pendant une seule session. En semaine, plus rien à décider.",
    cta: "Préparer ma semaine",
    load: "Ta charge mentale",
    loadLevels: ["Lourde", "En baisse", "Légère", "Envolée"],
    worries: ["On mange quoi cette semaine ?", "Il faut faire les courses", "Quand est-ce que je cuisine ?", "Décongeler quoi, déjà ?"],
    band: (recipes: string) => [`${recipes} recettes`, `${ex.meals} repas`, "1 session le dimanche", `${shoppingCount} articles, 1 liste`, "14 jours offerts"],
  },
  statement: {
    pill: "Ce qui disparaît",
    /** Mots qui se remplissent au défilement ; [texte, aplat, encre] pour les mots encadrés. */
    words: [["Zéro", "var(--pink)", "var(--ink)"], "dîner", "à", "inventer.", ["Une session", "var(--violet-strong)", "var(--on-violet)"], "le", "dimanche."] as const,
    cta: "Préparer ma semaine",
  },
  steps: {
    menu: {
      pill: "1 · Le menu se compose",
      word: "Menu.",
      lead: `${ex.meals} repas de saison pour ton foyer, en ${ex.recipes} recettes.`,
      control: "Tu gardes la main : tu changes un plat, tu déplaces un repas, tu dis qui est à table. Les quantités suivent.",
    },
    courses: {
      pill: "2 · Les courses se trient",
      word: "Courses.",
      lead: `${shoppingCount} articles en ${ex.shopping.length} rayons, en contenants du commerce. Vous cochez à deux, la liste reste lisible sans réseau.`,
    },
    session: {
      pill: "3 · La session te guide",
      word: "Session.",
      lead: `Une seule séance, le jour que tu choisis. Les étapes dans l'ordre, les minuteurs en parallèle, ${ex.boxes} boîtes étiquetées à la fin.`,
      cta: "Commencer ma première semaine",
    },
  },
  catalogue: {
    pill: "Le catalogue",
    title: (n: string) => `${n} recettes`,
    outline: "qui donnent faim.",
    cta: "Voir les recettes",
    cards: [
      { kind: "plat", label: "Plats", text: "Mijotés, gratins, currys : ils se gardent et se réchauffent.", tone: "var(--banane)", ink: "var(--ink)", id: "x4_ragu_paleron", name: "Ragù de paleron" },
      { kind: "soupe", label: "Soupes", text: "Veloutés et soupes complètes, avec ce qu'il faut à table.", tone: "var(--green)", ink: "var(--ink)", id: "veloute_choufleur", name: "Velouté chou-fleur" },
      { kind: "simple", label: "Dîners express", text: "Pour les soirs sans boîte prévue.", tone: "var(--blue)", ink: "var(--ink)", id: "pizza", name: "Pizza maison" },
      { kind: "gouter", label: "Goûters", text: "Faits maison, à préparer en famille.", tone: "var(--violet-strong)", ink: "var(--on-violet)", id: "c-muffins", name: "Muffins aux fruits rouges" },
    ],
  },
  proof: {
    pill: "La preuve",
    title: "Noir sur",
    outline: "blanc.",
    lead: `Une vraie semaine générée par l'application : ${ex.household.replace(/, qui/, " qui")}.`,
    stats: [
      { label: "Repas prêts", n: String(ex.meals) },
      { label: "De cuisine, une fois", n: hm(ex.sessionMinutes) },
      { label: "Articles, une liste", n: String(shoppingCount) },
    ],
    cta: "Recevoir ma première semaine",
    ticket: {
      label: "Ticket de la semaine d'exemple",
      head: "Fin Prêt · ta semaine",
      week: "Semaine du 1er mars",
      more: (n: number) => `… et ${n} autres articles`,
      recipes: "Recettes",
      session: "Session du dimanche",
      ready: "Repas prêts",
      toDecide: "Repas à décider",
      bye: "Merci, à dimanche",
    },
  },
  pricing: {
    pill: "Tarifs",
    days: "14",
    title: "jours",
    outline: "pour essayer.",
    plans: [
      { name: "Gratuit", price: "0 €", per: "pour toujours", note: "Sans carte bancaire", items: ["Menu de saison chaque semaine", "Liste de courses par rayon", "Session guidée", "3 changements de plat par semaine"], cta: "Commencer gratuitement" },
      { name: "Au mois", price: "5,99 €", per: "/ mois", note: "Sans engagement", items: ["Tout le gratuit", "Changements de plat illimités", "Déplacer un repas, ajouter des invités", "Rappels du soir et de décongélation", "Garde-manger, impression, 8 comptes"], cta: "Choisir le mois" },
      { name: "À l'année", price: "49,99 €", per: "/ an", note: "Soit 4,17 € par mois", items: ["Tout le mensuel", "Payé une fois par an", "21,89 € d'économie sur l'année"], cta: "Essayer 14 jours offerts", badge: "−30 %" },
    ],
  },
  asso: {
    pill: "Associations de parents d'élèves",
    title: "Une asso,",
    outline: "toute une école.",
    lead: "Vous êtes au bureau d'une association de parents d'élèves ? Proposez Fin Prêt aux familles de l'école : elles profitent d'une offre réservée, et chaque abonnement soutient les projets de votre association.",
    offer: { kicker: "Pour les familles", big: "30 jours", title: "offerts avec le code de l'association", text: ["Puis ", "39,99 €", " la première année au lieu de ", "49,99 €", "."] },
    canteen: { kicker: "La cantine", title: "Les menus de l'école, dans la semaine de chaque famille", text: "Vous publiez les menus de la cantine. Les familles rattachées les retrouvent dans l'app, et Fin Prêt signale quand le dîner prévu ressemble au déjeuner." },
    kit: { kicker: "Le kit à imprimer", band: "Fin Prêt × votre école", line: "10 repas, une session le dimanche.", offer: "30 jours offerts", code: "{{code}}", text: "Une affiche et un flyer avec le code de votre association." },
    cta: "Voir l'offre associations",
    code: "J'ai un code d'association",
  },
  faq: { title: "Les questions", more: "Toutes les questions fréquentes", items: faqHome },
  final: {
    title: "Dimanche prochain, tu es fin prêt.",
    cta: "Créer mon compte",
    login: "J'ai déjà un compte",
    wordmark: "Fin prêt",
    bar: "14 jours offerts, sans carte",
    barCta: "S'inscrire",
  },
  footer: {
    nav: "Pied de page",
    legal: "Informations légales",
    /** Pages publiques du catalogue : liens toujours actifs, pour que les robots les découvrent depuis l'accueil. */
    explore: [
      { href: "/recettes", label: "Recettes" },
      { href: "/menus", label: "Menus de la semaine" },
      { href: "/batch-cooking", label: "Guides batch cooking" },
      { href: "/faq", label: "Questions fréquentes" },
    ],
    links: [{ href: "/associations", label: "Associations" }],
    legalLinks: [
      { href: "/cgu", label: "CGU" },
      { href: "/cgv", label: "CGV" },
      { href: "/confidentialite", label: "Confidentialité" },
      { href: "/mentions-legales", label: "Mentions légales" },
    ],
  },
} as const;

/** Réplique des écrans mobiles réels (Semaine, Courses, Session) pour le téléphone animé de l'accueil. Export à part : le seul texte chargé côté client. */
export const homePhone = {
  account: "Mon compte",
  more: "Plus d'actions",
  tabs: ["Menu", "Découvrir", "Courses", "Stock", "Session"],
  left: "Articles restants",
  semaine: {
    kicker: "Semaine du 1er mars",
    title: "Menu de la semaine",
    helloPlan: "Bonjour, Sam 👋 ",
    helloEat: "Bonsoir, Sam 👋 Ce soir : ",
    tonight: "bolognaise dinde-lentilles",
    banner: { kicker: "Dimanche · session", title: `Toute la semaine en ${hm(ex.sessionMinutes)}`, cta: "C'est parti" },
    seg: ["Au jour le jour", "Organiser"],
    segLabel: "Vue du menu",
    today: "aujourd'hui",
    easy: "Facile",
    how: {
      reheat: "Réchauffe et sers.",
      pasta: "Cuis les pâtes, réchauffe doucement la sauce.",
      thaw: "Sortie du congélateur la veille. Réchauffe et sers.",
    },
    /** Semaine d'exemple du moteur : [jour, midi, soir], chaque repas [recette (index de recipesList), libellé, geste]. */
    week: [
      ["LUN 1", [2, "Midi · à réchauffer", "reheat"], [0, "Soir · 15 à 25 min", "pasta"]],
      ["MAR 2", [0, "Midi · 15 à 25 min", "pasta"], [4, "Soir · à réchauffer", "reheat"]],
      ["MER 3", [3, "Midi · à réchauffer", "reheat"], [1, "Soir · à réchauffer", "reheat"]],
      ["JEU 4", [1, "Midi · du congélateur", "thaw"], [4, "Soir · à réchauffer", "reheat"]],
      ["VEN 5", [3, "Midi · du congélateur", "thaw"], [2, "Soir · du congélateur", "thaw"]],
    ],
    snack: { label: "Goûter", name: "Gâteau au yaourt et pépites de chocolat", parts: ". 8 parts." },
    thaw: { lead: "Avant de dormir :", text: " sors la bolognaise dinde-lentilles du congélateur." },
  },
  courses: {
    kicker: "Triée par rayon",
    title: "Courses",
    share: "Partager la liste",
    progress: "Où j'en suis",
    of: (n: number) => `${n} / ${shoppingCount} articles`,
    segLabel: "Filtre des courses",
    seg: (n: number) => [`Tout · ${shoppingCount}`, `À faire · ${shoppingCount - n}`, `Réglé · ${n}`],
    aisles: [
      ["Viande et poisson", [["Pavés de saumon", "3 pavés de 125 g"], ["Haché de dinde", "790 g"], ["Épaule d'agneau désossée", "920 g"]]],
      ["Crèmerie et œufs", [["Fromage blanc", "1 pot de 500 g"], ["Parmesan râpé", "100 g"], ["Œufs", "1"]]],
    ],
  },
  session: {
    oven: { dish: "Agneau confit", where: "cuisson · four", more: "+5 min" },
    band: `14:00 → fin prévue ${hm(14 * 60 + ex.sessionMinutes).replace(" h ", ":")}`,
    step: `Étape 4 sur ${ex.sessionSteps.length}`,
    onTime: "À l'heure",
    back: "Revenir au menu",
    where: "Plaque 1",
    at: "14:34",
    title: "Mijoter la bolognaise",
    meta: "Bolognaise dinde-lentilles · étape 2 sur 3 de la recette · 10 min de travail + 25 min de cuisson",
    need: "Il te faut",
    needs: "Haché de dinde 790 g, lentilles corail 500 g, tomates concassées 4 boîtes",
    tasks: ["Faire revenir la dinde", "Ajouter lentilles et tomates", "Couvrir, feu doux"],
    launch: "Lancer le minuteur de 25 min",
    launched: "Minuteur lancé",
    prev: "Étape précédente",
    next: "Étape suivante",
  },
  notif: { title: "Fin Prêt · avant de dormir", text: "Sors la bolognaise dinde-lentilles du congélateur pour demain midi." },
} as const;
