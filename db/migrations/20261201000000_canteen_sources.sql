-- Cantine : import d'une photo du menu, et lien du menu relu chaque semaine par l'association (par école).
alter table public.canteen_menus drop constraint if exists canteen_menus_source_check;
alter table public.canteen_menus
  add constraint canteen_menus_source_check check (source in ('manual', 'pdf', 'url', 'image'));

-- Lien suivi : relu chaque semaine par la tâche planifiée, les menus trouvés sont publiés d'office.
alter table public.association_schools add column if not exists menu_url text
  check (menu_url is null or char_length(menu_url) <= 2000);
