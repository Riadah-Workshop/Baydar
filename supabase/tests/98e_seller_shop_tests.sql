-- Migration 20 tests: a seller prepares the shop and price list while under review; farmers see them only once
-- the seller is verified; nobody else can write them.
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
 ('00000000-0000-0000-0000-00000000b5e1', '963977955001', '{"full_name":"مشتل الربيع","governorate":"درعا","role":"seller"}'),
 ('00000000-0000-0000-0000-00000000b5e2', '963977955002', '{"full_name":"مزارع","governorate":"درعا","farms":true}'),
 ('00000000-0000-0000-0000-00000000b5e3', '963977955003', '{"full_name":"بائع آخر","governorate":"حمص","role":"seller"}');
do $$ begin
  assert (select role from public.profiles where id = '00000000-0000-0000-0000-00000000b5e1') = 'seller', 'sign-up as a seller';
  assert (select verification_status from public.profiles where id = '00000000-0000-0000-0000-00000000b5e1') = 'pending', 'sellers start under review';
end $$;

-- the seller prepares the shop and prices while under review
select pg_temp.as_user('00000000-0000-0000-0000-00000000b5e1');
insert into public.seller_shops (seller_id, shop_name, country, governorate, address, latitude, longitude, contact_phone, hours, services)
values ('00000000-0000-0000-0000-00000000b5e1', 'مشتل الربيع', 'SY', 'درعا', 'نوى، الشارع العام', 32.88, 36.04, '963977955001', '8 صباحاً – 8 مساءً', array['delivery', 'fertilizer']);
insert into public.seller_products (seller_id, name, category, item_code, crop_type, form, price, unit, currency, governorate) values
 ('00000000-0000-0000-0000-00000000b5e1', 'قمح (حنطة)', 'seed', 'wheat', 'cereal', 'seed', 4500, 'كغ', 'SYP', 'درعا'),
 ('00000000-0000-0000-0000-00000000b5e1', 'طماطم (بندورة)', 'seed', 'tomato', 'veg', 'seedling', 300, 'شتلة', 'SYP', 'درعا'),
 ('00000000-0000-0000-0000-00000000b5e1', 'ورد جوري', 'seed', 'garden_rose', 'flower', 'seedling', 9000, 'شتلة', 'SYP', 'درعا');
do $$ begin
  begin
    insert into public.seller_products (seller_id, name, category, item_code, crop_type, form, price)
    values ('00000000-0000-0000-0000-00000000b5e1', 'قمح', 'seed', 'wheat', 'cereal', 'seed', 1);
    raise exception 'FAIL: the same item and form twice';
  exception when unique_violation then null; end;
  begin
    insert into public.seller_products (seller_id, name, category, item_code, crop_type, form, price)
    values ('00000000-0000-0000-0000-00000000b5e1', 'قمح', 'seed', 'wheat', 'grain', 'seed', 1);
    raise exception 'FAIL: unknown crop type';
  exception when check_violation then null; end;
  begin
    update public.seller_shops set services = array['delivery', 'spaceships'] where seller_id = '00000000-0000-0000-0000-00000000b5e1';
    raise exception 'FAIL: unknown service';
  exception when check_violation then null; end;
end $$;
update public.seller_products set price = 4800 where item_code = 'wheat';
do $$ begin
  assert (select price from public.seller_products where item_code = 'wheat' and seller_id = '00000000-0000-0000-0000-00000000b5e1') = 4800, 'seller changes a price';
end $$;

-- a farmer does not see a seller under review, and cannot write a shop or prices
select pg_temp.as_user('00000000-0000-0000-0000-00000000b5e2');
do $$ declare n int; begin
  select count(*) into n from public.seller_shops; assert n = 0, 'shop hidden while under review';
  select count(*) into n from public.seller_products; assert n = 0, 'prices hidden while under review';
  begin
    insert into public.seller_shops (seller_id, shop_name) values ('00000000-0000-0000-0000-00000000b5e2', 'متجري');
    raise exception 'FAIL: a farmer opened a shop';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.seller_products (seller_id, name, category, item_code, crop_type, form, price)
    values ('00000000-0000-0000-0000-00000000b5e2', 'قمح', 'seed', 'wheat', 'cereal', 'seed', 1);
    raise exception 'FAIL: a farmer listed a price';
  exception when insufficient_privilege then null; end;
  update public.seller_products set price = 1 where seller_id = '00000000-0000-0000-0000-00000000b5e1';
  get diagnostics n = row_count; assert n = 0, 'a farmer cannot change prices';
end $$;

-- once verified, farmers see the shop and the active prices
select pg_temp.as_db();
update public.profiles set verification_status = 'verified' where id = '00000000-0000-0000-0000-00000000b5e1';
update public.seller_products set active = false where item_code = 'garden_rose';
select pg_temp.as_user('00000000-0000-0000-0000-00000000b5e2');
do $$ declare n int; begin
  select count(*) into n from public.seller_shops; assert n = 1, 'verified shop is listed';
  assert (select contact_phone from public.seller_shops) = '963977955001', 'the shop number is shown';
  select count(*) into n from public.seller_products; assert n = 2, 'only active prices are listed';
  select count(*) into n from public.seller_products where crop_type = 'cereal' and item_code = 'wheat'; assert n = 1, 'find wheat seed sellers';
end $$;

-- another seller cannot touch this shop; a suspended seller disappears
select pg_temp.as_user('00000000-0000-0000-0000-00000000b5e3');
do $$ declare n int; begin
  update public.seller_shops set shop_name = 'مسروق' where seller_id = '00000000-0000-0000-0000-00000000b5e1';
  get diagnostics n = row_count; assert n = 0, 'another seller cannot edit the shop';
  delete from public.seller_products where seller_id = '00000000-0000-0000-0000-00000000b5e1';
  get diagnostics n = row_count; assert n = 0, 'another seller cannot delete prices';
end $$;
select pg_temp.as_db();
update public.profiles set suspended = true where id = '00000000-0000-0000-0000-00000000b5e1';
select pg_temp.as_user('00000000-0000-0000-0000-00000000b5e2');
do $$ declare n int; begin
  select count(*) into n from public.seller_shops; assert n = 0, 'suspended seller hidden';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000b5e1');
do $$ begin
  begin
    update public.seller_shops set shop_name = 'مشتل' where seller_id = '00000000-0000-0000-0000-00000000b5e1';
    raise exception 'FAIL: a suspended seller edited the shop';
  exception when insufficient_privilege then null; end;
  assert (public.export_my_data() -> 'seller_shop' ->> 'shop_name') = 'مشتل الربيع', 'the shop is in the downloaded data';
end $$;

-- nothing for anon
select pg_temp.as_db();
set role anon;
do $$ begin
  begin
    perform 1 from public.seller_shops limit 1;
    raise exception 'FAIL: anon read shops';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

delete from auth.users where id in ('00000000-0000-0000-0000-00000000b5e1', '00000000-0000-0000-0000-00000000b5e2', '00000000-0000-0000-0000-00000000b5e3');
\echo 'seller shop tests passed'
