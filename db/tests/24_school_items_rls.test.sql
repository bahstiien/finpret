-- Mots de l'école (spec-papiers-ecole.md §5.1, AC-10) : lecture par le foyer, écriture par les admins et membres.
begin;
select plan(13);

select set_config('t.a', tests.create_user('a-ecole@test.local')::text, true);
select set_config('t.b', tests.create_user('b-ecole@test.local')::text, true);
select set_config('t.v', tests.create_user('v-ecole@test.local')::text, true);

select tests.login_as(current_setting('t.a')::uuid);
select set_config('t.h', public.create_household('Foyer école')::text, true);
select tests.login_as(current_setting('t.b')::uuid);
select set_config('t.h2', public.create_household('Autre foyer école')::text, true);

select tests.login_as(current_setting('t.a')::uuid);
insert into public.invitations (household_id, role) values (current_setting('t.h')::uuid, 'viewer');
select set_config('t.tok', (select token from public.invitations where role = 'viewer'), true);
select tests.login_as(current_setting('t.v')::uuid);
select public.accept_invitation(current_setting('t.tok'));

reset role;
insert into public.members (id, household_id, name, kind)
  values ('00000000-0000-0000-0000-00000000ec01', current_setting('t.h')::uuid, 'Léo', 'child'),
         ('00000000-0000-0000-0000-00000000ec02', current_setting('t.h2')::uuid, 'Zoé', 'child');

select tests.login_as(current_setting('t.a')::uuid);
select lives_ok($$ insert into public.school_items (household_id, member_id, paper_id, kind, label, date)
  values (current_setting('t.h')::uuid, '00000000-0000-0000-0000-00000000ec01', gen_random_uuid(), 'bring', 'maillot', '2027-01-08') $$,
  'un membre du foyer ajoute une ligne');
select throws_ok($$ insert into public.school_items (household_id, member_id, paper_id, kind, label, date)
  values (current_setting('t.h')::uuid, '00000000-0000-0000-0000-00000000ec02', gen_random_uuid(), 'bring', 'gourde', '2027-01-08') $$,
  '42501', null, 'un enfant d''un autre foyer est refusé');
select throws_ok($$ insert into public.school_items (household_id, member_id, paper_id, kind, label, date)
  values (current_setting('t.h')::uuid, '00000000-0000-0000-0000-00000000ec01', gen_random_uuid(), 'bring', 'maillot', '2027-01-08') $$,
  '23505', null, 'le même objet pour le même enfant le même jour n''est noté qu''une fois');

select tests.login_as(current_setting('t.v')::uuid);
select is((select count(*)::int from public.school_items), 1, 'un invité en lecture voit les lignes');
select throws_ok($$ insert into public.school_items (household_id, member_id, paper_id, kind, label, date)
  values (current_setting('t.h')::uuid, '00000000-0000-0000-0000-00000000ec01', gen_random_uuid(), 'bring', 'gourde', '2027-01-08') $$,
  '42501', null, 'un invité en lecture n''ajoute rien');
update public.school_items set done_at = now();
delete from public.school_items;

reset role;
select is((select count(*)::int from public.school_items), 1, 'un invité en lecture ne supprime rien');
select is((select done_at from public.school_items), null, 'un invité en lecture ne coche rien');

select tests.login_as(current_setting('t.b')::uuid);
select is((select count(*)::int from public.school_items), 0, 'un autre foyer ne voit rien');
select throws_ok($$ insert into public.school_items (household_id, member_id, paper_id, kind, label, date)
  values (current_setting('t.h')::uuid, '00000000-0000-0000-0000-00000000ec01', gen_random_uuid(), 'bring', 'gourde', '2027-01-08') $$,
  '42501', null, 'un autre foyer n''écrit pas');
update public.school_items set done_at = now();
delete from public.school_items;

reset role;
select is((select count(*)::int from public.school_items where done_at is null), 1, 'un autre foyer ne coche ni ne supprime');

select lives_ok($$ insert into public.notification_log (user_id, kind, day, payload)
  values (current_setting('t.a')::uuid, 'school', '2027-01-07', '{"body":""}') $$, 'le journal accepte le rappel de l''école');
delete from public.members where id = '00000000-0000-0000-0000-00000000ec01';
select is((select count(*)::int from public.school_items), 0, 'supprimer l''enfant supprime ses lignes');

set local role anon;
select throws_ok($$ select * from public.school_items $$, '42501', null, 'un visiteur anonyme n''a aucun accès');
reset role;

select * from finish();
rollback;
