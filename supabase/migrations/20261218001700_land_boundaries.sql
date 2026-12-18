-- =====================================================================
-- Baydar · migration 17: no duplicate lands, corners picked on the map
--  A farmer can have any number of lands, but not the same land twice:
--   - two lands of one owner cannot share a name (ignoring case and spaces);
--   - a land's centre cannot fall inside another of the owner's lands (drawn with corners), or within
--     about 15 m of another land's point; and new corners cannot enclose another land.
--  set_land_corners(): replaces a land's corners in one step (picked on the map, walked with GPS or drawn
--  from length × width), checks for duplicates, and sets the land's centre (weather, frost alerts) and,
--  if empty, its area in dunams.
--  Corners stay in land_points (kind 'corner'), as since migration 4. Safe to run twice.
-- =====================================================================

-- Corners of a land as [[lat, lon], ...] in walking order.
create or replace function public.land_corner_poly(p_land uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(lp.latitude, lp.longitude) order by lp.seq, lp.created_at), '[]'::jsonb)
  from public.land_points lp where lp.land_id = p_land and lp.kind = 'corner'
$$;

-- Area of a polygon in m² (local flat projection: exact enough for a field).
create or replace function public.poly_m2(b jsonb) returns float8
language plpgsql immutable set search_path = '' as $$
declare
  n int := jsonb_array_length(b); lat0 float8 := 0; s float8 := 0; i int; k float8;
begin
  if n < 3 then return 0; end if;
  for i in 0..n - 1 loop lat0 := lat0 + (b -> i ->> 0)::float8 / n; end loop;
  k := 111320 * cos(radians(lat0));
  for i in 0..n - 1 loop
    s := s + ((b -> i ->> 1)::float8 * k) * ((b -> ((i + 1) % n) ->> 0)::float8 * 110540)
           - ((b -> ((i + 1) % n) ->> 1)::float8 * k) * ((b -> i ->> 0)::float8 * 110540);
  end loop;
  return abs(s) / 2;
end $$;

-- Is the point inside the polygon? (ray casting)
create or replace function public.poly_contains(b jsonb, plat float8, plon float8) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  n int := jsonb_array_length(b); inside boolean := false; i int; j int; yi float8; xi float8; yj float8; xj float8;
begin
  if n < 3 or plat is null or plon is null then return false; end if;
  j := n - 1;
  for i in 0..n - 1 loop
    yi := (b -> i ->> 0)::float8; xi := (b -> i ->> 1)::float8; yj := (b -> j ->> 0)::float8; xj := (b -> j ->> 1)::float8;
    if ((yi > plat) <> (yj > plat)) and (plon < (xj - xi) * (plat - yi) / (yj - yi) + xi) then inside := not inside; end if;
    j := i;
  end loop;
  return inside;
end $$;

-- Existing duplicate names get a number, so the unique rule below can hold.
with d as (
  select id, row_number() over (partition by owner_id, lower(btrim(name)) order by created_at, id) as n from public.lands
)
update public.lands l set name = left(btrim(l.name), 54) || ' (' || d.n || ')' from d where d.id = l.id and d.n > 1;
create unique index if not exists lands_owner_name on public.lands (owner_id, lower(btrim(name)));

-- Refuse the same land twice --------------------------------------------------------------------
create or replace function public.lands_not_duplicate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  other record; name_changed boolean; place_changed boolean;
begin
  new.name := btrim(new.name);
  -- on edit only what changed is checked again, so lands saved before this rule stay editable
  name_changed := tg_op = 'INSERT' or lower(new.name) <> lower(old.name);
  place_changed := new.latitude is not null and (tg_op = 'INSERT' or new.latitude is distinct from old.latitude or new.longitude is distinct from old.longitude);
  if not (name_changed or place_changed) then return new; end if;
  for other in select l.id, l.name, l.latitude, l.longitude from public.lands l where l.owner_id = new.owner_id and l.id <> new.id loop
    if name_changed and lower(other.name) = lower(new.name) then
      raise exception 'land_duplicate' using errcode = 'BD001', detail = other.name, hint = 'name';
    end if;
    if place_changed and (
         public.poly_contains(public.land_corner_poly(other.id), new.latitude, new.longitude)
         or (other.latitude is not null and abs(other.latitude - new.latitude) < 0.00014 and abs(other.longitude - new.longitude) < 0.00017)) then
      raise exception 'land_duplicate' using errcode = 'BD001', detail = other.name, hint = 'place';
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists lands_not_duplicate on public.lands;
create trigger lands_not_duplicate before insert or update of name, latitude, longitude on public.lands
  for each row execute function public.lands_not_duplicate();

-- Replace a land's corners in one step --------------------------------------------------------------
-- p_corners: [{"latitude":..,"longitude":..,"altitude_m":..,"accuracy_m":..}, ...] in walking order, 3 to 50 corners.
create or replace function public.set_land_corners(p_land uuid, p_corners jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid(); poly jsonb; m2 float8; clat float8; clon float8; other record; n int;
begin
  if me is null or not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.lands l where l.id = p_land and l.owner_id = me) then raise exception 'land not yours' using errcode = '42501'; end if;
  n := case when jsonb_typeof(p_corners) = 'array' then jsonb_array_length(p_corners) else 0 end;
  if n not between 3 and 50 then
    raise exception 'corners' using errcode = '22023', hint = 'حدّد 3 زوايا على الأقل.';
  end if;
  select jsonb_agg(jsonb_build_array((c ->> 'latitude')::float8, (c ->> 'longitude')::float8) order by o) into poly
  from jsonb_array_elements(p_corners) with ordinality as e(c, o);
  m2 := public.poly_m2(poly);
  if m2 < 20 then raise exception 'land_boundary_too_small' using errcode = '22023', hint = 'الزوايا متلاصقة: حدّد زوايا الأرض الحقيقية.'; end if;
  select avg((p ->> 0)::float8), avg((p ->> 1)::float8) into clat, clon from jsonb_array_elements(poly) p;
  -- the new shape must not swallow another land, nor sit inside one
  for other in select l.id, l.name, l.latitude, l.longitude from public.lands l where l.owner_id = me and l.id <> p_land loop
    if public.poly_contains(poly, other.latitude, other.longitude) or public.poly_contains(public.land_corner_poly(other.id), clat, clon) then
      raise exception 'land_duplicate' using errcode = 'BD001', detail = other.name, hint = 'place';
    end if;
  end loop;
  delete from public.land_points where land_id = p_land and kind = 'corner';
  insert into public.land_points (land_id, owner_id, kind, seq, latitude, longitude, altitude_m, accuracy_m)
  select p_land, me, 'corner', (o - 1)::smallint, round((c ->> 'latitude')::numeric, 6), round((c ->> 'longitude')::numeric, 6),
         (c ->> 'altitude_m')::numeric, (c ->> 'accuracy_m')::numeric
  from jsonb_array_elements(p_corners) with ordinality as e(c, o);
  update public.lands set latitude = round(clat::numeric, 5), longitude = round(clon::numeric, 5),
         area_dunam = coalesce(area_dunam, round((m2 / 1000)::numeric, 2))
  where id = p_land;
end $$;

-- Only signed-in users call the RPC; helpers are internal (the trigger and RPC run as owner).
revoke execute on function public.land_corner_poly(uuid), public.poly_m2(jsonb), public.poly_contains(jsonb, float8, float8),
  public.lands_not_duplicate(), public.set_land_corners(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.set_land_corners(uuid, jsonb) to authenticated;
