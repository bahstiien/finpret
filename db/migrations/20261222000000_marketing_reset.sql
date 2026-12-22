-- Comptes existants : l'onboarding écrasait le refus de la newsletter, refus et accords ne se distinguent plus.
-- Tout le monde repasse à « non » ; chacun peut réactiver dans Réglages › Profil.
-- Le rappel de fin d'essai continue, sauf pour les comptes qui avaient déjà coupé ces e-mails.
update public.user_settings
set notifications = coalesce(notifications, '{}'::jsonb) || jsonb_build_object(
  'marketingEmails', false,
  'trialEmail', coalesce(notifications -> 'trialEmail', notifications -> 'marketingEmails', 'true'::jsonb)
);
