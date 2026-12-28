-- Mots de l'école (spec-papiers-ecole.md §5.1) : une ligne = un enfant, une chose, une date.
-- Données d'enfants : seul `label` porte du texte saisi ; il ne doit sortir ni dans les journaux ni dans les événements.
create table public.school_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  paper_id uuid not null,
  kind text not null check (kind in ('sign', 'pay', 'bring', 'date')),
  label text not null check (char_length(label) between 1 and 120),
  date date not null,
  time text check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  done_at timestamptz,
  done_by uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (member_id, kind, date, label)
);

create index school_items_household_date_idx on public.school_items (household_id, date);
-- Effacement 30 jours après la date, tous foyers confondus.
create index school_items_date_idx on public.school_items (date);

alter table public.school_items enable row level security;

create policy school_items_select on public.school_items for select
  using (public.is_household_member(household_id));
create policy school_items_insert on public.school_items for insert
  with check (public.can_edit_household(household_id) and public.member_household(member_id) = household_id);
create policy school_items_update on public.school_items for update
  using (public.can_edit_household(household_id))
  with check (public.can_edit_household(household_id) and public.member_household(member_id) = household_id);
create policy school_items_delete on public.school_items for delete
  using (public.can_edit_household(household_id));

revoke all on public.school_items from anon;

-- Le rappel de la veille passe par le journal d'envoi (un par compte et par jour, sans texte).
alter table public.notification_log drop constraint if exists notification_log_kind_check;
alter table public.notification_log add constraint notification_log_kind_check
  check (kind in ('dinner', 'thaw', 'shopping', 'session', 'test', 'canteen_published', 'trial_ending', 'streak_paused',
    'renewal_notice', 'onboarding', 'feedback', 'school'));
