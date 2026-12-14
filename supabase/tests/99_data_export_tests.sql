-- Migration 14 tests: "download my data" returns the caller's own data and nobody else's.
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
 ('00000000-0000-0000-0000-0000000009e1', '963977880001', '{"full_name":"مزارع يصدّر","governorate":"إدلب","farms":true,"raises_livestock":true}'),
 ('00000000-0000-0000-0000-0000000009e2', '963977880002', '{"full_name":"جار","governorate":"إدلب","farms":true}'),
 ('00000000-0000-0000-0000-0000000009e3', '963977880003', '{"full_name":"د. بيطري","governorate":"إدلب","role":"vet"}');
update public.profiles set verification_status = 'verified' where id = '00000000-0000-0000-0000-0000000009e3';
insert into public.questions (owner_id, question, answer) values ('00000000-0000-0000-0000-0000000009e1', 'متى أزرع؟', 'في الخريف.');
insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[abcdefghijklmnop]', '00000000-0000-0000-0000-0000000009e1', 'android');

select pg_temp.as_user('00000000-0000-0000-0000-0000000009e2');
insert into public.lands (owner_id, name) values (auth.uid(), 'أرض الجار');

select pg_temp.as_user('00000000-0000-0000-0000-0000000009e1');
insert into public.lands (id, owner_id, name) values ('30000000-0000-0000-0000-0000000009e1', auth.uid(), 'حقلي');
insert into public.animals (id, owner_id, species, tag) values ('31000000-0000-0000-0000-0000000009e1', auth.uid(), 'sheep', 'X-1');
insert into public.animal_events (animal_id, kind, title, created_by) values ('31000000-0000-0000-0000-0000000009e1', 'note', 'بخير', auth.uid());
insert into public.money_entries (owner_id, kind, amount, category) values (auth.uid(), 'cost', 1000, 'feed');
insert into public.service_requests (id, requester_id, kind, animal_id, description, governorate)
  values ('20000000-0000-0000-0000-0000000009e1', auth.uid(), 'vet', '31000000-0000-0000-0000-0000000009e1', 'نعجة مريضة', 'إدلب');

select pg_temp.as_user('00000000-0000-0000-0000-0000000009e3');
select public.accept_request('20000000-0000-0000-0000-0000000009e1');
insert into public.request_messages (request_id, sender_id, body) values ('20000000-0000-0000-0000-0000000009e1', auth.uid(), 'سأصل غداً');

select pg_temp.as_user('00000000-0000-0000-0000-0000000009e1');
do $$ declare d jsonb := public.export_my_data(); begin
  assert d ->> 'format' = 'baydar-export-1', 'format tag';
  assert d -> 'profile' ->> 'full_name' = 'مزارع يصدّر', 'own profile';
  assert jsonb_array_length(d -> 'lands') = 1 and d -> 'lands' -> 0 ->> 'name' = 'حقلي', 'own land only, not the neighbour''s';
  assert jsonb_array_length(d -> 'animals') = 1 and jsonb_array_length(d -> 'animal_events') = 1, 'animals and their records';
  assert jsonb_array_length(d -> 'money_entries') = 1, 'farm money';
  assert jsonb_array_length(d -> 'questions') = 1, 'questions written by the server';
  assert jsonb_array_length(d -> 'service_requests') = 1 and d -> 'request_messages' -> 0 ->> 'body' = 'سأصل غداً', 'requests with their messages';
  assert jsonb_array_length(d -> 'push_devices') = 1 and d -> 'push_devices' -> 0 ->> 'platform' = 'android', 'registered phones';
  assert position('ExponentPushToken' in d::text) = 0, 'push token itself is left out';
  assert position('أرض الجار' in d::text) = 0, 'nothing of the neighbour';
end $$;

-- The vet's export holds the request they took and the message they wrote, not the farmer's other data.
select pg_temp.as_user('00000000-0000-0000-0000-0000000009e3');
do $$ declare d jsonb := public.export_my_data(); begin
  assert jsonb_array_length(d -> 'service_requests') = 1 and jsonb_array_length(d -> 'request_messages') = 1, 'vet sees the request they handled';
  assert jsonb_array_length(d -> 'lands') = 0 and jsonb_array_length(d -> 'money_entries') = 0, 'no farmer data in the vet''s export';
  assert d -> 'profile' ->> 'full_name' = 'د. بيطري', 'vet''s own profile';
end $$;

select pg_temp.as_db();
do $$ begin
  assert not has_function_privilege('anon', 'public.export_my_data()', 'execute'), 'anon cannot export';
  assert has_function_privilege('authenticated', 'public.export_my_data()', 'execute'), 'users can export';
end $$;
select 'ALL DATA EXPORT TESTS PASSED' as result;
