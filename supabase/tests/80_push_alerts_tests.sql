-- Migration 9 tests: phone tokens belong to one account; frost targets are server-only.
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
 ('00000000-0000-0000-0000-0000000000c1', '963977800001', '{"full_name":"مزارع","governorate":"حمص","farms":true}'),
 ('00000000-0000-0000-0000-0000000000c2', '963977800002', '{"full_name":"مربي","governorate":"حماة","raises_livestock":true}');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into public.lands (owner_id, name, latitude, longitude) values (auth.uid(), 'السهل', 34.7, 36.7);
select public.register_push_token('ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]', 'android');
select public.register_push_token('ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]', 'android'); -- again: no duplicate
do $$ begin
  assert (select count(*) from public.push_tokens) = 1, 'own token visible once';
  begin
    perform public.register_push_token('not-a-token', 'android');
    raise exception 'FAIL: bad token accepted';
  exception when check_violation then null; end;
  begin
    insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[bbbbbbbbbbbbbbbbbbbb]', '00000000-0000-0000-0000-0000000000c2', 'ios');
    raise exception 'FAIL: wrote a token for someone else';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.frost_targets();
    raise exception 'FAIL: user read frost targets';
  exception when insufficient_privilege then null; end;
end $$;

-- the same phone signs in to the second account: the token moves
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
select public.register_push_token('ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]', 'android');
do $$ begin
  assert (select count(*) from public.push_tokens) = 1, 'token now belongs to second account';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.register_push_token('ExponentPushToken[cccccccccccccccccccc]', 'ios');
do $$ begin
  assert (select count(*) from public.push_tokens) = 1, 'first account sees only its own phone';
  update public.profiles set notify_frost = false where id = auth.uid(); -- user can switch frost alerts off
end $$;

select pg_temp.as_db();
set role service_role;
do $$ declare n int; begin
  select count(*) into n from public.frost_targets(); assert n = 1, 'only the livestock keeper (frost on) is a target';
  assert (select governorate = 'حماة' and latitude is null from public.frost_targets()), 'no field location: governorate centre';
end $$;
reset role;
update public.profiles set notify_frost = true where id = '00000000-0000-0000-0000-0000000000c1';
set role service_role;
do $$ begin
  assert (select count(*) from public.frost_targets() where place = 'السهل' and latitude = 34.7) = 1, 'field location used for the farmer';
end $$;
reset role;
do $$ begin
  assert not has_table_privilege('anon', 'public.push_tokens', 'select'), 'anon cannot read tokens';
end $$;
\echo 'push alert tests passed'
