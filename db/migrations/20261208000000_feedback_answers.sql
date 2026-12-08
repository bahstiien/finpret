-- Réponses aux formulaires d'avis (docs/EMAILS_AVIS.md) : une réponse par compte et par e-mail, modifiable.
-- Le formulaire est ouvert depuis l'e-mail par un lien signé (sans connexion) ; synthèse dans /admin/avis.
create table if not exists public.feedback_answers (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  key text not null check (key in ('no_session', 'session_1', 'session_10', 'no_session_30')),
  answers jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, key)
);
create index if not exists feedback_answers_key_idx on public.feedback_answers (key, updated_at desc);

-- Aucun accès client : l'action serveur vérifie le lien signé puis écrit avec `service_role`.
alter table public.feedback_answers enable row level security;
revoke all on public.feedback_answers from anon, authenticated;
revoke all on sequence public.feedback_answers_id_seq from anon, authenticated;
grant select, insert, update, delete on public.feedback_answers to service_role;
grant usage on sequence public.feedback_answers_id_seq to service_role;
