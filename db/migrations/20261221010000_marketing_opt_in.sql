-- Nouveaux comptes : pas d'e-mails d'information sans accord explicite (RGPD), quel que soit le mode d'inscription.
-- Le rappel de fin d'essai, message de service, a son propre réglage et reste actif.
-- Comptes existants : voir 20261222000000_marketing_reset.sql.
alter table public.user_settings
  alter column notifications set default '{"marketingEmails": false, "trialEmail": true}'::jsonb;
