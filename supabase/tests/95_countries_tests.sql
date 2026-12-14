-- Migration 11 tests: countries keep requests and announcements apart.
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
 ('00000000-0000-0000-0000-0000000009b1', '962790000001', '{"full_name":"مزارع أردني","country":"jo","governorate":"إربد","raises_livestock":true}'),
 ('00000000-0000-0000-0000-0000000009b2', '962790000002', '{"full_name":"د. أردني","country":"JO","governorate":"إربد","role":"vet"}'),
 ('00000000-0000-0000-0000-0000000009b3', '963990000003', '{"full_name":"د. سوري","country":"SY","governorate":"إربد","role":"vet"}'),
 ('00000000-0000-0000-0000-0000000009b4', '963990000004', '{"full_name":"بلا بلد","country":"XX","farms":true}');
update public.profiles set verification_status = 'verified' where id in ('00000000-0000-0000-0000-0000000009b2', '00000000-0000-0000-0000-0000000009b3');
do $$ begin
  assert (select country from public.profiles where id = '00000000-0000-0000-0000-0000000009b1') = 'JO', 'country from sign-up, upper-cased';
  assert (select country from public.profiles where id = '00000000-0000-0000-0000-0000000009b4') = 'SY', 'unknown country falls back to Syria';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000009b1');
insert into public.service_requests (requester_id, kind, description, governorate, country) values (auth.uid(), 'vet', 'نعجة لا تأكل', 'إربد', 'SY');
do $$ begin
  assert (select country from public.service_requests where requester_id = auth.uid()) = 'JO', 'request country is the farmer''s, whatever the app sends';
  insert into public.money_entries (owner_id, kind, amount, currency, category) values (auth.uid(), 'cost', 25, 'JOD', 'feed');
  begin
    insert into public.money_entries (owner_id, kind, amount, currency, category) values (auth.uid(), 'cost', 25, 'XYZ', 'feed');
    raise exception 'FAIL: unknown currency accepted';
  exception when check_violation then null; end;
  begin
    update public.profiles set country = 'ZZ' where id = auth.uid();
    raise exception 'FAIL: unknown country accepted';
  exception when check_violation then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000009b2');
do $$ begin assert (select count(*) from public.service_requests) = 1, 'vet in the same country sees the request'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009b3');
do $$ begin assert (select count(*) from public.service_requests) = 0, 'vet in another country with the same governorate name does not'; end $$;

select pg_temp.as_db();
insert into public.broadcasts (title, body, audience, country) values ('تنبيه أردني', 'نص', 'all', 'JO'), ('للجميع', 'نص', 'all', null);
select pg_temp.as_user('00000000-0000-0000-0000-0000000009b3');
do $$ begin assert (select count(*) from public.broadcasts where title in ('تنبيه أردني', 'للجميع')) = 1, 'Syrian user gets only the all-country notice'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009b1');
do $$ begin assert (select count(*) from public.broadcasts where title in ('تنبيه أردني', 'للجميع')) = 2, 'Jordanian user gets both'; end $$;
select pg_temp.as_db();
\echo 'country tests passed'
