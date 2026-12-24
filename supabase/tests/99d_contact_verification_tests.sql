-- Migration 23 tests: email and phone are proven later; users cannot mark themselves verified;
-- a changed address loses its mark; a sign-up code typed while confirmations are on still counts.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'aal', 'aal1')::text, false);
  execute 'set role authenticated';
end $$;

-- Confirmations off: Auth confirms at once, together with the address. Not proof.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000d0e1', 'farmer@example.com', now(), '{"full_name":"مزارع","governorate":"درعا","farms":true}');
-- Confirmations on: no confirmation until the code is typed.
insert into auth.users (id, phone, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000d0e2', '963977000993', '{"full_name":"مربٍّ","governorate":"حماة","raises_livestock":true}');

do $$ begin
  assert (select email_verified_at from public.profiles where id = '00000000-0000-0000-0000-00000000d0e1') is null, 'a new email is not proven';
  assert (select phone_verified_at from public.profiles where id = '00000000-0000-0000-0000-00000000d0e2') is null, 'a new phone is not proven';
end $$;

-- The owner cannot mark either address as verified.
select pg_temp.as_user('00000000-0000-0000-0000-00000000d0e1');
do $$ begin
  begin
    update public.profiles set email_verified_at = now() where id = '00000000-0000-0000-0000-00000000d0e1';
    raise exception 'FAIL: user marked own email verified';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set phone_verified_at = now() where id = '00000000-0000-0000-0000-00000000d0e1';
    raise exception 'FAIL: user marked own phone verified';
  exception when insufficient_privilege then null; end;
  -- other details still change as before
  update public.profiles set full_name = 'مزارع درعا' where id = '00000000-0000-0000-0000-00000000d0e1';
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false);

-- The server (confirm-contact, no user token) records a typed code.
update public.profiles set email_verified_at = now() where id = '00000000-0000-0000-0000-00000000d0e1';
-- Adding a phone with confirmations off: Auth sets the phone and its confirmation together. Not proof.
update auth.users set phone = '963933000994', phone_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000d0e1';
do $$ declare p record; begin
  select email_verified_at, phone_verified_at, phone into p from public.profiles where id = '00000000-0000-0000-0000-00000000d0e1';
  assert p.phone = '963933000994', 'the added phone is copied to the profile';
  assert p.email_verified_at is not null, 'the proven email keeps its mark';
  assert p.phone_verified_at is null, 'an added phone is not proven';
end $$;

-- Changing the email clears its mark.
update auth.users set email = 'new@example.com' where id = '00000000-0000-0000-0000-00000000d0e1';
do $$ begin
  assert (select email_verified_at from public.profiles where id = '00000000-0000-0000-0000-00000000d0e1') is null, 'a changed email must be proven again';
  assert (select email from public.profiles where id = '00000000-0000-0000-0000-00000000d0e1') = 'new@example.com';
end $$;

-- Confirmations on: the sign-up code fills in the confirmation on the same phone. That is proof.
update auth.users set phone_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000d0e2';
do $$ begin
  assert (select phone_verified_at from public.profiles where id = '00000000-0000-0000-0000-00000000d0e2') is not null, 'sign-up code counts';
end $$;

delete from auth.users where id in ('00000000-0000-0000-0000-00000000d0e1', '00000000-0000-0000-0000-00000000d0e2');
\echo 'contact verification tests passed'
