-- Migration 3 tests: land location, milk records, poultry account. Run after 10_rls_tests.sql.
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
 ('00000000-0000-0000-0000-0000000000a1', '963977777771', '{"full_name":"أبو خالد","governorate":"حماة","keeps_poultry":true}'),
 ('00000000-0000-0000-0000-0000000000a2', '963977777772', '{"full_name":"جار","governorate":"حماة","farms":true,"raises_livestock":true}'),
 ('00000000-0000-0000-0000-0000000000a3', '963977777773', '{"full_name":"المدير"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a3';

do $$ begin
  assert (select keeps_poultry and not farms from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'poultry-only signup kept as poultry account';
end $$;

-- poultry owner creates a house, logs and a batch
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.poultry_houses (id, owner_id, name, birds_placed, placed_on)
  values ('10000000-0000-0000-0000-000000000001', auth.uid(), 'العنبر 1', 10000, current_date - 70);
insert into public.poultry_logs (house_id, owner_id, log_date, eggs, broken, deaths, feed_kg, water_l)
  values ('10000000-0000-0000-0000-000000000001', auth.uid(), current_date, 9200, 80, 3, 1150, 2300);
-- same day again = upsert replaces
insert into public.poultry_logs (house_id, owner_id, log_date, eggs, broken, deaths)
  values ('10000000-0000-0000-0000-000000000001', auth.uid(), current_date, 9300, 70, 2)
  on conflict (house_id, log_date) do update set eggs = excluded.eggs, broken = excluded.broken, deaths = excluded.deaths;
insert into public.hatch_batches (id, owner_id, name, source_house_id, set_on, eggs_set)
  values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'دفعة 1', '10000000-0000-0000-0000-000000000001', current_date - 3, 4800);
do $$ begin
  assert (select eggs from public.poultry_logs where house_id = '10000000-0000-0000-0000-000000000001') = 9300, 'upsert replaced the day';
  begin
    insert into public.poultry_logs (house_id, owner_id, log_date, eggs, broken) values ('10000000-0000-0000-0000-000000000001', auth.uid(), current_date - 1, 10, 20);
    raise exception 'FAIL: broken > eggs accepted';
  exception when check_violation then null; end;
  begin
    update public.hatch_batches set infertile = 300, hatched = 4600 where id = '20000000-0000-0000-0000-000000000001';
    raise exception 'FAIL: hatched > fertile accepted';
  exception when check_violation then null; end;
  begin
    update public.profiles set keeps_poultry = false where id = auth.uid();
    raise exception 'FAIL: member left with no activity';
  exception when check_violation then null; end;
end $$;

-- neighbour cannot see or touch any of it
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
do $$ declare n int; begin
  select count(*) into n from public.poultry_houses; assert n = 0, 'other user sees no houses';
  select count(*) into n from public.poultry_logs; assert n = 0, 'other user sees no logs';
  select count(*) into n from public.hatch_batches; assert n = 0, 'other user sees no batches';
  update public.poultry_houses set birds_placed = 1; get diagnostics n = row_count; assert n = 0, 'other user cannot update house';
  delete from public.hatch_batches; get diagnostics n = row_count; assert n = 0, 'other user cannot delete batch';
  begin
    insert into public.poultry_logs (house_id, owner_id, log_date, eggs) values ('10000000-0000-0000-0000-000000000001', auth.uid(), current_date - 5, 1);
    raise exception 'FAIL: wrote a log into someone else''s house';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.hatch_batches (owner_id, name, source_house_id, set_on, eggs_set) values (auth.uid(), 'x', '10000000-0000-0000-0000-000000000001', current_date, 10);
    raise exception 'FAIL: batch linked to someone else''s house';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.poultry_houses (owner_id, name, birds_placed, placed_on) values ('00000000-0000-0000-0000-0000000000a1', 'spoof', 5, current_date);
    raise exception 'FAIL: created a house for someone else';
  exception when insufficient_privilege then null; end;
end $$;

-- land location: both or none, valid range
do $$ begin
  insert into public.lands (owner_id, name, latitude, longitude) values (auth.uid(), 'حقل', 35.13, 36.75);
  begin
    insert into public.lands (owner_id, name, latitude) values (auth.uid(), 'نصف موقع', 35.1);
    raise exception 'FAIL: latitude without longitude';
  exception when check_violation then null; end;
  begin
    insert into public.lands (owner_id, name, latitude, longitude) values (auth.uid(), 'خطأ', 135, 36);
    raise exception 'FAIL: impossible latitude';
  exception when check_violation then null; end;
end $$;

-- milk record on own cow
insert into public.animals (id, owner_id, species, tag, breed, sex) values ('30000000-0000-0000-0000-000000000001', auth.uid(), 'cattle', 'BQ-1', 'هولشتاين فريزيان (الهولندية)', 'female');
insert into public.animal_events (animal_id, kind, title, details, created_by) values ('30000000-0000-0000-0000-000000000001', 'milk', '24 كغ', '24', auth.uid());

-- admin reads for support, stats include poultry
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
do $$ declare s jsonb; begin
  assert (select count(*) from public.poultry_houses) = 1, 'admin sees houses';
  s := public.admin_stats();
  assert (s ->> 'poultry')::int >= 1 and (s ->> 'birds')::int >= 10000, 'admin stats include poultry';
end $$;

-- account deletion removes poultry data
select pg_temp.as_db();
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.delete_my_account();
select pg_temp.as_db();
do $$ begin
  assert not exists (select 1 from public.poultry_houses), 'houses deleted with account';
  assert not exists (select 1 from public.poultry_logs), 'logs deleted with account';
  assert not exists (select 1 from public.hatch_batches), 'batches deleted with account';
end $$;
select 'ALL POULTRY/WEATHER TESTS PASSED' as result;
