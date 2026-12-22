-- Minuteurs lancés ou prolongés sans réseau : le téléphone donne leur heure de fin, enregistrée à son retour.
-- Sans p_ends_at (version précédente de l'application), le calcul reste fait depuis now().

drop function if exists public.session_start_timer(uuid, text, text, int, int);
create or replace function public.session_start_timer(
  p_week uuid, p_id text, p_label text, p_minutes int, p_step int, p_ends_at timestamptz default null)
returns void language sql security invoker set search_path = ''
as $$
  update public.sessions
     set timers = (
       select coalesce(jsonb_agg(t), '[]'::jsonb) from jsonb_array_elements(timers) t
       where (t ->> 'step')::int <> p_step or t ? 'doneAt'
     ) || jsonb_build_array(jsonb_build_object(
       'id', p_id, 'label', p_label, 'minutes', p_minutes, 'step', p_step,
       'endsAt', to_char(coalesce(p_ends_at, now() + make_interval(mins => p_minutes)) at time zone 'utc',
         'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
   where week_id = p_week
$$;

drop function if exists public.session_timer(uuid, text, text);
create or replace function public.session_timer(
  p_week uuid, p_id text, p_action text, p_ends_at timestamptz default null)
returns void language sql security invoker set search_path = ''
as $$
  update public.sessions
     set timers = (
       select coalesce(jsonb_agg(
         case when t ->> 'id' <> p_id then t
              when p_action = 'snooze' then t || jsonb_build_object('endsAt', to_char(
                coalesce(p_ends_at, greatest(now(), (t ->> 'endsAt')::timestamptz) + interval '5 minutes')
                  at time zone 'utc',
                'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
              else t || jsonb_build_object('doneAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
         end), '[]'::jsonb)
       from jsonb_array_elements(timers) t)
   where week_id = p_week
$$;

grant execute on function public.session_start_timer(uuid, text, text, int, int, timestamptz),
  public.session_timer(uuid, text, text, timestamptz) to authenticated;
revoke execute on function public.session_start_timer(uuid, text, text, int, int, timestamptz),
  public.session_timer(uuid, text, text, timestamptz) from anon, public;
