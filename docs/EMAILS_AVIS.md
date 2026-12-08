# E-mails de collecte d'avis

Quatre e-mails courts, signés d'une personne. Chacun mène, par un bouton, à un **formulaire d'avis** (`/avis/[clé]`) : lien signé (HMAC du compte et de l'e-mail), ouvert sans connexion, une réponse par compte et par e-mail, modifiable (table `feedback_answers`). Répondre à l'e-mail reste possible (Reply-To). Ton Fin Prêt : tutoiement, phrases courtes.

**Questions** : `src/lib/feedback-form.ts` (les réponses stockent des identifiants d'option stables). **Synthèse** : `/admin/avis`, réservé au rôle `owner` : envois, réponses et taux par e-mail, NPS, réponse la plus fréquente par question, comptes à recontacter (appel ou aide acceptés), puis détail question par question avec les réponses écrites.

**Branchement** : `runFeedbackEmails` (`src/server/feedback-emails.ts`), appelé par le planificateur `/api/cron/notify` toutes les 15 min ; règle d'envoi pure dans `src/engine/feedback-emails.ts`, textes dans `src/i18n/feedback-emails.ts`, formulaires dans `src/lib/feedback-form.ts`. Envoi à partir de 10 h (heure du foyer), une fois par compte et par message (`notification_log`, type `feedback`), seulement si le compte accepte les e-mails. Rattrapage limité à 4 jours : les comptes anciens ne reçoivent rien au déploiement. Reply-To : `CONTACT_EMAIL` (par défaut bonjour@finpret.app).

---

Les listes de réponses ci-dessous sont désormais les options du formulaire (le texte de l'e-mail résume les questions).

## 1. Compte créé, aucune session commencée

**Déclencheur** : 3 jours après la création du compte, aucune session commencée dans ses foyers (événement `session_started`).

**Objet** : Qu'est-ce qui t'a arrêté ?
**Pré-en-tête** : Une réponse en un chiffre, ça m'aide énormément.

> Bonjour {prenom},
>
> Tu as créé ton compte Fin Prêt il y a quelques jours, et ta première session de cuisine t'attend. Chacun son rythme, c'est très bien.
>
> Si quelque chose t'a freiné, j'aimerais vraiment le savoir. **Réponds simplement à cet e-mail avec le chiffre qui te correspond :**
>
> 1. Pas encore eu le temps, j'attends le bon week-end
> 2. Les recettes ne me tentaient pas, ou ne collaient pas à mon foyer (enfants, régime, allergies…)
> 3. Cuisiner 2 h 30 d'affilée, ça me fait un peu peur
> 4. Je n'ai pas bien compris par où commencer
> 5. Le prix de l'abonnement après l'essai
> 6. Autre chose (dis-m'en deux mots)
>
> Je lis toutes les réponses moi-même, et elles décident directement de ce qu'on améliore.
>
> Si tu veux te lancer, ta semaine t'attend :
>
> **[Choisir mon premier menu]({lien_app}/semaine)**
>
> Bastien, de Fin Prêt

---

## 2. Lendemain de la première session (session +1)

**Déclencheur** : 2 jours après la première session terminée (`session_done`). Le lendemain est déjà pris par « Bravo, ta première session est faite » de la prise en main.

**Objet** : Alors, ce premier dimanche ?
**Pré-en-tête** : 3 questions, 1 minute.

> Bonjour {prenom},
>
> Tu viens de cuisiner ta première semaine avec Fin Prêt. Bravo, c'est la session la plus dure : la suite va plus vite.
>
> J'aimerais savoir comment ça s'est vraiment passé. **Réponds à cet e-mail, même en vrac :**
>
> 1. **Combien de temps ça t'a pris**, à peu près ? (on annonce 2 h 30 : on est loin ?)
> 2. **Le moment le plus pénible** : les courses, la préparation, suivre les étapes, la vaisselle, ou le rangement en boîtes ?
> 3. **Une chose que tu changerais** dans l'appli ou dans les recettes.
>
> Et si tu as une photo de tes boîtes, je suis preneur.
>
> Merci, ça nous aide beaucoup à rendre la prochaine session plus simple.
>
> Bastien, de Fin Prêt

---

## 3. Après la dixième session (session +10)

**Déclencheur** : le lendemain de la 10e session terminée (sessions comptées sur les foyers du compte).

**Objet** : 10 sessions, on peut en parler ?
**Pré-en-tête** : Ton avis compte encore plus maintenant.

> Bonjour {prenom},
>
> Ça fait 10 sessions que tu cuisines avec Fin Prêt. Une centaine de repas faits maison : chapeau.
>
> Tu connais maintenant l'appli mieux que personne. **Est-ce que tu veux bien répondre à ces quelques questions ?**
>
> 1. **Qu'est-ce que Fin Prêt a changé** dans tes semaines ? (temps, budget, charge mentale, gaspillage…)
> 2. **Qu'est-ce qui te manquerait le plus** si l'appli disparaissait demain ?
> 3. **Qu'est-ce qui pourrait te faire arrêter** ?
> 4. **De 0 à 10**, recommanderais-tu Fin Prêt à un proche ?
>
> Et une dernière : accepterais-tu un **appel de 15 minutes** pour en parler de vive voix ? Réponds « oui » et je te propose un créneau.
>
> Merci d'être là depuis le début.
>
> Bastien, de Fin Prêt

---

## 4. Un mois après l'inscription, toujours aucune session (no_session_30)

**Déclencheur** : 30 jours après la création du compte, aucune session commencée dans ses foyers (rattrapage 4 jours, une seule fois).

**Objet** : Un mois déjà : on t'aide à démarrer ?
**Pré-en-tête** : Ton avis, et un coup de main si tu veux.

Formulaire « Qu'est-ce qui coince ? » : ce qui a tenu éloigné de la première session (choix, obligatoire : temps, recettes, durée, pas compris, prix, autre solution trouvée, autre), ce qui donnerait envie de s'y mettre (texte), « Veux-tu qu'on prépare ta première semaine ensemble ? » (oui/non : apparaît dans « À recontacter »). Bouton secondaire « Choisir mon premier menu ».

---

Pied de page commun (e-mails 1 à 4) :
> Tu reçois cet e-mail car tu as un compte Fin Prêt. [Se désinscrire]({lien_desinscription})
