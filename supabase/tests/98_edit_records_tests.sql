-- Migration 15 tests: owners edit their own land, animals and houses; animal records only by their author.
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
 ('00000000-0000-0000-0000-000000000ae1', '963977123001', '{"full_name":"مالك","farms":true,"raises_livestock":true,"keeps_poultry":true}'),
 ('00000000-0000-0000-0000-000000000ae2', '963977123002', '{"full_name":"جار","farms":true}');
insert into public.lands (id, owner_id, name) values ('30000000-0000-0000-0000-000000000ae1', '00000000-0000-0000-0000-000000000ae1', 'الحقل');
insert into public.animals (id, owner_id, species, tag) values
 ('31000000-0000-0000-0000-000000000ae1', '00000000-0000-0000-0000-000000000ae1', 'sheep', 'A-1'),
 ('31000000-0000-0000-0000-000000000ae2', '00000000-0000-0000-0000-000000000ae1', 'sheep', 'A-2');
insert into public.poultry_houses (id, owner_id, name, birds_placed, placed_on) values ('32000000-0000-0000-0000-000000000ae1', '00000000-0000-0000-0000-000000000ae1', 'عنبر', 1000, current_date - 10);
-- one record written by the owner, one by someone else (a vet in real life)
insert into public.animal_events (id, animal_id, kind, title, created_by) values
 ('34000000-0000-0000-0000-000000000ae1', '31000000-0000-0000-0000-000000000ae1', 'note', 'ملاحظة', '00000000-0000-0000-0000-000000000ae1'),
 ('34000000-0000-0000-0000-000000000ae2', '31000000-0000-0000-0000-000000000ae1', 'treatment', 'علاج الطبيب', '00000000-0000-0000-0000-000000000ae2');

select pg_temp.as_user('00000000-0000-0000-0000-000000000ae1');
do $$ declare n int; begin
  update public.lands set soil_ph = 7.6, soil_ec = 1.2, organic_matter = 1.8, texture = 'loam' where id = '30000000-0000-0000-0000-000000000ae1';
  get diagnostics n = row_count; assert n = 1, 'owner edits the soil test of the land';
  update public.animals set tag = 'A-1b', breed = 'عواس' where id = '31000000-0000-0000-0000-000000000ae1';
  get diagnostics n = row_count; assert n = 1, 'owner edits an animal';
  update public.poultry_houses set name = 'العنبر الكبير', birds_placed = 1200 where id = '32000000-0000-0000-0000-000000000ae1';
  get diagnostics n = row_count; assert n = 1, 'owner edits a house';
  update public.animal_events set title = 'ملاحظة معدلة', due_on = current_date + 7 where id = '34000000-0000-0000-0000-000000000ae1';
  get diagnostics n = row_count; assert n = 1, 'author edits own record';
  update public.animal_events set title = 'غيّرت ما كتبه الطبيب' where id = '34000000-0000-0000-0000-000000000ae2';
  get diagnostics n = row_count; assert n = 0, 'owner cannot rewrite a record written by someone else';
  begin
    update public.animal_events set animal_id = '31000000-0000-0000-0000-000000000ae2' where id = '34000000-0000-0000-0000-000000000ae1';
    raise exception 'FAIL: record moved to another animal';
  exception when insufficient_privilege then null; end;
  begin
    update public.lands set soil_ph = 15 where id = '30000000-0000-0000-0000-000000000ae1';
    raise exception 'FAIL: impossible pH accepted';
  exception when check_violation then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-000000000ae2');
do $$ declare n int; begin
  update public.lands set name = 'لي' where id = '30000000-0000-0000-0000-000000000ae1';
  get diagnostics n = row_count; assert n = 0, 'neighbour cannot edit the land';
  update public.animals set tag = 'X' where id = '31000000-0000-0000-0000-000000000ae1';
  get diagnostics n = row_count; assert n = 0, 'neighbour cannot edit the animal';
end $$;
reset role;
\echo 'edit tests passed'
