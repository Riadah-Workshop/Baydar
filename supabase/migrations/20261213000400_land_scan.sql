-- =====================================================================
-- Baydar · migration 4: land scan (corner points, marked spots, photos).
-- Owner-only, like lands. A verified pro who accepted a request on the
-- land can read its points (same rule as the land itself). Run after 0003.
-- =====================================================================

create type public.land_point_kind as enum ('corner', 'soil', 'tree', 'water', 'rock', 'entrance', 'note');

create table public.land_points (
  id uuid primary key default gen_random_uuid(),
  land_id uuid not null references public.lands (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  kind public.land_point_kind not null default 'corner',
  seq smallint not null default 0 check (seq between 0 and 500),
  latitude numeric(9, 6) not null check (latitude between -90 and 90),
  longitude numeric(9, 6) not null check (longitude between -180 and 180),
  altitude_m numeric(7, 1) check (altitude_m between -500 and 9000),
  accuracy_m numeric(6, 1) check (accuracy_m >= 0 and accuracy_m < 10000),
  note text check (char_length(note) <= 200),
  photo_path text check (photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'),
  created_at timestamptz not null default now()
);
create index land_points_land on public.land_points (land_id, seq);

-- The point must sit on the owner's own land; a photo must live in the owner's folder.
create or replace function public.land_point_matches()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.lands l where l.id = new.land_id and l.owner_id = new.owner_id) then
    raise exception 'land not yours' using errcode = '42501';
  end if;
  if new.photo_path is not null and split_part(new.photo_path, '/', 1) <> new.owner_id::text then
    raise exception 'photo not in your folder' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger land_points_match before insert or update on public.land_points
  for each row execute function public.land_point_matches();
revoke all on function public.land_point_matches() from public, anon, authenticated;

alter table public.land_points enable row level security;
create policy lp_select on public.land_points for select to authenticated
  using (owner_id = auth.uid() or public.pro_can_see_land(land_id) or public.is_admin());
create policy lp_insert on public.land_points for insert to authenticated
  with check (owner_id = auth.uid() and public.is_active_user());
create policy lp_update on public.land_points for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_active_user());
create policy lp_delete on public.land_points for delete to authenticated
  using (owner_id = auth.uid());
grant select, insert, update, delete on public.land_points to authenticated;

-- Private photo bucket: "<owner id>/<land id>/<point uuid>.jpg", JPEG only, 5 MB max.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('land-photos', 'land-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "land photos upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'land-photos' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active_user());

create policy "land photos read own, assigned pro or admin" on storage.objects
  for select to authenticated
  using (bucket_id = 'land-photos' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
    or exists (select 1 from public.land_points p where p.photo_path = name and public.pro_can_see_land(p.land_id))
  ));

create policy "land photos delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'land-photos' and (storage.foldername(name))[1] = auth.uid()::text);
