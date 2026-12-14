-- Migration 8 tests: farm money is private to its owner, even from admins.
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
 ('00000000-0000-0000-0000-0000000000f1', '963977700001', '{"full_name":"صاحب المال","governorate":"حماة","farms":true,"raises_livestock":true,"keeps_poultry":true}'),
 ('00000000-0000-0000-0000-0000000000f2', '963977700002', '{"full_name":"جار","governorate":"حماة","farms":true}'),
 ('00000000-0000-0000-0000-0000000000f3', '963977700003', '{"full_name":"مدير المال"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000f3';

select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
insert into public.lands (id, owner_id, name) values ('30000000-0000-0000-0000-0000000000f2', auth.uid(), 'أرض الجار');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
insert into public.lands (id, owner_id, name) values ('30000000-0000-0000-0000-0000000000f1', auth.uid(), 'الحقل');
insert into public.animals (id, owner_id, species, tag) values ('31000000-0000-0000-0000-0000000000f1', auth.uid(), 'cattle', 'B-1');
insert into public.poultry_houses (id, owner_id, name, birds_placed, placed_on) values ('32000000-0000-0000-0000-0000000000f1', auth.uid(), 'العنبر', 5000, current_date - 30);
insert into public.money_entries (id, owner_id, kind, amount, category, scope, land_id, quantity, unit) values
 ('33000000-0000-0000-0000-000000000001', auth.uid(), 'cost', 250000, 'seed', 'land', '30000000-0000-0000-0000-0000000000f1', 200, 'kg');
insert into public.money_entries (owner_id, kind, amount, currency, category, scope, animal_id) values
 (auth.uid(), 'income', 120, 'USD', 'milk', 'herd', '31000000-0000-0000-0000-0000000000f1');
insert into public.money_entries (owner_id, kind, amount, category, scope, house_id) values
 (auth.uid(), 'income', 900000, 'eggs', 'poultry', '32000000-0000-0000-0000-0000000000f1');
insert into public.money_entries (owner_id, kind, amount, category) values (auth.uid(), 'cost', 50000, 'transport');

do $$ declare n int; begin
  select count(*) into n from public.money_entries; assert n = 4, 'owner sees own 4 lines';
  begin
    insert into public.money_entries (owner_id, kind, amount, category, scope, land_id)
      values (auth.uid(), 'cost', 10, 'seed', 'land', '30000000-0000-0000-0000-0000000000f2');
    raise exception 'FAIL: linked money to a neighbour''s land';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.money_entries (owner_id, kind, amount, category, scope, land_id)
      values (auth.uid(), 'cost', 10, 'seed', 'herd', '30000000-0000-0000-0000-0000000000f1');
    raise exception 'FAIL: land linked under herd scope';
  exception when check_violation then null; end;
  begin
    insert into public.money_entries (owner_id, kind, amount, category) values (auth.uid(), 'cost', 0, 'seed');
    raise exception 'FAIL: zero amount accepted';
  exception when check_violation then null; end;
  begin
    insert into public.money_entries (owner_id, kind, amount, category) values (auth.uid(), 'cost', 5, 'bribe');
    raise exception 'FAIL: unknown category accepted';
  exception when check_violation then null; end;
  begin
    insert into public.money_entries (owner_id, kind, amount, category, quantity) values (auth.uid(), 'cost', 5, 'feed', 3);
    raise exception 'FAIL: quantity without unit';
  exception when check_violation then null; end;
  begin
    insert into public.money_entries (owner_id, kind, amount, category)
      values ('00000000-0000-0000-0000-0000000000f2', 'cost', 5, 'feed');
    raise exception 'FAIL: wrote money for another user';
  exception when insufficient_privilege then null; end;
end $$;

-- deleting the field keeps its money under the field scope
delete from public.lands where id = '30000000-0000-0000-0000-0000000000f1';
do $$ begin
  assert (select scope = 'land' and land_id is null from public.money_entries where id = '33000000-0000-0000-0000-000000000001'), 'money kept after field deleted';
end $$;

-- neighbour and admin see nothing and change nothing
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
do $$ declare n int; begin
  select count(*) into n from public.money_entries; assert n = 0, 'neighbour sees no money';
  update public.money_entries set amount = 1; get diagnostics n = row_count; assert n = 0, 'neighbour cannot edit money';
  delete from public.money_entries; get diagnostics n = row_count; assert n = 0, 'neighbour cannot delete money';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f3');
do $$ declare n int; begin
  select count(*) into n from public.money_entries; assert n = 0, 'admin sees no money';
end $$;

-- deleting the account deletes the money
select pg_temp.as_db();
delete from auth.users where id = '00000000-0000-0000-0000-0000000000f1';
do $$ begin
  assert (select count(*) from public.money_entries where owner_id = '00000000-0000-0000-0000-0000000000f1') = 0, 'account deletion removes money';
end $$;

-- visitors without an account have no access at all
do $$ begin
  assert not has_table_privilege('anon', 'public.money_entries', 'select'), 'anon cannot read money';
end $$;

\echo 'farm money tests passed'
