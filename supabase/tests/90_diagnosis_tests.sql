-- Migration 10 tests: diagnoses are private, written only by the server, and limited per day.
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
insert into auth.users (id, phone, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000d1', '963977900001', '{"full_name":"مزارع","governorate":"درعا","farms":true}'),
 ('00000000-0000-0000-0000-0000000000d2', '963977900002', '{"full_name":"جار","governorate":"درعا","farms":true}');
update public.app_settings set diagnoses_per_day = 2;

-- the server function writes as service_role
set role service_role;
do $$ begin
  assert public.diagnosis_quota_left('00000000-0000-0000-0000-0000000000d1') = 2, 'full quota at start';
end $$;
reset role;
insert into public.diagnoses (owner_id, subject, label, result) values
 ('00000000-0000-0000-0000-0000000000d1', 'plant', 'البندورة', '{"causes":[{"name":"اللفحة المبكرة","likelihood":70}]}'),
 ('00000000-0000-0000-0000-0000000000d1', 'plant', 'البندورة', '{"causes":[]}');
insert into public.diagnoses (owner_id, subject, label, result, created_at) values
 ('00000000-0000-0000-0000-0000000000d1', 'animal', 'أغنام', '{"causes":[]}', now() - interval '2 days');
set role service_role;
do $$ begin
  assert public.diagnosis_quota_left('00000000-0000-0000-0000-0000000000d1') = 0, 'two today use the quota; older ones do not count';
end $$;
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
do $$ declare n int; begin
  select count(*) into n from public.diagnoses; assert n = 3, 'owner sees own diagnoses';
  assert public.my_diagnosis_quota() = 0, 'own quota readable';
  begin
    insert into public.diagnoses (owner_id, subject, result) values (auth.uid(), 'plant', '{}');
    raise exception 'FAIL: user wrote a diagnosis directly (would skip the daily limit)';
  exception when insufficient_privilege then null; end;
  begin
    perform public.diagnosis_quota_left('00000000-0000-0000-0000-0000000000d2');
    raise exception 'FAIL: user read another user''s quota';
  exception when insufficient_privilege then null; end;
  delete from public.diagnoses where subject = 'animal'; get diagnostics n = row_count; assert n = 1, 'owner deletes own';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000d2');
do $$ declare n int; begin
  select count(*) into n from public.diagnoses; assert n = 0, 'neighbour sees none';
  delete from public.diagnoses; get diagnostics n = row_count; assert n = 0, 'neighbour deletes none';
end $$;

select pg_temp.as_db();
update public.app_settings set diagnoses_per_day = 10;
do $$ begin
  assert not has_table_privilege('anon', 'public.diagnoses', 'select'), 'anon cannot read diagnoses';
end $$;
\echo 'diagnosis tests passed'
