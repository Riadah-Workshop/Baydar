-- Migration 16 tests: electronic numbers are 15 digits and unique per owner.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
insert into auth.users (id, phone, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000bf1', '966500777001', '{"full_name":"صاحب إبل","country":"SA","raises_livestock":true}');
do $$ begin
  insert into public.animals (owner_id, species, tag, id_method, eid) values
    ('00000000-0000-0000-0000-000000000bf1', 'camel', 'مجهم-1', 'microchip', '682000123456789');
  begin
    insert into public.animals (owner_id, species, tag, id_method, eid) values
      ('00000000-0000-0000-0000-000000000bf1', 'camel', 'مجهم-2', 'microchip', '682000123456789');
    raise exception 'FAIL: same chip number on two camels';
  exception when unique_violation then null; end;
  begin
    insert into public.animals (owner_id, species, tag, eid) values ('00000000-0000-0000-0000-000000000bf1', 'camel', 'X', '12345');
    raise exception 'FAIL: short number accepted';
  exception when check_violation then null; end;
  begin
    insert into public.animals (owner_id, species, tag, id_method) values ('00000000-0000-0000-0000-000000000bf1', 'camel', 'Y', 'tattoo-x');
    raise exception 'FAIL: unknown method accepted';
  exception when check_violation then null; end;
  assert (select id_method from public.animals where tag = 'مجهم-1') = 'microchip', 'method saved';
end $$;
\echo 'identification tests passed'
