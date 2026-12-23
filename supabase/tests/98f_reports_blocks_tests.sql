-- Migration 21 tests: reporting abuse and blocking, in a request conversation and on a shop page.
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
 ('00000000-0000-0000-0000-00000000c0f1', '963977966001', '{"full_name":"مربٍّ","governorate":"حماة","raises_livestock":true}'),
 ('00000000-0000-0000-0000-00000000c0f2', '963977966002', '{"full_name":"د. مسيء","governorate":"حماة","role":"vet"}'),
 ('00000000-0000-0000-0000-00000000c0f3', '963977966003', '{"full_name":"د. طيب","governorate":"حماة","role":"vet"}'),
 ('00000000-0000-0000-0000-00000000c0f4', '963977966004', '{"full_name":"مشتل","governorate":"حماة","role":"seller"}'),
 ('00000000-0000-0000-0000-00000000c0f5', '963977966005', '{"full_name":"مدير","governorate":"حماة"}'),
 ('00000000-0000-0000-0000-00000000c0f6', '963977966006', '{"full_name":"غريب","governorate":"حماة","farms":true}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000c0f5';
update public.profiles set verification_status = 'verified'
 where id in ('00000000-0000-0000-0000-00000000c0f2', '00000000-0000-0000-0000-00000000c0f3', '00000000-0000-0000-0000-00000000c0f4');
insert into public.seller_shops (seller_id, shop_name, country, governorate) values ('00000000-0000-0000-0000-00000000c0f4', 'مشتل حماة', 'SY', 'حماة');

-- a request, taken by the first vet, with a message from each side
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f1');
insert into public.service_requests (id, requester_id, kind, description, governorate)
values ('21000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c0f1', 'vet', 'بقرة لا تأكل', 'حماة');
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f2');
select public.accept_request('21000000-0000-0000-0000-000000000001');
insert into public.request_messages (request_id, sender_id, body) values ('21000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c0f2', 'كلام مسيء');
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f1');
insert into public.request_messages (request_id, sender_id, body) values ('21000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c0f1', 'مرحبا');

-- ---- reports
insert into public.abuse_reports (reporter_id, reported_id, context, request_id, reason, details)
values ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f2', 'request', '21000000-0000-0000-0000-000000000001', 'abuse', 'شتمني');
insert into public.abuse_reports (reporter_id, reported_id, context, reason)
values ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f4', 'shop', 'fraud');
do $$ declare n int; begin
  begin
    insert into public.abuse_reports (reporter_id, reported_id, context, request_id, reason)
    values ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f2', 'request', '21000000-0000-0000-0000-000000000001', 'spam');
    raise exception 'FAIL: the same open report twice';
  exception when unique_violation then null; end;
  begin
    insert into public.abuse_reports (reporter_id, reported_id, context, request_id, reason)
    values ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f3', 'request', '21000000-0000-0000-0000-000000000001', 'abuse');
    raise exception 'FAIL: reported someone who is not in the request';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.abuse_reports (reporter_id, reported_id, context, reason)
    values ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f6', 'shop', 'abuse');
    raise exception 'FAIL: reported a person with no shop';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.abuse_reports (reporter_id, reported_id, context, reason)
    values ('00000000-0000-0000-0000-00000000c0f6', '00000000-0000-0000-0000-00000000c0f4', 'shop', 'abuse');
    raise exception 'FAIL: reported in someone else''s name';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.abuse_reports (reporter_id, reported_id, context, reason, status)
    values ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f4', 'shop', 'spam', 'resolved');
    raise exception 'FAIL: a report born closed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.abuse_reports (reporter_id, reported_id, context, reason)
    values ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f4', 'shop', 'boring');
    raise exception 'FAIL: unknown reason';
  exception when check_violation then null; end;
  begin update public.abuse_reports set status = 'resolved'; raise exception 'FAIL: a reporter closed reports';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_resolve_report((select id from public.abuse_reports limit 1)); raise exception 'FAIL: a member closed a report';
  exception when insufficient_privilege then null; end;
  assert jsonb_array_length(public.export_my_data() -> 'abuse_reports') = 2, 'my reports are in the downloaded data';
end $$;
-- the reported person and strangers see no reports
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f2');
do $$ begin assert (select count(*) from public.abuse_reports) = 0, 'the reported person does not see the report'; end $$;
-- the admin sees and closes them
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f5');
do $$ declare rid uuid; begin
  assert (select count(*) from public.abuse_reports where status = 'open') = 2, 'admin sees open reports';
  select id into rid from public.abuse_reports where context = 'shop';
  perform public.admin_resolve_report(rid);
  assert (select status from public.abuse_reports where id = rid) = 'resolved', 'admin closed the report';
  begin perform public.admin_resolve_report(rid); raise exception 'FAIL: closed twice';
  exception when no_data_found then null; end;
end $$;
select pg_temp.as_db();
do $$ begin assert (select count(*) from public.audit_log where action = 'resolve_report') = 1, 'closing a report is audited'; end $$;

-- ---- blocks
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f1');
insert into public.user_blocks (blocker_id, blocked_id) values
 ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f2'),
 ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f4');
do $$ declare n int; begin
  begin
    insert into public.user_blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-00000000c0f2', '00000000-0000-0000-0000-00000000c0f1');
    raise exception 'FAIL: blocked in someone else''s name';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.user_blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f1');
    raise exception 'FAIL: blocked oneself';
  exception when check_violation then null; end;
  assert (select count(*) from public.my_blocks()) = 2, 'my blocks, with names';
  assert (select full_name from public.my_blocks() where blocked_id = '00000000-0000-0000-0000-00000000c0f2') = 'د. مسيء', 'name of the blocked person';
  -- I no longer see the blocked person's messages or shop, and cannot write to them
  assert (select count(*) from public.request_messages where request_id = '21000000-0000-0000-0000-000000000001') = 1, 'blocked sender''s messages hidden';
  select count(*) into n from public.seller_shops; assert n = 0, 'blocked shop hidden';
  begin
    insert into public.request_messages (request_id, sender_id, body) values ('21000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c0f1', 'بعد الحظر');
    raise exception 'FAIL: the blocker wrote after the block';
  exception when insufficient_privilege then null; end;
  assert jsonb_array_length(public.export_my_data() -> 'blocks') = 2, 'my blocks are in the downloaded data';
end $$;
-- a second request: the blocked vet does not see it and cannot take it; the other vet can
insert into public.service_requests (id, requester_id, kind, description, governorate)
values ('21000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000c0f1', 'vet', 'نعجة تعرج', 'حماة');
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f2');
do $$ begin
  assert (select count(*) from public.user_blocks) = 0, 'the blocked person cannot read who blocked them';
  assert (select count(*) from public.service_requests where id = '21000000-0000-0000-0000-000000000002') = 0, 'blocked vet does not see the new request';
  begin perform public.accept_request('21000000-0000-0000-0000-000000000002'); raise exception 'FAIL: blocked vet took the request';
  exception when no_data_found then null; end;
  begin
    insert into public.request_messages (request_id, sender_id, body) values ('21000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c0f2', 'بعد الحظر');
    raise exception 'FAIL: the blocked person wrote after the block';
  exception when insufficient_privilege then null; end;
  -- their own old request stays visible to them
  assert (select count(*) from public.service_requests where id = '21000000-0000-0000-0000-000000000001') = 1, 'the old request stays';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f3');
do $$ begin
  assert (select count(*) from public.service_requests where id = '21000000-0000-0000-0000-000000000002') = 1, 'another vet sees the request';
  perform public.accept_request('21000000-0000-0000-0000-000000000002');
end $$;
-- others still see the shop; unblocking brings everything back
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f6');
do $$ begin assert (select count(*) from public.seller_shops) = 1, 'others still see the shop'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000c0f1');
delete from public.user_blocks where blocker_id = '00000000-0000-0000-0000-00000000c0f1';
do $$ begin
  assert (select count(*) from public.seller_shops) = 1, 'shop back after unblocking';
  assert (select count(*) from public.request_messages where request_id = '21000000-0000-0000-0000-000000000001') = 2, 'messages back after unblocking';
end $$;

-- nothing for anon
select pg_temp.as_db();
set role anon;
do $$ begin
  begin perform 1 from public.abuse_reports limit 1; raise exception 'FAIL: anon read reports';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.user_blocks limit 1; raise exception 'FAIL: anon read blocks';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

delete from auth.users where id in ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0f2', '00000000-0000-0000-0000-00000000c0f3',
  '00000000-0000-0000-0000-00000000c0f4', '00000000-0000-0000-0000-00000000c0f5', '00000000-0000-0000-0000-00000000c0f6');
\echo 'reports and blocks tests passed'
