-- Essai de 14 jours compté depuis la première session prévue, fixée une seule fois à la fin de l'onboarding
-- (src/server/trial-start.ts). Nulle : pas encore fixée, l'essai court depuis la création du foyer (déclencheur inchangé).
alter table public.subscriptions add column trial_starts_on date;

-- Foyers déjà inscrits : date fixée à leur création, leur essai ne bouge pas.
update public.subscriptions s set trial_starts_on = h.created_at::date
from public.households h where h.id = s.household_id;
