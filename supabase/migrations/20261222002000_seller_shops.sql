-- Seed and seedling sellers: their shop (where it is, how to reach it, what services it offers) and a price
-- list built from Baydar's crop catalog. The seller picks a type of planting (FAO's crop classification), ticks
-- the items and gives a price for each form (seeds, seedlings, bulbs…), so nothing has to be typed by hand.
-- A seller can prepare the shop while the account is under review; farmers see it once the admin verifies it.

create table if not exists public.seller_shops (
  seller_id uuid primary key references public.profiles (id) on delete cascade,
  shop_name text not null check (char_length(btrim(shop_name)) between 2 and 80),
  country text check (country is null or country ~ '^[A-Z]{2}$'),
  governorate text check (governorate is null or char_length(governorate) <= 60),
  address text check (address is null or char_length(address) <= 200),
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  -- the shop's own number, shown to farmers on purpose (the account's phone stays private)
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+?[0-9]{7,15}$'),
  whatsapp boolean not null default true,
  hours text check (hours is null or char_length(hours) <= 80),
  services text[] not null default '{}'
    check (services <@ array['delivery', 'fertilizer', 'pesticides', 'irrigation', 'tools', 'advice', 'nursery',
                             'grafting', 'landscaping', 'soil_test']::text[]),
  about text check (about is null or char_length(about) <= 300),
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null))
);
create index if not exists seller_shops_place on public.seller_shops (country, governorate);

-- price list rows come from the catalog: one row per item and form
alter table public.seller_products
  add column if not exists item_code text check (item_code is null or item_code ~ '^[a-z_]{2,40}$'),
  add column if not exists crop_type text check (crop_type is null or crop_type in
    ('cereal', 'veg', 'fruit', 'oilseed', 'root', 'spice', 'legume', 'sugar', 'fodder', 'fibre', 'medicinal', 'flower', 'tobacco')),
  add column if not exists form text check (form is null or form in ('seed', 'seedling', 'bulb', 'tuber', 'cutting', 'sapling', 'offshoot')),
  add column if not exists currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  add column if not exists updated_at timestamptz not null default now();
create unique index if not exists seller_products_item on public.seller_products (seller_id, item_code, form) where item_code is not null;
create index if not exists seller_products_type on public.seller_products (crop_type, item_code) where active;

-- the seller's own account, active and not suspended (verification not needed to prepare the shop)
create or replace function public.is_active_seller()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'seller' and not p.suspended);
$$;
-- a seller farmers may see: verified and not suspended
create or replace function public.is_listed_seller(p_seller uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = p_seller and p.role = 'seller'
                 and p.verification_status = 'verified' and not p.suspended);
$$;
revoke execute on function public.is_active_seller() from public, anon;
revoke execute on function public.is_listed_seller(uuid) from public, anon;
grant execute on function public.is_active_seller() to authenticated, service_role;
grant execute on function public.is_listed_seller(uuid) to authenticated, service_role;

alter table public.seller_shops enable row level security;
drop policy if exists shops_select on public.seller_shops;
create policy shops_select on public.seller_shops for select to authenticated
  using (seller_id = auth.uid() or public.is_admin() or public.is_listed_seller(seller_id));
drop policy if exists shops_insert on public.seller_shops;
create policy shops_insert on public.seller_shops for insert to authenticated
  with check (seller_id = auth.uid() and public.is_active_seller());
drop policy if exists shops_update on public.seller_shops;
create policy shops_update on public.seller_shops for update to authenticated
  using (seller_id = auth.uid()) with check (seller_id = auth.uid() and public.is_active_seller());
drop policy if exists shops_delete on public.seller_shops;
create policy shops_delete on public.seller_shops for delete to authenticated using (seller_id = auth.uid());

drop policy if exists products_select on public.seller_products;
create policy products_select on public.seller_products for select to authenticated
  using (seller_id = auth.uid() or public.is_admin() or (active and public.is_listed_seller(seller_id)));
drop policy if exists products_write on public.seller_products;
create policy products_write on public.seller_products for all to authenticated
  using (seller_id = auth.uid())
  with check (seller_id = auth.uid() and public.is_active_seller());

-- keep updated_at honest
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists seller_shops_touch on public.seller_shops;
create trigger seller_shops_touch before update on public.seller_shops for each row execute function public.touch_updated_at();
drop trigger if exists seller_products_touch on public.seller_products;
create trigger seller_products_touch before update on public.seller_products for each row execute function public.touch_updated_at();

-- Since 2026 Supabase grants nothing on new tables by itself.
grant select, insert, update, delete on public.seller_shops to authenticated;
grant select, insert, update, delete on public.seller_products to authenticated;
grant select, insert, update, delete on public.seller_shops, public.seller_products to service_role;
revoke all on public.seller_shops, public.seller_products from anon;

-- "Download my data" now includes the shop too
create or replace function public.export_my_data()
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare
  uid uuid := auth.uid();
  my_requests uuid[];
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select coalesce(array_agg(id), '{}') into my_requests
    from public.service_requests where requester_id = uid or assignee_id = uid;
  return jsonb_build_object(
    'format', 'baydar-export-1',
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = uid),
    'lands', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.lands x where x.owner_id = uid), '[]'),
    'land_points', coalesce((select jsonb_agg(to_jsonb(x) order by x.land_id, x.seq) from public.land_points x where x.owner_id = uid), '[]'),
    'plantings', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.plantings x where x.owner_id = uid), '[]'),
    'animals', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.animals x where x.owner_id = uid), '[]'),
    -- records of the user's animals, and records the user (as a vet) wrote on others' animals
    'animal_events', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at) from public.animal_events e
                               where e.created_by = uid or e.animal_id in (select a.id from public.animals a where a.owner_id = uid)), '[]'),
    'poultry_houses', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.poultry_houses x where x.owner_id = uid), '[]'),
    'poultry_logs', coalesce((select jsonb_agg(to_jsonb(x) order by x.log_date) from public.poultry_logs x where x.owner_id = uid), '[]'),
    'hatch_batches', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.hatch_batches x where x.owner_id = uid), '[]'),
    'money_entries', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.money_entries x where x.owner_id = uid), '[]'),
    'diagnoses', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.diagnoses x where x.owner_id = uid), '[]'),
    'questions', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.questions x where x.owner_id = uid), '[]'),
    'service_requests', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.service_requests x where x.id = any (my_requests)), '[]'),
    'request_messages', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.request_messages x where x.request_id = any (my_requests)), '[]'),
    'verification_documents', coalesce((select jsonb_agg(to_jsonb(x) - 'reviewer_id' order by x.created_at) from public.verification_documents x where x.user_id = uid), '[]'),
    'seller_products', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.seller_products x where x.seller_id = uid), '[]'),
    'seller_shop', (select to_jsonb(x) from public.seller_shops x where x.seller_id = uid),
    -- which phones get alerts; the push token itself is a device secret and stays out
    'push_devices', coalesce((select jsonb_agg(jsonb_build_object('platform', x.platform, 'created_at', x.created_at, 'last_seen', x.last_seen) order by x.created_at)
                              from public.push_tokens x where x.user_id = uid), '[]')
  );
end;
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
