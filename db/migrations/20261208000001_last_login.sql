-- Dernière connexion d'un compte (fiche contact du back-office) : mise à jour à chaque nouvelle session.
-- Les sessions étant supprimées à la déconnexion ou à l'expiration, max(sessions) ne suffit pas.
alter table auth.users add column if not exists last_login_at timestamptz;
update auth.users u set last_login_at = s.last from (
  select user_id, max(created_at) as last from auth.sessions group by user_id
) s where s.user_id = u.id and u.last_login_at is null;
