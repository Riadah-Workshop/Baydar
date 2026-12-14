-- Migration 13 tests: a confirmed email (or phone) change in Supabase Auth reaches the profile.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'aal', 'aal1')::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.as_db() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', false); end $$;

select pg_temp.as_db();
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000e7', 'old@example.com', '{"full_name":"مزارع يغيّر بريده","governorate":"حمص","farms":true}');
insert into auth.users (id, phone, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000e8', '963933000111', '{"full_name":"مزارع بالهاتف","governorate":"حماة","farms":true}');

-- What Supabase Auth does once both codes are entered (it runs without a user token).
update auth.users set email = 'New@Example.com' where id = '00000000-0000-0000-0000-0000000000e7';
update auth.users set phone = '963944000222' where id = '00000000-0000-0000-0000-0000000000e8';
-- An unrelated change to the account touches nothing.
update auth.users set raw_user_meta_data = raw_user_meta_data || '{"x":1}' where id = '00000000-0000-0000-0000-0000000000e7';

do $$ begin
  assert (select email from public.profiles where id = '00000000-0000-0000-0000-0000000000e7') = 'new@example.com', 'profile email follows the confirmed change, lower-cased';
  assert (select phone from public.profiles where id = '00000000-0000-0000-0000-0000000000e8') = '963944000222', 'profile phone follows the confirmed change';
  assert (select count(*) from public.audit_log where action = 'login_changed' and entity_id = '00000000-0000-0000-0000-0000000000e7') = 1, 'one audit line per real change';
  assert (select details ->> 'email' from public.audit_log where action = 'login_changed' and entity_id = '00000000-0000-0000-0000-0000000000e7') = 'true', 'audit says which login changed';
  assert not has_function_privilege('authenticated', 'public.sync_profile_login()', 'execute'), 'users cannot call the sync function';
end $$;

-- Users still cannot set their own email in the profile directly.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e7');
do $$ begin
  begin
    update public.profiles set email = 'someone@else.com' where id = auth.uid();
    raise exception 'FAIL: user changed own email in the profile';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_db();
select 'ALL LOGIN CHANGE TESTS PASSED' as result;
