-- Import de recettes par lien : allergènes des ingrédients du foyer et quota (SPEC §8.8, feature-import-recettes.md).

-- null : le foyer ne sait pas (la recette n'est jamais proposée à un foyer allergique) ; '{}' : aucun allergène.
alter table public.household_ingredients add column allergens text[] check (allergens <@ array[
  'gluten', 'crustaces', 'oeufs', 'poisson', 'arachides', 'soja', 'lait', 'fruits_a_coque', 'celeri', 'moutarde',
  'sesame', 'sulfites', 'lupin', 'mollusques'
]);

-- Imports du mois qui comptent : les pages lues. Ni les échecs, ni la saisie à la main ; une lecture en cours réserve
-- sa place 10 minutes, pour qu'un arrêt du serveur ne la garde pas jusqu'à la fin du mois.
create function public.recipe_imports_used(p_household uuid)
returns integer language sql stable set search_path = ''
as $$
  select count(*)::int from public.recipe_imports
  where household_id = p_household
    and created_at >= date_trunc('month', now())
    and method is distinct from 'manual'
    and (status in ('parsed', 'validated')
      or (status = 'pending' and created_at > now() - interval '10 minutes'));
$$;
revoke all on function public.recipe_imports_used(uuid) from public, anon;
grant execute on function public.recipe_imports_used(uuid) to authenticated, service_role;

-- Plafond de la base, quelle que soit l'offre. La limite de l'offre gratuite (5) est vérifiée par l'application.
create or replace function public.recipe_imports_quota()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.method is distinct from 'manual' and public.recipe_imports_used(new.household_id) >= 30 then
    raise exception 'quota d''import atteint' using errcode = 'P0001', hint = 'import_quota';
  end if;
  return new;
end;
$$;
