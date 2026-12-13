-- =====================================================================
-- Baydar (بيدر) — initial schema
-- Security model:
--   * Every table has Row Level Security ON. Nothing is readable or
--     writable unless a policy below allows it.
--   * Users can never change their own role, verification status or
--     suspension. Only admins can (enforced by trigger, not by the app).
--   * Privileged actions (accept a request, delete account, admin tools)
--     go through SECURITY DEFINER functions that check the caller first.
--   * Sensitive actions are written to audit_log, readable by admins only.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.app_role as enum ('member', 'vet', 'agronomist', 'seller', 'admin');
create type public.verification_status as enum ('none', 'pending', 'verified', 'rejected');
create type public.irrigation_type as enum ('rainfed', 'well', 'river', 'drip');
create type public.species as enum ('cattle', 'sheep', 'goat', 'poultry', 'camel', 'horse');
create type public.animal_sex as enum ('male', 'female', 'group');
create type public.animal_event_kind as enum ('vaccination', 'treatment', 'birth', 'weight', 'heat', 'note');
create type public.request_kind as enum ('vet', 'agronomist');
create type public.request_status as enum ('open', 'accepted', 'closed', 'cancelled');

-- ---------------------------------------------------------------------
-- App settings (single row)
-- ---------------------------------------------------------------------
create table public.app_settings (
  id boolean primary key default true check (id),
  require_admin_mfa boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (true);

-- ---------------------------------------------------------------------
-- Profiles: one per auth user
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text,
  governorate text,
  village text,
  role public.app_role not null default 'member',
  verification_status public.verification_status not null default 'none',
  farms boolean not null default false,
  raises_livestock boolean not null default false,
  available boolean not null default true,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- an ordinary member must keep at least one activity
  constraint member_has_activity check (role <> 'member' or farms or raises_livestock)
);
create index profiles_role_gov_idx on public.profiles (role, governorate);

-- ---------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so policies can call them safely)
-- ---------------------------------------------------------------------
create or replace function public.current_role_of(uid uuid)
returns public.app_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = uid
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p, public.app_settings s
    where p.id = auth.uid()
      and p.role = 'admin'
      and not p.suspended
      and (not s.require_admin_mfa or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2')
  )
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not suspended)
$$;

create or replace function public.is_verified_pro(k public.request_kind)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and not suspended
      and verification_status = 'verified'
      and ((k = 'vet' and role = 'vet') or (k = 'agronomist' and role = 'agronomist'))
  )
$$;

create or replace function public.my_governorate()
returns text language sql stable security definer set search_path = public as $$
  select governorate from public.profiles where id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb))
$$;
revoke all on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- New user → profile. Reads the sign-up metadata sent by the app.
-- Admin can never be requested at sign-up. Professionals start "pending".
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  req_role text := coalesce(meta ->> 'role', 'member');
  final_role public.app_role;
  v_farms boolean := coalesce((meta ->> 'farms')::boolean, false);
  v_live boolean := coalesce((meta ->> 'raises_livestock')::boolean, false);
begin
  if req_role not in ('member', 'vet', 'agronomist', 'seller') then
    req_role := 'member';
  end if;
  final_role := req_role::public.app_role;
  if final_role = 'member' and not (v_farms or v_live) then
    v_farms := true; -- safe default; user can change it later
  end if;

  insert into public.profiles (id, full_name, phone, governorate, village, role, verification_status, farms, raises_livestock)
  values (
    new.id,
    left(coalesce(nullif(trim(meta ->> 'full_name'), ''), 'مستخدم'), 80),
    new.phone,
    nullif(trim(meta ->> 'governorate'), ''),
    nullif(trim(meta ->> 'village'), ''),
    final_role,
    (case when final_role = 'member' then 'none' else 'pending' end)::public.verification_status,
    v_farms,
    v_live
  );
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (new.id, 'signup', 'profile', new.id::text, jsonb_build_object('role', final_role));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users may edit name, place and activities. Role, verification,
-- suspension and phone are protected: only admins (or the system) change them.
create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null then
    return new; -- service role / migrations
  end if;
  if not public.is_admin() then
    if new.role is distinct from old.role
       or new.verification_status is distinct from old.verification_status
       or new.suspended is distinct from old.suspended
       or new.phone is distinct from old.phone
       or new.id is distinct from old.id then
      raise exception 'not allowed to change protected profile fields' using errcode = '42501';
    end if;
  else
    if new.role is distinct from old.role
       or new.verification_status is distinct from old.verification_status
       or new.suspended is distinct from old.suspended then
      perform public.write_audit('admin_profile_change', 'profile', new.id::text,
        jsonb_build_object('role', jsonb_build_array(old.role, new.role),
                           'verification', jsonb_build_array(old.verification_status, new.verification_status),
                           'suspended', jsonb_build_array(old.suspended, new.suspended)));
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.guard_profile_update();

alter table public.profiles enable row level security;

create policy profiles_select_self on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
-- no insert/delete policies: rows are created by the trigger and removed by account deletion

-- Public view of professionals (no phone numbers)
create or replace view public.professionals
with (security_invoker = false) as
  select id, full_name, role, governorate, village, available
  from public.profiles
  where role in ('vet', 'agronomist', 'seller') and verification_status = 'verified' and not suspended;
grant select on public.professionals to authenticated;

-- ---------------------------------------------------------------------
-- Verification documents (professionals upload licence photos)
-- ---------------------------------------------------------------------
create table public.verification_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  doc_type text not null check (doc_type in ('syndicate_card', 'certificate', 'shop_licence', 'other')),
  licence_number text check (char_length(licence_number) <= 60),
  storage_path text, -- optional photo in the private "verification" bucket
  status public.verification_status not null default 'pending',
  reviewer_id uuid references public.profiles (id) on delete set null,
  reviewer_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
alter table public.verification_documents enable row level security;
create policy vdocs_select on public.verification_documents
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy vdocs_insert on public.verification_documents
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending' and public.is_active_user());

-- ---------------------------------------------------------------------
-- Lands and plantings
-- ---------------------------------------------------------------------
create table public.lands (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  governorate text,
  village text,
  area_dunam numeric(10, 2) check (area_dunam > 0 and area_dunam < 1000000),
  irrigation public.irrigation_type not null default 'rainfed',
  stability_zone smallint check (stability_zone between 1 and 5),
  soil_ph numeric(4, 2) check (soil_ph between 3 and 11),
  soil_ec numeric(6, 2) check (soil_ec >= 0 and soil_ec < 100),
  organic_matter numeric(5, 2) check (organic_matter >= 0 and organic_matter <= 100),
  texture text check (texture in ('clay', 'loam', 'sandy', 'silty')),
  previous_crops text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lands_owner_idx on public.lands (owner_id);

create table public.plantings (
  id uuid primary key default gen_random_uuid(),
  land_id uuid not null references public.lands (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  crop_code text not null check (crop_code ~ '^[a-z_]{2,30}$'),
  variety text,
  tree_count integer check (tree_count >= 0),
  planted_on date,
  season_year smallint,
  yield_kg numeric(12, 2) check (yield_kg >= 0),
  created_at timestamptz not null default now()
);
create index plantings_land_idx on public.plantings (land_id);

-- ---------------------------------------------------------------------
-- Animals and their events
-- ---------------------------------------------------------------------
create table public.animals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  species public.species not null,
  tag text not null check (char_length(tag) between 1 and 40),
  breed text,
  sex public.animal_sex not null default 'female',
  birth_date date,
  age_estimate_months integer check (age_estimate_months between 0 and 600),
  head_count integer not null default 1 check (head_count between 1 and 100000),
  isolated boolean not null default false,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, tag)
);
create index animals_owner_idx on public.animals (owner_id, species);

create table public.animal_events (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references public.animals (id) on delete cascade,
  kind public.animal_event_kind not null,
  title text not null check (char_length(title) between 1 and 120),
  details text check (char_length(details) <= 4000),
  withdrawal_days integer check (withdrawal_days between 0 and 365),
  occurred_on date,
  due_on date,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index animal_events_animal_idx on public.animal_events (animal_id, occurred_on desc);

-- ---------------------------------------------------------------------
-- Service requests (member → vet / agronomist) and messages
-- ---------------------------------------------------------------------
create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  kind public.request_kind not null,
  urgent boolean not null default false,
  animal_id uuid references public.animals (id) on delete set null,
  land_id uuid references public.lands (id) on delete set null,
  description text not null check (char_length(description) between 3 and 2000),
  governorate text,
  village text,
  status public.request_status not null default 'open',
  assignee_id uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  closed_at timestamptz,
  rating smallint check (rating between 1 and 5),
  created_at timestamptz not null default now()
);
create index service_requests_open_idx on public.service_requests (kind, status, governorate);
create index service_requests_requester_idx on public.service_requests (requester_id);
create index service_requests_assignee_idx on public.service_requests (assignee_id);

create table public.request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index request_messages_req_idx on public.request_messages (request_id, created_at);

-- Request helpers
create or replace function public.can_see_request(r public.service_requests)
returns boolean language sql stable security definer set search_path = public as $$
  select
    r.requester_id = auth.uid()
    or r.assignee_id = auth.uid()
    or public.is_admin()
    or (r.status = 'open'
        and public.is_verified_pro(r.kind)
        and (r.governorate is null or r.governorate = public.my_governorate()))
$$;

create or replace function public.is_party_to_request(req_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.service_requests r
    where r.id = req_id and (r.requester_id = auth.uid() or r.assignee_id = auth.uid())
  ) or public.is_admin()
$$;

-- A professional assigned to a request may see that request's animal/land
create or replace function public.pro_can_see_animal(a_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.service_requests r
    where r.animal_id = a_id and r.assignee_id = auth.uid() and r.status in ('accepted', 'closed')
  )
$$;
create or replace function public.pro_can_see_land(l_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.service_requests r
    where r.land_id = l_id and r.assignee_id = auth.uid() and r.status in ('accepted', 'closed')
  )
$$;

-- First verified professional to accept gets the request (race-safe).
create or replace function public.accept_request(p_request_id uuid)
returns public.service_requests language plpgsql security definer set search_path = public as $$
declare
  r public.service_requests;
begin
  select * into r from public.service_requests where id = p_request_id for update;
  if not found then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  if not public.is_verified_pro(r.kind) then
    raise exception 'only verified professionals of this kind can accept' using errcode = '42501';
  end if;
  if r.requester_id = auth.uid() then
    raise exception 'cannot accept your own request' using errcode = '42501';
  end if;
  if r.status <> 'open' then
    raise exception 'request is no longer open' using errcode = 'P0001';
  end if;
  update public.service_requests
     set status = 'accepted', assignee_id = auth.uid(), accepted_at = now()
   where id = p_request_id
   returning * into r;
  perform public.write_audit('accept_request', 'service_request', p_request_id::text, '{}'::jsonb);
  return r;
end;
$$;

create or replace function public.close_request(p_request_id uuid)
returns public.service_requests language plpgsql security definer set search_path = public as $$
declare r public.service_requests;
begin
  select * into r from public.service_requests where id = p_request_id for update;
  if not found or (r.assignee_id is distinct from auth.uid() and r.requester_id is distinct from auth.uid()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if r.status <> 'accepted' then
    raise exception 'only accepted requests can be closed' using errcode = 'P0001';
  end if;
  update public.service_requests set status = 'closed', closed_at = now() where id = p_request_id returning * into r;
  return r;
end;
$$;

create or replace function public.cancel_request(p_request_id uuid)
returns public.service_requests language plpgsql security definer set search_path = public as $$
declare r public.service_requests;
begin
  update public.service_requests set status = 'cancelled', closed_at = now()
   where id = p_request_id and requester_id = auth.uid() and status = 'open'
   returning * into r;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  return r;
end;
$$;

create or replace function public.rate_request(p_request_id uuid, p_rating smallint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_rating < 1 or p_rating > 5 then raise exception 'rating must be 1..5'; end if;
  update public.service_requests set rating = p_rating
   where id = p_request_id and requester_id = auth.uid() and status = 'closed';
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end;
$$;

-- The other party's phone appears only after acceptance.
create or replace function public.request_contact(p_request_id uuid)
returns table (full_name text, phone text) language sql stable security definer set search_path = public as $$
  select p.full_name, p.phone
  from public.service_requests r
  join public.profiles p
    on p.id = case when r.requester_id = auth.uid() then r.assignee_id else r.requester_id end
  where r.id = p_request_id
    and r.status in ('accepted', 'closed')
    and (r.requester_id = auth.uid() or r.assignee_id = auth.uid())
$$;

-- ---------------------------------------------------------------------
-- Seller products, broadcasts, content
-- ---------------------------------------------------------------------
create table public.seller_products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  category text not null check (category in ('seed', 'fertilizer', 'feed', 'vet_medicine', 'tools', 'other')),
  price numeric(14, 2) check (price >= 0),
  unit text,
  governorate text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles (id) on delete set null,
  governorate text, -- null = all governorates
  title text not null check (char_length(title) between 2 and 120),
  body text not null check (char_length(body) between 2 and 2000),
  audience text not null default 'all' check (audience in ('all', 'farmers', 'livestock', 'pros')),
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('crop', 'tree', 'animal', 'vaccine', 'practice')),
  code text not null,
  title text not null,
  body jsonb not null default '{}'::jsonb,
  source_title text,
  source_url text,
  confidence smallint not null check (confidence between 0 and 100),
  reviewed_by text,
  reviewed_at timestamptz,
  published boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (kind, code)
);

-- ---------------------------------------------------------------------
-- updated_at trigger for other tables
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger lands_touch before update on public.lands for each row execute function public.touch_updated_at();
create trigger animals_touch before update on public.animals for each row execute function public.touch_updated_at();
create trigger content_touch before update on public.content_items for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- RLS policies
-- ---------------------------------------------------------------------
alter table public.lands enable row level security;
create policy lands_select on public.lands for select to authenticated
  using (owner_id = auth.uid() or public.pro_can_see_land(id) or public.is_admin());
create policy lands_insert on public.lands for insert to authenticated
  with check (owner_id = auth.uid() and public.is_active_user());
create policy lands_update on public.lands for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy lands_delete on public.lands for delete to authenticated
  using (owner_id = auth.uid());

alter table public.plantings enable row level security;
create policy plantings_select on public.plantings for select to authenticated
  using (owner_id = auth.uid() or public.pro_can_see_land(land_id) or public.is_admin());
create policy plantings_write on public.plantings for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid()
              and exists (select 1 from public.lands l where l.id = land_id and l.owner_id = auth.uid()));

alter table public.animals enable row level security;
create policy animals_select on public.animals for select to authenticated
  using (owner_id = auth.uid() or public.pro_can_see_animal(id) or public.is_admin());
create policy animals_insert on public.animals for insert to authenticated
  with check (owner_id = auth.uid() and public.is_active_user());
create policy animals_update on public.animals for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy animals_delete on public.animals for delete to authenticated
  using (owner_id = auth.uid());

alter table public.animal_events enable row level security;
create policy animal_events_select on public.animal_events for select to authenticated
  using (exists (select 1 from public.animals a where a.id = animal_id
                 and (a.owner_id = auth.uid() or public.pro_can_see_animal(a.id) or public.is_admin())));
-- owner adds any event; an assigned vet adds treatments/vaccinations
create policy animal_events_insert on public.animal_events for insert to authenticated
  with check (
    created_by = auth.uid() and public.is_active_user() and (
      exists (select 1 from public.animals a where a.id = animal_id and a.owner_id = auth.uid())
      or (kind in ('treatment', 'vaccination') and public.pro_can_see_animal(animal_id))
    ));
create policy animal_events_delete on public.animal_events for delete to authenticated
  using (created_by = auth.uid());

alter table public.service_requests enable row level security;
create policy requests_select on public.service_requests for select to authenticated
  using (public.can_see_request(service_requests));
create policy requests_insert on public.service_requests for insert to authenticated
  with check (
    requester_id = auth.uid() and status = 'open' and assignee_id is null and public.is_active_user()
    and (animal_id is null or exists (select 1 from public.animals a where a.id = animal_id and a.owner_id = auth.uid()))
    and (land_id is null or exists (select 1 from public.lands l where l.id = land_id and l.owner_id = auth.uid()))
  );
-- status changes only through accept/close/cancel functions: no update policy

alter table public.request_messages enable row level security;
create policy messages_select on public.request_messages for select to authenticated
  using (public.is_party_to_request(request_id));
create policy messages_insert on public.request_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_active_user()
              and exists (select 1 from public.service_requests r where r.id = request_id
                          and r.status = 'accepted'
                          and (r.requester_id = auth.uid() or r.assignee_id = auth.uid())));

alter table public.seller_products enable row level security;
create policy products_select on public.seller_products for select to authenticated using (active or seller_id = auth.uid() or public.is_admin());
create policy products_write on public.seller_products for all to authenticated
  using (seller_id = auth.uid())
  with check (seller_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid()
              and p.role = 'seller' and p.verification_status = 'verified' and not p.suspended));

alter table public.broadcasts enable row level security;
create policy broadcasts_select on public.broadcasts for select to authenticated
  using ((expires_at is null or expires_at > now())
         and (governorate is null or governorate = public.my_governorate() or public.is_admin()));
create policy broadcasts_admin on public.broadcasts for all to authenticated
  using (public.is_admin()) with check (public.is_admin() and author_id = auth.uid());

alter table public.content_items enable row level security;
create policy content_select on public.content_items for select to authenticated, anon using (published or public.is_admin());
create policy content_admin on public.content_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.audit_log enable row level security;
create policy audit_admin_read on public.audit_log for select to authenticated using (public.is_admin());

alter table public.app_settings enable row level security;
create policy settings_read on public.app_settings for select to authenticated using (true);
create policy settings_admin on public.app_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- Admin tools
-- ---------------------------------------------------------------------
create or replace function public.admin_set_verification(p_user uuid, p_status public.verification_status, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update public.profiles set verification_status = p_status where id = p_user;
  update public.verification_documents
     set status = p_status, reviewer_id = auth.uid(), reviewer_note = p_note, reviewed_at = now()
   where user_id = p_user and status = 'pending';
end;
$$;

create or replace function public.admin_set_suspended(p_user uuid, p_suspended boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'cannot suspend yourself'; end if;
  update public.profiles set suspended = p_suspended where id = p_user;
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
    'vets', (select count(*) from public.profiles where role = 'vet' and verification_status = 'verified'),
    'agronomists', (select count(*) from public.profiles where role = 'agronomist' and verification_status = 'verified'),
    'pending_verifications', (select count(*) from public.profiles where verification_status = 'pending'),
    'open_requests', (select count(*) from public.service_requests where status = 'open'),
    'accepted_requests', (select count(*) from public.service_requests where status = 'accepted'),
    'closed_requests', (select count(*) from public.service_requests where status = 'closed'),
    'animals', (select coalesce(sum(head_count), 0) from public.animals),
    'lands', (select count(*) from public.lands)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Account deletion (required by Apple App Store guideline 5.1.1(v))
-- Deletes the auth user; every owned row is removed by ON DELETE CASCADE.
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into public.audit_log (actor_id, action, entity, entity_id) values (null, 'account_deleted', 'profile', uid::text);
  delete from auth.users where id = uid;
end;
$$;

-- ---------------------------------------------------------------------
-- Grants: authenticated users call the functions; anon gets nothing
-- ---------------------------------------------------------------------
revoke all on all functions in schema public from public, anon;
grant execute on function
  public.current_role_of(uuid), public.is_admin(), public.is_active_user(), public.is_verified_pro(public.request_kind),
  public.my_governorate(), public.can_see_request(public.service_requests), public.is_party_to_request(uuid),
  public.pro_can_see_animal(uuid), public.pro_can_see_land(uuid),
  public.accept_request(uuid), public.close_request(uuid), public.cancel_request(uuid), public.rate_request(uuid, smallint),
  public.request_contact(uuid), public.admin_set_verification(uuid, public.verification_status, text),
  public.admin_set_suspended(uuid, boolean), public.admin_stats(), public.delete_my_account()
to authenticated;
revoke all on function public.write_audit(text, text, text, jsonb) from authenticated;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, delete on public.profiles from authenticated;
revoke insert, update, delete on public.audit_log from authenticated;
grant select on public.content_items to anon;
