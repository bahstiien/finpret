-- Nouveaux comptes : pas d'e-mails d'information sans accord explicite (RGPD), quel que soit le mode d'inscription.
-- Seule la valeur par défaut change : les préférences des comptes existants restent telles quelles.
alter table public.user_settings
  alter column notifications set default '{"marketingEmails": false}'::jsonb;
