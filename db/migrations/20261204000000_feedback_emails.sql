-- E-mails de collecte d'avis (docs/EMAILS_AVIS.md) : type « feedback », une clé de message au plus par compte.
alter table public.notification_log drop constraint if exists notification_log_kind_check;
alter table public.notification_log add constraint notification_log_kind_check
  check (kind in ('dinner', 'thaw', 'shopping', 'session', 'test', 'canteen_published', 'trial_ending', 'streak_paused',
    'renewal_notice', 'onboarding', 'feedback'));
create unique index if not exists notification_log_feedback_key
  on public.notification_log (user_id, (payload->>'key')) where kind = 'feedback';
