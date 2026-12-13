-- Migration 7 tests: email accounts, protected email, contact phone.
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
 ('00000000-0000-0000-0000-0000000000e1', 'Farmer@Example.com', '{"full_name":"مزارع بالبريد","governorate":"حمص","raises_livestock":true,"contact_phone":"+963 944-555-666"}'),
 ('00000000-0000-0000-0000-0000000000e2', 'vet@example.com', '{"full_name":"د. سامر","governorate":"حمص","role":"vet","contact_phone":"abc"}');
update public.profiles set verification_status = 'verified' where id = '00000000-0000-0000-0000-0000000000e2';

do $$ begin
  assert (select email = 'farmer@example.com' and phone is null and contact_phone = '963944555666' and raises_livestock
          from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'), 'email account profile created, email lowercased, contact phone cleaned';
  assert (select contact_phone is null from public.profiles where id = '00000000-0000-0000-0000-0000000000e2'), 'malformed contact phone ignored';
  assert (select details ->> 'method' from public.audit_log where entity_id = '00000000-0000-0000-0000-0000000000e1' and action = 'signup') = 'email', 'sign-up method audited';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
do $$ begin
  begin
    update public.profiles set email = 'other@example.com' where id = auth.uid();
    raise exception 'FAIL: user changed own email';
  exception when insufficient_privilege then null; end;
  update public.profiles set contact_phone = '963955000111' where id = auth.uid();
  begin
    update public.profiles set contact_phone = '12' where id = auth.uid();
    raise exception 'FAIL: bad contact phone accepted';
  exception when check_violation then null; end;
end $$;
insert into public.service_requests (id, requester_id, kind, description, governorate)
  values ('70000000-0000-0000-0000-000000000001', auth.uid(), 'vet', 'نعجة لا تأكل', 'حمص');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000e2');
do $$ begin
  assert not exists (select 1 from public.request_contact('70000000-0000-0000-0000-000000000001')), 'no contact before accepting';
end $$;
select public.accept_request('70000000-0000-0000-0000-000000000001');
do $$ begin
  assert (select phone from public.request_contact('70000000-0000-0000-0000-000000000001')) = '963955000111', 'vet gets the contact phone after accepting';
end $$;
select pg_temp.as_db();
select 'ALL EMAIL LOGIN TESTS PASSED' as result;
