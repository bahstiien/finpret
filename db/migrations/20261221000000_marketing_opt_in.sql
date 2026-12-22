-- Nouveaux comptes : pas d'e-mails d'information sans accord explicite (RGPD), quel que soit le mode d'inscription.
-- Le rappel de fin d'essai, message de service, a son propre réglage et reste actif.
-- Seule la valeur par défaut change : les préférences des comptes existants restent telles quelles.
alter table public.user_settings
  alter column notifications set default '{"marketingEmails": false, "trialEmail": true}'::jsonb;
