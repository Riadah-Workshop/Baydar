-- Migration 22 tests: the city is kept from sign-up, and users change it on their profile, lands and shop.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'aal', 'aal1')::text, false);
  execute 'set role authenticated';
end $$;

insert into auth.users (id, phone, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000c1e1', '966500000991', '{"full_name":"عماد","country":"SA","governorate":"المنطقة الشرقية","city":"الأحساء (الهفوف)","village":"المبرز","farms":true}'),
 ('00000000-0000-0000-0000-00000000c1e2', '963977000992', '{"full_name":"بلا مدينة","governorate":"درعا","farms":true}');
do $$ declare p record; begin
  select country, governorate, city, village into p from public.profiles where id = '00000000-0000-0000-0000-00000000c1e1';
  assert p.country = 'SA' and p.governorate = 'المنطقة الشرقية' and p.city = 'الأحساء (الهفوف)' and p.village = 'المبرز', 'four levels kept from sign-up';
  assert (select city from public.profiles where id = '00000000-0000-0000-0000-00000000c1e2') is null, 'no city is fine';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000c1e2');
update public.profiles set city = 'نوى', village = 'الحي الشمالي' where id = '00000000-0000-0000-0000-00000000c1e2';
insert into public.lands (owner_id, name, governorate, city, village) values ('00000000-0000-0000-0000-00000000c1e2', 'حقل نوى', 'درعا', 'نوى', 'تل الجموع');
do $$ begin
  assert (select city from public.profiles where id = '00000000-0000-0000-0000-00000000c1e2') = 'نوى', 'user changes the city';
  assert (select city from public.lands where name = 'حقل نوى') = 'نوى', 'land keeps its city';
  begin
    update public.lands set city = repeat('م', 61) where name = 'حقل نوى';
    raise exception 'FAIL: a 61-letter city';
  exception when check_violation then null; end;
end $$;
reset role;

delete from auth.users where id in ('00000000-0000-0000-0000-00000000c1e1', '00000000-0000-0000-0000-00000000c1e2');
\echo 'city tests passed'
