-- Places in four steps: country → region (governorate) → city → the place's own name (village, neighbourhood…).
-- The city sits between the governorate and the village for the user, each land and each seller's shop.

alter table public.profiles add column if not exists city text check (city is null or char_length(btrim(city)) between 1 and 60);
alter table public.lands add column if not exists city text check (city is null or char_length(btrim(city)) between 1 and 60);
alter table public.seller_shops add column if not exists city text check (city is null or char_length(btrim(city)) between 1 and 60);

-- The city chosen at sign-up (from the sign-up details, like the country).
create or replace function public.profile_city_from_signup()
returns trigger language plpgsql security definer set search_path = public as $$
declare v text;
begin
  select left(nullif(btrim(raw_user_meta_data ->> 'city'), ''), 60) into v from auth.users where id = new.id;
  if new.city is null then new.city := v; end if;
  return new;
end;
$$;
revoke all on function public.profile_city_from_signup() from public, anon, authenticated;
drop trigger if exists profiles_city on public.profiles;
create trigger profiles_city before insert on public.profiles for each row execute function public.profile_city_from_signup();
