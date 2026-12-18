-- Migration 17 tests: no duplicate lands; corners set in one step fill the centre and area.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
insert into auth.users (id, phone, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000c71', '963977555001', '{"full_name":"مزارع حدود","country":"SY","farms":true}'),
 ('00000000-0000-0000-0000-000000000c72', '963977555002', '{"full_name":"جار","country":"SY","farms":true}');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000c71', false);
set role authenticated;
do $$
declare a numeric; lat numeric; lon numeric; north uuid; south uuid; n int;
begin
  insert into public.lands (owner_id, name) values ('00000000-0000-0000-0000-000000000c71', 'الحقل الشمالي') returning id into north;
  -- about 100 m x 100 m near Hasakah, picked on the map
  perform public.set_land_corners(north, '[{"latitude":36.50000,"longitude":40.75000},{"latitude":36.50000,"longitude":40.75112},{"latitude":36.50090,"longitude":40.75112},{"latitude":36.50090,"longitude":40.75000}]');
  select area_dunam, latitude, longitude into a, lat, lon from public.lands where id = north;
  assert a between 9.5 and 10.5, 'area from corners ' || a;
  assert lat = 36.50045 and lon = 40.75056, 'centre from corners';
  select count(*) into n from public.land_points where land_id = north and kind = 'corner'; assert n = 4, 'four corners';

  -- same name (spaces, case) refused
  begin
    insert into public.lands (owner_id, name) values ('00000000-0000-0000-0000-000000000c71', '  الحقل الشمالي ');
    raise exception 'FAIL: duplicate name';
  exception when sqlstate 'BD001' then null; end;
  -- a new land whose point is inside the north field refused
  begin
    insert into public.lands (owner_id, name, latitude, longitude) values ('00000000-0000-0000-0000-000000000c71', 'نقطة', 36.50040, 40.75050);
    raise exception 'FAIL: point inside an existing field';
  exception when sqlstate 'BD001' then null; end;
  -- a second land drawn over the north field refused, and its old corners kept
  insert into public.lands (owner_id, name) values ('00000000-0000-0000-0000-000000000c71', 'الحقل الجنوبي') returning id into south;
  begin
    perform public.set_land_corners(south, '[{"latitude":36.50005,"longitude":40.75004},{"latitude":36.50004,"longitude":40.75110},{"latitude":36.50088,"longitude":40.75108},{"latitude":36.50086,"longitude":40.75003}]');
    raise exception 'FAIL: same field twice';
  exception when sqlstate 'BD001' then null; end;
  -- the field next to it is fine
  perform public.set_land_corners(south, '[{"latitude":36.49900,"longitude":40.75000},{"latitude":36.49900,"longitude":40.75112},{"latitude":36.49990,"longitude":40.75112},{"latitude":36.49990,"longitude":40.75000}]');
  -- too few or squashed corners refused
  begin
    perform public.set_land_corners(south, '[{"latitude":36.4,"longitude":40.7},{"latitude":36.4,"longitude":40.71}]');
    raise exception 'FAIL: two corners';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.set_land_corners(south, '[{"latitude":36.4,"longitude":40.7},{"latitude":36.4,"longitude":40.7},{"latitude":36.4,"longitude":40.7},{"latitude":36.4,"longitude":40.7}]');
    raise exception 'FAIL: zero area';
  exception when invalid_parameter_value then null; end;
  -- editing a land without moving it is fine
  update public.lands set soil_ph = 7.8 where id = south;
end $$;

-- someone else cannot set my corners, and has their own lands with the same name
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000c72', false);
do $$
declare mine uuid; theirs uuid;
begin
  select id into theirs from public.lands where name = 'الحقل الشمالي' and owner_id = '00000000-0000-0000-0000-000000000c71';
  assert theirs is null, 'cannot even see the other farmer''s land';
  insert into public.lands (owner_id, name) values ('00000000-0000-0000-0000-000000000c72', 'الحقل الشمالي') returning id into mine;
  perform public.set_land_corners(mine, '[{"latitude":36.50000,"longitude":40.75000},{"latitude":36.50000,"longitude":40.75112},{"latitude":36.50090,"longitude":40.75112},{"latitude":36.50090,"longitude":40.75000}]');
end $$;
reset role;
do $$ begin
  begin
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000c72', false);
    set local role authenticated;
    perform public.set_land_corners((select id from public.lands where owner_id = '00000000-0000-0000-0000-000000000c71' limit 1),
      '[{"latitude":1,"longitude":1},{"latitude":1,"longitude":1.01},{"latitude":1.01,"longitude":1.01}]');
    raise exception 'FAIL: set corners on someone else''s land';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'land boundary tests passed'
