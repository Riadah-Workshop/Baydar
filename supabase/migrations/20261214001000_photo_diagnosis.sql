-- Photo diagnosis: a farmer photographs a sick plant, animal or bird and gets likely causes in Arabic.
-- Rows are written only by the `diagnose` server function (which checks the daily limit); owners read and delete them.

create type public.diagnosis_subject as enum ('plant', 'animal', 'poultry');

create table public.diagnoses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  subject public.diagnosis_subject not null,
  label text check (char_length(label) <= 60), -- crop or species, as the farmer chose it
  note text check (char_length(note) <= 500),
  land_id uuid references public.lands (id) on delete set null,
  animal_id uuid references public.animals (id) on delete set null,
  house_id uuid references public.poultry_houses (id) on delete set null,
  photo_path text,
  result jsonb not null,
  model text,
  created_at timestamptz not null default now()
);
create index diagnoses_owner on public.diagnoses (owner_id, created_at desc);

alter table public.diagnoses enable row level security;
create policy diag_select on public.diagnoses for select to authenticated using (owner_id = auth.uid());
create policy diag_delete on public.diagnoses for delete to authenticated using (owner_id = auth.uid());
revoke all on public.diagnoses from anon, authenticated;
grant select, delete on public.diagnoses to authenticated;

-- Limit per user per day (each photo costs money). Change with: update public.app_settings set diagnoses_per_day = 15;
alter table public.app_settings add column diagnoses_per_day smallint not null default 10 check (diagnoses_per_day between 0 and 200);

-- How many photos this user may still send today (server function only).
create or replace function public.diagnosis_quota_left(p_user uuid)
returns integer language sql security definer set search_path = public stable as $$
  select greatest(0, (select diagnoses_per_day from public.app_settings limit 1)
    - (select count(*)::int from public.diagnoses where owner_id = p_user and created_at > now() - interval '24 hours'));
$$;
revoke all on function public.diagnosis_quota_left(uuid) from public, anon, authenticated;
grant execute on function public.diagnosis_quota_left(uuid) to service_role;

-- Same for the farmer's own screen.
create or replace function public.my_diagnosis_quota()
returns integer language sql security definer set search_path = public stable as $$
  select public.diagnosis_quota_left(auth.uid());
$$;
revoke all on function public.my_diagnosis_quota() from public, anon;
grant execute on function public.my_diagnosis_quota() to authenticated;

-- Private photos, in the owner's folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('diagnosis-photos', 'diagnosis-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "diagnosis photos read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'diagnosis-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "diagnosis photos delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'diagnosis-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- A diagnosis can only point at the owner's own field, animal or house.
create or replace function public.diagnosis_target_matches()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.land_id is not null and not exists (select 1 from public.lands l where l.id = new.land_id and l.owner_id = new.owner_id)
     or new.animal_id is not null and not exists (select 1 from public.animals a where a.id = new.animal_id and a.owner_id = new.owner_id)
     or new.house_id is not null and not exists (select 1 from public.poultry_houses h where h.id = new.house_id and h.owner_id = new.owner_id) then
    raise exception 'target not yours' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.diagnosis_target_matches() from public, anon, authenticated;
create trigger diagnoses_target before insert or update on public.diagnoses
  for each row execute function public.diagnosis_target_matches();
