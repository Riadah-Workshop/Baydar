-- Migration 12 tests: questions are private and written only by the server.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'aal', 'aal1')::text, false);
  execute 'set role authenticated';
end $$;
reset role;
insert into auth.users (id, phone, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000009c1', '963977990001', '{"full_name":"سائل","farms":true}'),
 ('00000000-0000-0000-0000-0000000009c2', '963977990002', '{"full_name":"جار","farms":true}');
update public.app_settings set questions_per_day = 1;
insert into public.questions (owner_id, question, answer) values ('00000000-0000-0000-0000-0000000009c1', 'متى أزرع القمح؟', 'من منتصف تشرين الثاني.');
set role service_role;
do $$ begin assert public.question_quota_left('00000000-0000-0000-0000-0000000009c1') = 0, 'quota used'; end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009c1');
do $$ begin
  assert (select count(*) from public.questions) = 1, 'owner sees own question';
  begin
    insert into public.questions (owner_id, question, answer) values (auth.uid(), 'سؤال', 'جواب');
    raise exception 'FAIL: user wrote a question directly';
  exception when insufficient_privilege then null; end;
  begin
    perform public.question_quota_left(auth.uid());
    raise exception 'FAIL: user called the server-only quota';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009c2');
do $$ begin assert (select count(*) from public.questions) = 0, 'neighbour sees none'; end $$;
reset role;
update public.app_settings set questions_per_day = 30;
\echo 'question tests passed'
