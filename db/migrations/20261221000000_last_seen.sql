-- Dernière visite d'un compte (back-office) : posée à l'usage, une fois par heure au plus (src/server/session.ts).
-- `last_login_at` ne bouge qu'à la connexion, or une session dure 30 jours glissants.
alter table auth.users add column if not exists last_seen_at timestamptz;
