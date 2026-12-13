-- RLS / permission tests. Run after the stub and migrations.
-- Every check raises an exception on failure, so a clean run = all pass.
\set ON_ERROR_STOP on
set client_min_messages = warning;

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'aal', 'aal1')::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.as_admin_db() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', false);
end $$;

-- users
insert into auth.users (id, phone, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', '963911111111', '{"full_name":"أبو محمد","governorate":"الحسكة","raises_livestock":true,"farms":true}'),
 ('00000000-0000-0000-0000-00000000000b', '963922222222', '{"full_name":"أم علي","governorate":"الحسكة","farms":true}'),
 ('00000000-0000-0000-0000-00000000000c', '963933333333', '{"full_name":"د. سامر","governorate":"الحسكة","role":"vet"}'),
 ('00000000-0000-0000-0000-00000000000d', '963944444444', '{"full_name":"د. هالة","governorate":"حلب","role":"vet"}'),
 ('00000000-0000-0000-0000-00000000000e', '963955555555', '{"full_name":"محاول","role":"admin"}'),
 ('00000000-0000-0000-0000-00000000000f', '963966666666', '{"full_name":"د. نزار","governorate":"الحسكة","role":"vet"}');

do $$ begin
  assert (select role from public.profiles where id = '00000000-0000-0000-0000-00000000000e') = 'member', 'admin must not be self-assignable';
  assert (select verification_status from public.profiles where id = '00000000-0000-0000-0000-00000000000c') = 'pending', 'vet starts pending';
  assert (select farms from public.profiles where id = '00000000-0000-0000-0000-00000000000e'), 'member without activity defaults to farms';
end $$;
-- make E an admin (as database owner, like the setup guide does)
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000e';

-- 1. profile isolation and protected fields
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  assert (select count(*) from public.profiles) = 1, 'A sees only own profile';
  update public.profiles set full_name = 'أبو محمد الحسن' where id = auth.uid();
  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    raise exception 'FAIL: A changed own role';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set farms = false, raises_livestock = false where id = auth.uid();
    raise exception 'FAIL: member with no activity';
  exception when check_violation then null; end;
  update public.profiles set full_name = 'x' where id = '00000000-0000-0000-0000-00000000000b';
  assert (select full_name from public.profiles where id = auth.uid()) = 'أبو محمد الحسن', 'own update ok';
end $$;

-- 2. animals are private
insert into public.animals (id, owner_id, species, tag, breed) values
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'sheep', 'SY-0214', 'عواس');
do $$ begin
  begin
    insert into public.animals (owner_id, species, tag) values ('00000000-0000-0000-0000-00000000000b', 'sheep', 'X');
    raise exception 'FAIL: inserted animal for someone else';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin assert (select count(*) from public.animals) = 0, 'B cannot see A animals'; end $$;

-- 3. request flow
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.service_requests (id, requester_id, kind, urgent, animal_id, description, governorate)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'vet', true,
        '10000000-0000-0000-0000-000000000001', 'حرارة مرتفعة وقلة أكل', 'الحسكة');
do $$ begin
  begin
    insert into public.service_requests (requester_id, kind, animal_id, description)
    values ('00000000-0000-0000-0000-00000000000b', 'vet', null, 'spoof');
    raise exception 'FAIL: request as someone else';
  exception when insufficient_privilege then null; end;
end $$;

-- unverified vet sees nothing and cannot accept
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from public.service_requests) = 0, 'pending vet sees no requests';
  begin perform public.accept_request('20000000-0000-0000-0000-000000000001'); raise exception 'FAIL: pending vet accepted';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_stats(); raise exception 'FAIL: non-admin stats';
  exception when insufficient_privilege then null; end;
end $$;

-- admin verifies vets C, D, F
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select public.admin_set_verification('00000000-0000-0000-0000-00000000000c', 'verified', 'ok');
select public.admin_set_verification('00000000-0000-0000-0000-00000000000d', 'verified', 'ok');
select public.admin_set_verification('00000000-0000-0000-0000-00000000000f', 'verified', 'ok');
do $$ begin assert (public.admin_stats() ->> 'vets')::int = 3, 'stats count vets'; end $$;

-- vet in another governorate does not see it
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin assert (select count(*) from public.service_requests) = 0, 'other-governorate vet sees nothing'; end $$;

-- verified local vet sees it, cannot see animal yet, accepts
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from public.service_requests) = 1, 'local vet sees open request';
  assert (select count(*) from public.animals) = 0, 'vet cannot see animal before accepting';
  assert (select count(*) from public.request_contact('20000000-0000-0000-0000-000000000001')) = 0, 'no phone before accept';
  perform public.accept_request('20000000-0000-0000-0000-000000000001');
  assert (select count(*) from public.animals) = 1, 'vet sees animal after accepting';
  assert (select phone from public.request_contact('20000000-0000-0000-0000-000000000001')) = '963911111111', 'vet gets requester phone';
  insert into public.animal_events (animal_id, kind, title, withdrawal_days, created_by)
  values ('10000000-0000-0000-0000-000000000001', 'treatment', 'مضاد حيوي', 7, auth.uid());
  update public.animals set breed = 'changed' where id = '10000000-0000-0000-0000-000000000001';
  insert into public.request_messages (request_id, sender_id, body) values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'قادم خلال ساعة');
end $$;

-- second vet cannot take it
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
do $$ begin
  begin perform public.accept_request('20000000-0000-0000-0000-000000000001'); raise exception 'FAIL: double accept';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  assert (select count(*) from public.request_messages) = 0, 'other vet cannot read messages';
end $$;

-- requester sees treatment, breed unchanged, can message; B cannot
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  assert (select breed from public.animals where id = '10000000-0000-0000-0000-000000000001') = 'عواس', 'vet could not edit animal';
  assert (select count(*) from public.animal_events) = 1, 'owner sees vet treatment';
  assert (select full_name from public.request_contact('20000000-0000-0000-0000-000000000001')) = 'د. سامر', 'requester gets vet name';
  insert into public.request_messages (request_id, sender_id, body) values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'شكراً');
  perform public.close_request('20000000-0000-0000-0000-000000000001');
  perform public.rate_request('20000000-0000-0000-0000-000000000001', 5::smallint);
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  assert (select count(*) from public.service_requests) = 0, 'B cannot see A request';
  begin
    insert into public.request_messages (request_id, sender_id, body) values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'spam');
    raise exception 'FAIL: outsider message';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from public.audit_log) = 0, 'non-admin cannot read audit log';
end $$;

-- suspended user cannot create data
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select public.admin_set_suspended('00000000-0000-0000-0000-00000000000b', true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  begin
    insert into public.lands (owner_id, name) values (auth.uid(), 'حقل');
    raise exception 'FAIL: suspended user inserted';
  exception when insufficient_privilege then null; end;
end $$;

-- admin MFA requirement
select pg_temp.as_admin_db();
update public.app_settings set require_admin_mfa = true;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
do $$ begin assert not public.is_admin(), 'admin without aal2 is not admin when MFA required'; end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","aal":"aal2"}', false);
do $$ begin assert public.is_admin(), 'admin with aal2 ok'; end $$;
select pg_temp.as_admin_db();
update public.app_settings set require_admin_mfa = false;

-- account deletion cascades
select pg_temp.as_admin_db();
grant delete on auth.users to authenticated; -- stub only: in Supabase the definer (postgres) owns auth.users
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.delete_my_account();
select pg_temp.as_admin_db();
do $$ begin
  assert not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'profile deleted';
  assert not exists (select 1 from public.animals where owner_id = '00000000-0000-0000-0000-00000000000a'), 'animals deleted';
  assert exists (select 1 from public.audit_log where action = 'account_deleted'), 'deletion audited';
end $$;
select 'ALL RLS TESTS PASSED' as result;
