-- Migration 4 tests: land points and photos. Run after 20_poultry_weather_tests.sql.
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
 ('00000000-0000-0000-0000-0000000000b1', '963988888881', '{"full_name":"صاحب الأرض","governorate":"درعا","farms":true}'),
 ('00000000-0000-0000-0000-0000000000b2', '963988888882', '{"full_name":"جار","governorate":"درعا","farms":true}'),
 ('00000000-0000-0000-0000-0000000000b3', '963988888883', '{"full_name":"م. رنا","governorate":"درعا","role":"agronomist"}');
update public.profiles set verification_status = 'verified' where id = '00000000-0000-0000-0000-0000000000b3';

select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
insert into public.lands (id, owner_id, name) values ('40000000-0000-0000-0000-000000000001', auth.uid(), 'السهل');
insert into public.land_points (land_id, owner_id, kind, seq, latitude, longitude, accuracy_m) values
 ('40000000-0000-0000-0000-000000000001', auth.uid(), 'corner', 0, 32.6, 36.1, 4),
 ('40000000-0000-0000-0000-000000000001', auth.uid(), 'corner', 1, 32.601, 36.1, 4),
 ('40000000-0000-0000-0000-000000000001', auth.uid(), 'corner', 2, 32.601, 36.101, 4);
insert into public.land_points (land_id, owner_id, kind, seq, latitude, longitude, photo_path) values
 ('40000000-0000-0000-0000-000000000001', auth.uid(), 'soil', 10, 32.6005, 36.1005,
  '00000000-0000-0000-0000-0000000000b1/40000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000001.jpg');
insert into storage.objects (bucket_id, name) values ('land-photos', '00000000-0000-0000-0000-0000000000b1/40000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000001.jpg');
do $$ begin
  begin
    insert into public.land_points (land_id, owner_id, kind, latitude, longitude, photo_path) values
     ('40000000-0000-0000-0000-000000000001', auth.uid(), 'soil', 32.6, 36.1, '00000000-0000-0000-0000-0000000000b2/40000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000002.jpg');
    raise exception 'FAIL: photo path outside own folder accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.land_points (land_id, owner_id, kind, latitude, longitude, photo_path) values
     ('40000000-0000-0000-0000-000000000001', auth.uid(), 'soil', 32.6, 36.1, '../../etc/passwd');
    raise exception 'FAIL: odd photo path accepted';
  exception when check_violation or insufficient_privilege then null; end;
  begin
    insert into public.land_points (land_id, owner_id, latitude, longitude) values ('40000000-0000-0000-0000-000000000001', auth.uid(), 120, 36);
    raise exception 'FAIL: impossible latitude';
  exception when check_violation then null; end;
end $$;

-- neighbour sees nothing, cannot add to this land or upload into this folder
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
do $$ declare n int; begin
  select count(*) into n from public.land_points; assert n = 0, 'neighbour sees no points';
  select count(*) into n from storage.objects where bucket_id = 'land-photos'; assert n = 0, 'neighbour sees no photos';
  begin
    insert into public.land_points (land_id, owner_id, latitude, longitude) values ('40000000-0000-0000-0000-000000000001', auth.uid(), 32.6, 36.1);
    raise exception 'FAIL: point added to someone else''s land';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('land-photos', '00000000-0000-0000-0000-0000000000b1/x/y.jpg');
    raise exception 'FAIL: uploaded into someone else''s folder';
  exception when insufficient_privilege then null; end;
  delete from public.land_points; get diagnostics n = row_count; assert n = 0, 'neighbour cannot delete points';
end $$;

-- agronomist: nothing before accepting a request on the land, everything after
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b3');
do $$ declare n int; begin select count(*) into n from public.land_points; assert n = 0, 'pro sees nothing before accepting'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
insert into public.service_requests (id, requester_id, kind, land_id, description, governorate)
  values ('60000000-0000-0000-0000-000000000001', auth.uid(), 'agronomist', '40000000-0000-0000-0000-000000000001', 'راجع خطة زراعة الزيتون', 'درعا');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b3');
select public.accept_request('60000000-0000-0000-0000-000000000001');
do $$ declare n int; begin
  select count(*) into n from public.land_points; assert n = 4, 'pro sees points after accepting';
  select count(*) into n from storage.objects where bucket_id = 'land-photos'; assert n = 1, 'pro sees the photo after accepting';
  begin
    insert into public.land_points (land_id, owner_id, latitude, longitude) values ('40000000-0000-0000-0000-000000000001', auth.uid(), 32.6, 36.1);
    raise exception 'FAIL: pro edited the land points';
  exception when insufficient_privilege then null; end;
end $$;

-- deleting the land removes its points
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
delete from public.lands where id = '40000000-0000-0000-0000-000000000001';
select pg_temp.as_db();
do $$ begin assert not exists (select 1 from public.land_points where land_id = '40000000-0000-0000-0000-000000000001'), 'points cascade with land'; end $$;
select 'ALL LAND SCAN TESTS PASSED' as result;
