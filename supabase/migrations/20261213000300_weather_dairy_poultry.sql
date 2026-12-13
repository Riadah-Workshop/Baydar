-- =====================================================================
-- Baydar · migration 3
--  1. Precise land location (for live weather).
--  2. Milk records for dairy cows (Holstein).
--  3. Poultry account: layer houses, daily log, hatchery batches.
-- Same rules as before: every table closed by default (RLS), owner-only,
-- admins read for support. Run AFTER 0001 and 0002.
-- =====================================================================

-- 1. Land location --------------------------------------------------------
alter table public.lands
  add column latitude numeric(8, 5) check (latitude between -90 and 90),
  add column longitude numeric(8, 5) check (longitude between -180 and 180),
  add constraint lands_point_both check ((latitude is null) = (longitude is null));

-- 2. Milk record ---------------------------------------------------------
alter type public.animal_event_kind add value if not exists 'milk';

-- 3. Poultry account ------------------------------------------------------
alter table public.profiles add column keeps_poultry boolean not null default false;
alter table public.profiles drop constraint member_has_activity;
alter table public.profiles add constraint member_has_activity
  check (role <> 'member' or farms or raises_livestock or keeps_poultry);

create type public.poultry_purpose as enum ('layers', 'breeders');
create type public.poultry_system as enum ('cage', 'floor', 'free_range');
create type public.ventilation_type as enum ('natural', 'fans', 'tunnel');

create table public.poultry_houses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  purpose public.poultry_purpose not null default 'layers',
  system public.poultry_system not null default 'cage',
  ventilation public.ventilation_type not null default 'natural',
  breed text check (char_length(breed) <= 60),
  birds_placed integer not null check (birds_placed between 1 and 2000000),
  placed_on date not null,
  age_at_placement_weeks smallint not null default 17 check (age_at_placement_weeks between 0 and 100),
  length_m numeric(6, 1) check (length_m > 0 and length_m < 1000),
  width_m numeric(6, 1) check (width_m > 0 and width_m < 200),
  governorate text,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index poultry_houses_owner on public.poultry_houses (owner_id);
create trigger poultry_houses_touch before update on public.poultry_houses for each row execute function public.touch_updated_at();

create table public.poultry_logs (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.poultry_houses (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  log_date date not null,
  eggs integer not null default 0 check (eggs between 0 and 2000000),
  broken integer not null default 0 check (broken >= 0 and broken <= eggs),
  deaths integer not null default 0 check (deaths between 0 and 2000000),
  feed_kg numeric(10, 1) check (feed_kg >= 0 and feed_kg < 1000000),
  water_l numeric(10, 1) check (water_l >= 0 and water_l < 10000000),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (house_id, log_date)
);
create index poultry_logs_house on public.poultry_logs (house_id, log_date desc);

-- The log must belong to a house of the same owner.
create or replace function public.poultry_log_owner_matches()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.poultry_houses h where h.id = new.house_id and h.owner_id = new.owner_id) then
    raise exception 'house not yours' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger poultry_logs_owner before insert or update on public.poultry_logs
  for each row execute function public.poultry_log_owner_matches();

create type public.hatch_status as enum ('incubating', 'done');

create table public.hatch_batches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  source_house_id uuid references public.poultry_houses (id) on delete set null,
  set_on date not null,
  eggs_set integer not null check (eggs_set between 1 and 2000000),
  infertile integer check (infertile >= 0 and infertile <= eggs_set),
  hatched integer check (hatched >= 0 and hatched <= eggs_set),
  status public.hatch_status not null default 'incubating',
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hatched_le_fertile check (hatched is null or infertile is null or hatched <= eggs_set - infertile)
);
create index hatch_batches_owner on public.hatch_batches (owner_id, set_on desc);
create trigger hatch_batches_touch before update on public.hatch_batches for each row execute function public.touch_updated_at();

-- A batch can only point at the owner's own house.
create or replace function public.hatch_source_matches()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.source_house_id is not null and not exists (
    select 1 from public.poultry_houses h where h.id = new.source_house_id and h.owner_id = new.owner_id) then
    raise exception 'house not yours' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger hatch_batches_source before insert or update on public.hatch_batches
  for each row execute function public.hatch_source_matches();

-- RLS: owner only; admins can read.
alter table public.poultry_houses enable row level security;
create policy ph_select on public.poultry_houses for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy ph_insert on public.poultry_houses for insert to authenticated with check (owner_id = auth.uid() and public.is_active_user());
create policy ph_update on public.poultry_houses for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_active_user());
create policy ph_delete on public.poultry_houses for delete to authenticated using (owner_id = auth.uid());

alter table public.poultry_logs enable row level security;
create policy pl_select on public.poultry_logs for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy pl_insert on public.poultry_logs for insert to authenticated with check (owner_id = auth.uid() and public.is_active_user());
create policy pl_update on public.poultry_logs for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_active_user());
create policy pl_delete on public.poultry_logs for delete to authenticated using (owner_id = auth.uid());

alter table public.hatch_batches enable row level security;
create policy hb_select on public.hatch_batches for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy hb_insert on public.hatch_batches for insert to authenticated with check (owner_id = auth.uid() and public.is_active_user());
create policy hb_update on public.hatch_batches for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_active_user());
create policy hb_delete on public.hatch_batches for delete to authenticated using (owner_id = auth.uid());

grant select, insert, update, delete on public.poultry_houses, public.poultry_logs, public.hatch_batches to authenticated;

-- Sign-up now also understands "keeps_poultry".
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  req_role text := coalesce(meta ->> 'role', 'member');
  final_role public.app_role;
  v_farms boolean := coalesce((meta ->> 'farms')::boolean, false);
  v_live boolean := coalesce((meta ->> 'raises_livestock')::boolean, false);
  v_poultry boolean := coalesce((meta ->> 'keeps_poultry')::boolean, false);
begin
  if req_role not in ('member', 'vet', 'agronomist', 'seller') then
    req_role := 'member';
  end if;
  final_role := req_role::public.app_role;
  if final_role = 'member' and not (v_farms or v_live or v_poultry) then
    v_farms := true;
  end if;

  insert into public.profiles (id, full_name, phone, governorate, village, role, verification_status, farms, raises_livestock, keeps_poultry)
  values (
    new.id,
    left(coalesce(nullif(trim(meta ->> 'full_name'), ''), 'مستخدم'), 80),
    new.phone,
    nullif(trim(meta ->> 'governorate'), ''),
    nullif(trim(meta ->> 'village'), ''),
    final_role,
    (case when final_role = 'member' then 'none' else 'pending' end)::public.verification_status,
    v_farms, v_live, v_poultry
  );
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (new.id, 'signup', 'profile', new.id::text, jsonb_build_object('role', final_role));
  return new;
end;
$$;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'farmers', (select count(*) from public.profiles where farms),
    'livestock', (select count(*) from public.profiles where raises_livestock),
    'poultry', (select count(*) from public.profiles where keeps_poultry),
    'vets', (select count(*) from public.profiles where role = 'vet' and verification_status = 'verified'),
    'agronomists', (select count(*) from public.profiles where role = 'agronomist' and verification_status = 'verified'),
    'pending_verifications', (select count(*) from public.profiles where verification_status = 'pending'),
    'open_requests', (select count(*) from public.service_requests where status = 'open'),
    'accepted_requests', (select count(*) from public.service_requests where status = 'accepted'),
    'closed_requests', (select count(*) from public.service_requests where status = 'closed'),
    'animals', (select coalesce(sum(head_count), 0) from public.animals),
    'lands', (select count(*) from public.lands),
    'birds', (select coalesce(sum(birds_placed), 0) from public.poultry_houses)
  );
end;
$$;

-- Trigger helpers are never called directly.
revoke all on function public.poultry_log_owner_matches(), public.hatch_source_matches() from public, anon, authenticated;
