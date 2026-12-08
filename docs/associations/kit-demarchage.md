# Kit de démarchage : associations de parents d'élèves

Objectif (roadmap phase 1.4) : signer 2 ou 3 associations pilotes, avec un lancement auprès des familles à la rentrée de janvier.
Suivi des contacts : `suivi-prospects.csv` dans ce dossier.

---

## 0. À régler avant le premier envoi

| # | Point | Pourquoi |
|---|---|---|
| 1 | **Le contrat `/partenariat-associations` affiche « TODO(juriste) » en production.** | La landing promet « Contrat de partenariat clair ». Un trésorier qui clique tombe sur une page vide et la discussion s'arrête là. Il faut le texte avant de signer qui que ce soit. |
| 2 | Recette du parcours complet en production (`docs/MISE_EN_SERVICE.md` §6) : inscription d'une association test, validation dans `/admin`, kit et PDF du tuto, un foyer rattaché avec le code et la remise appliquée. | On envoie des inconnus sur ce parcours : il doit marcher du premier coup. |
| 3 | Tester le formulaire « Recevoir la présentation » de `/associations` (le PDF arrive-t-il, pas en indésirables ?). Les demandes arrivent dans `/admin/prospects`. | C'est la porte de sortie des gens qui ne répondent pas au mail. |
| 4 | Placeholders légaux encore en attente (téléphone, hébergeur, médiateur). | Mentions légales et CGV seront lues par les bureaux. |
| 5 | Envoyer depuis `bonjour@finpret.app` à la main, **pas depuis une campagne Brevo**. 10 à 20 mails par jour maximum. | Du mail froid en masse depuis le domaine abîme sa réputation, et donc les mails de connexion et de facturation des clients. |

---

## 1. Qui cibler

Par ordre de priorité :

1. **Votre propre réseau** : l'association de l'école de vos enfants, celles des amis, des collègues. Un pilote qui vous connaît dit oui plus vite et vous donne un vrai retour. Visez d'abord 1 pilote ici.
2. **Les associations indépendantes (APE, « Les parents de l'école X »)** de votre commune et des communes voisines. Elles décident seules, en une réunion de bureau.
3. **Les conseils locaux FCPE / PEEP** en dernier : ils dépendent d'une fédération, souvent réticente aux partenariats avec une entreprise. Ne pas les exclure, mais ne pas commencer par eux.

Meilleures cibles : écoles maternelles et élémentaires avec cantine (l'argument « menus de la cantine + alerte doublon » y porte le plus), 150 familles et plus.

## 2. Où trouver les contacts

| Source | Ce qu'on y trouve |
|---|---|
| Annuaire de l'éducation (data.education.gouv.fr, jeu « Annuaire de l'éducation ») | La liste des écoles d'une commune avec leur UAI (à reporter dans `/admin/ecoles`). |
| Site de la mairie, rubrique associations / vie scolaire | Nom de l'APE, souvent son adresse e-mail. |
| Site ou blog de l'école, ENT, panneau d'affichage | Composition du bureau, e-mail de l'association. |
| HelloAsso (pages des associations) | Beaucoup d'APE y vendent leurs billets de kermesse : nom exact, ville, bouton de contact. |
| Facebook / Instagram (« APE école … ») | Page de l'association, messagerie. |
| Annuaire des associations (journal-officiel.gouv.fr, RNA) | Nom officiel et numéro RNA (utile pour vérifier qu'elle est déclarée, condition du partenariat). |
| Forum des associations, kermesse, marché de Noël de l'école | Contact direct avec un membre du bureau. |

**Règles de collecte (RGPD, prospection d'associations)** :
- Écrire à l'adresse **de l'association** (ape.xxx@…, contact@…) ou au membre du bureau qui la publie à ce titre. Ne jamais récupérer l'adresse personnelle d'un parent dans un groupe WhatsApp ou une liste de diffusion de l'école.
- Chaque message dit qui vous êtes et permet de refuser (la ligne « répondez stop » des modèles). Un « stop » = ligne passée en `refus` dans le suivi, plus aucun envoi.
- Ne garder dans le suivi que le nécessaire (nom de l'asso, e-mail, statut, notes) et supprimer les refus et les sans-réponse au bout de 6 mois.

## 3. Calendrier

Vacances de Noël : du samedi 19 décembre 2026 au lundi 4 janvier 2027.

| Quand | Quoi |
|---|---|
| 9 → 16 déc. | Mail 1 à toute la liste. Angle : préparer le lancement de janvier, à l'ordre du jour de la prochaine réunion de bureau. |
| 16 → 18 déc. | Relance courte à ceux qui n'ont pas répondu (seulement s'ils ont reçu le mail 1 il y a 5 jours ou plus). |
| 5 → 8 janv. | Relance « rentrée ». Moment le plus favorable : les bureaux se réunissent et cherchent des actions pour le 2e trimestre. |
| 13 → 15 janv. | Dernier message, puis on arrête. |
| Dès un « oui » | Appel ou visio de 15 min, puis checklist du §8. |

## 4. Les e-mails

Texte brut, sans image ni pièce jointe (meilleure délivrabilité, plus personnel). Remplacer les `[crochets]`. Une phrase personnalisée sur l'école ou un événement récent de l'association double les réponses : prenez 2 minutes par mail.

### Mail 1 : premier contact

**Objets possibles** (en tester deux) :
- Une action de financement sans vente de chocolats pour [nom de l'APE]
- [Nom de l'école] : financer vos projets sans gérer de commandes
- Idée pour le 2e trimestre de [nom de l'APE]

> Bonjour,
>
> [Phrase personnelle : « J'ai vu que vous organisiez le marché de Noël samedi » / « Je suis parent à [école voisine] ».]
>
> Je m'appelle [Prénom Nom], je développe Fin Prêt, une application qui aide les familles à organiser les repas de la semaine : un menu de saison prêt en un clic, une liste de courses partagée entre les parents, et pour les écoles partenaires les menus de la cantine sur le téléphone, avec une alerte quand le dîner ressemble au déjeuner.
>
> Je cherche deux ou trois associations de parents pour lancer l'action avec elles en janvier. Le principe :
> - votre association partage un code aux familles (un kit prêt à l'emploi est fourni) ;
> - chaque famille qui s'abonne avec ce code rapporte 8 € par an à l'association, versés chaque trimestre ;
> - les familles ont 30 jours d'essai et 10 € de remise la première année ;
> - pas de stock, pas de commandes, pas d'argent à manipuler, et vous ne voyez jamais qui s'est abonné.
>
> Pour une école de [nombre] familles, si 15 % s'abonnent, cela représente environ [montant] € par an, sans bénévoles mobilisés à chaque fois.
>
> Tout est expliqué ici : https://finpret.app/associations
>
> Est-ce que je peux vous présenter l'idée en 15 minutes, par téléphone ou à votre prochaine réunion de bureau ?
>
> Bonne journée,
> [Prénom Nom]
> Fin Prêt · https://finpret.app · [téléphone]
>
> Si ce message ne vous concerne pas, répondez « stop » et je ne vous écrirai plus.

Calcul du montant : familles × 0,15 × 8 €. 150 familles → 180 €, 200 → 240 €, 300 → 360 €, 400 → 480 €. Ne pas gonfler le pourcentage : c'est l'estimation affichée sur la landing.

### Relance 1 (J+5, même fil)

> Bonjour,
>
> Je me permets de remonter mon message, la fin d'année est chargée pour les bureaux.
>
> Si c'est plus simple pour en parler à votre prochaine réunion, vous pouvez recevoir la fiche de présentation de deux pages ici : https://finpret.app/associations#presentation
>
> Bonne fin de semaine,
> [Prénom]

### Relance 2 (rentrée de janvier, même fil)

> Bonjour et bonne année à toute l'équipe de [nom de l'APE],
>
> Janvier est le bon moment pour lancer une action auprès des familles : les habitudes se reprennent et le 2e trimestre commence.
>
> Fin Prêt peut tourner toute l'année pour votre association avec 10 minutes par mois (la publication des menus de la cantine). Je suis disponible cette semaine ou la suivante pour 15 minutes au téléphone, ou pour passer à votre réunion de bureau.
>
> [Prénom]

### Dernier message (J+20 environ)

> Bonjour,
>
> Je ne vais pas encombrer votre boîte plus longtemps. Si le sujet revient à l'ordre du jour, la présentation reste ici : https://finpret.app/associations, et vous pouvez me répondre à tout moment.
>
> Belle fin d'année scolaire à l'association,
> [Prénom]

## 5. Messages courts (Facebook, Instagram, HelloAsso, formulaire de contact)

> Bonjour ! Je développe Fin Prêt, une appli qui aide les familles à organiser les repas de la semaine (avec le menu de la cantine sur le téléphone). Je cherche 2 ou 3 associations de parents pour une action de financement en janvier : 8 € par an et par famille abonnée reversés à l'association, sans stock ni commandes. À quelle adresse puis-je envoyer la présentation à votre bureau ?

## 6. Appel ou visio de 15 minutes

1. **Écouter d'abord (3 min)** : quelles actions faites-vous cette année ? Combien de familles ? Qu'est-ce qui pèse le plus aux bénévoles ? Y a-t-il une cantine, et qui reçoit les menus ?
2. **Présenter (5 min)** : partager l'écran sur `/associations`, faire tourner le simulateur avec leur nombre de familles, montrer le programme du jour avec le menu de la cantine et l'alerte doublon.
3. **Ce que ça leur demande (2 min)** : 5 min pour créer le compte (RNA ou SIREN, e-mail du bureau, IBAN plus tard), le partage du kit, 10 min par mois pour les menus de la cantine.
4. **Conclure (5 min)** : proposer de créer le compte ensemble maintenant, ou fixer la date de la réunion de bureau et envoyer la fiche de présentation. Noter la prochaine étape et sa date dans le suivi.

## 7. Réponses aux objections

| Objection | Réponse |
|---|---|
| « Il faut l'accord de l'école ? » | Non : c'est l'association qui recommande, par ses canaux (lettre d'info, groupes de parents, événements). L'accord du directeur n'est nécessaire que pour les cartables ou l'affichage dans l'école. |
| « On ne veut pas faire de pub à une entreprise. » | Les familles y gagnent un vrai service (cantine sur le téléphone, courses partagées, remise), l'app n'a pas de publicité, et l'association ne transmet aucune donnée. Comme une vente de chocolats, mais sans stock. |
| « Combien ça rapporte vraiment ? » | 8 € par abonnement annuel, 0,50 € par mois d'abonnement mensuel, versés chaque trimestre dès 20 €. L'estimation dépend des abonnements réels : on ne promet pas de montant. |
| « On va voir qui s'abonne ? » | Non : uniquement des chiffres globaux, regroupés en « moins de 5 » sous 5 familles. |
| « Et si ça ne marche pas ? » | Sans engagement de durée. On arrête quand on veut, les reversements dus restent versés. |
| « C'est payant pour les familles. » | Oui, 5,99 €/mois ou 39,99 € la première année avec le code (au lieu de 49,99 €), après 30 jours d'essai. Les menus de la cantine restent gratuits pour toutes les familles rattachées, abonnées ou non. |
| « C'est imposable ? » | L'association doit être déclarée (RNA ou SIREN). Le traitement fiscal de la recette est à voir avec leur trésorier : ne pas donner de conseil fiscal. |
| « Vous existez depuis quand ? » | Être honnête : le service est récent, ils seraient parmi les premières associations, et vous êtes joignable directement. C'est un argument (écoute, retours pris en compte), pas un défaut à cacher. |
| « Et nos données / celles des enfants ? » | Hébergement en Europe, aucune donnée des enfants demandée à l'association, rien n'est transmis à l'association. |

## 8. Après un « oui »

1. L'association crée son compte sur `https://finpret.app/asso/inscription` (RNA ou SIREN, e-mail du bureau, responsable, écoles).
2. Valider dans `/admin/associations` sous 1 à 2 jours ouvrés (vérifier le RNA sur l'annuaire du Journal officiel). Vérifier que l'école existe dans `/admin/ecoles`, avec son UAI.
3. Le bureau reçoit son code `APE-…` par e-mail, puis récupère le kit dans `/asso/kit` (fiche PDF avec QR code, e-mail type, message pour les groupes de parents).
4. Les aider à publier les menus de la cantine du mois (import PDF de la mairie ou saisie) avant d'envoyer le code aux familles : c'est ce que les parents verront en premier.
5. Ajouter un rappel à J+15 : nombre de familles inscrites, premiers retours. Demander une phrase de témoignage dès que ça se passe bien : la section témoignage de la landing (`testimonial` dans `src/i18n/associations.ts`) reste masquée tant qu'elle est vide.
6. Passer la ligne en `signé` dans le suivi.
