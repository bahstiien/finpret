# API prospects associations (agent Codex)

`POST https://finpret.app/api/prospects`, qui alimente `/admin/prospects` (pipeline associations).

- En-tête `Authorization: Bearer <PROSPECTS_API_KEY>` (variable à définir dans `.env.production` : `openssl rand -hex 32`). Sans clé côté serveur, tout est refusé (401).
- Corps JSON : `email` (obligatoire, adresse **de l'association**), `association` (obligatoire), `school`, `city`, `families` (entier), `stage`, `note` (2000 caractères max). Rien d'autre n'est conservé.
- `stage` : `to_contact` (défaut), `contacted`, `presented`, `kit_sent`, `partner`, `lost`. Correspondance avec `suivi-prospects.csv` : a_contacter = `to_contact` ; contacte, relance1, relance2 = `contacted` ; rdv = `presented` ; signe = `partner` ; refus, sans_reponse = `lost`.
- Idempotent par adresse (sans casse) : un deuxième appel met à jour la même fiche. L'étape n'avance que vers l'avant, sauf `lost`, définitive (un « stop » ne se rouvre jamais). Une note vide efface la note.
- Réponses : `200 {id, created, stage}`, `400 {error:"invalid", issues}`, `401`.

```bash
curl -sS https://finpret.app/api/prospects \
  -H "Authorization: Bearer $PROSPECTS_API_KEY" -H "Content-Type: application/json" \
  -d '{"email":"ape.tilleuls@exemple.fr","association":"APE des Tilleuls","city":"Élancourt","stage":"to_contact","note":"Mail 1 préparé"}'
```

À ajouter au prompt de l'agent : « Après chaque mail préparé, appelle cette API (`to_contact`) ; quand Bastien confirme l'envoi, rappelle-la avec `contacted` ; sur un « stop », `lost`. »
