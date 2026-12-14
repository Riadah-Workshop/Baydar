-- Arab Middle East: a country for every user, request and announcement, and each country's currency.

create or replace function public.is_country(c text) returns boolean language sql immutable as $$
  select c in ('SY', 'IQ', 'JO', 'LB', 'PS', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'YE', 'EG')
$$;
revoke all on function public.is_country(text) from public, anon;
grant execute on function public.is_country(text) to authenticated, service_role;

alter table public.profiles add column country text not null default 'SY' check (public.is_country(country));
create index profiles_country_gov_idx on public.profiles (country, role, governorate);

-- The country chosen at sign-up (anything unknown falls back to Syria rather than blocking sign-up).
create or replace function public.profile_country_from_signup()
returns trigger language plpgsql security definer set search_path = public as $$
declare v text;
begin
  select upper(trim(raw_user_meta_data ->> 'country')) into v from auth.users where id = new.id;
  new.country := case when public.is_country(v) then v else 'SY' end;
  return new;
end;
$$;
revoke all on function public.profile_country_from_signup() from public, anon, authenticated;
create trigger profiles_country before insert on public.profiles for each row execute function public.profile_country_from_signup();

create or replace function public.my_country()
returns text language sql stable security definer set search_path = public as $$
  select country from public.profiles where id = auth.uid()
$$;
revoke all on function public.my_country() from public, anon;
grant execute on function public.my_country() to authenticated;

-- Requests reach verified specialists of the same country (and governorate, when given).
alter table public.service_requests add column country text check (public.is_country(country));
update public.service_requests r set country = p.country from public.profiles p where p.id = r.requester_id;
create or replace function public.request_country()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.country := (select country from public.profiles where id = new.requester_id);
  return new;
end;
$$;
revoke all on function public.request_country() from public, anon, authenticated;
create trigger service_requests_country before insert on public.service_requests for each row execute function public.request_country();

create or replace function public.can_see_request(r public.service_requests)
returns boolean language sql stable security definer set search_path = public as $$
  select
    r.requester_id = auth.uid()
    or r.assignee_id = auth.uid()
    or public.is_admin()
    or (r.status = 'open'
        and public.is_verified_pro(r.kind)
        and (r.country is null or r.country = public.my_country())
        and (r.governorate is null or r.governorate = public.my_governorate()))
$$;

-- Announcements can target one country (null = all countries).
alter table public.broadcasts add column country text check (public.is_country(country));
drop policy broadcasts_select on public.broadcasts;
create policy broadcasts_select on public.broadcasts for select to authenticated
  using ((expires_at is null or expires_at > now())
         and (public.is_admin() or (
           (country is null or country = public.my_country())
           and (governorate is null or governorate = public.my_governorate()))));

-- Money in every currency of the region.
alter table public.money_entries drop constraint money_entries_currency_check;
alter table public.money_entries add constraint money_entries_currency_check
  check (currency in ('SYP', 'IQD', 'JOD', 'LBP', 'ILS', 'SAR', 'AED', 'KWD', 'QAR', 'BHD', 'OMR', 'YER', 'EGP', 'USD', 'EUR', 'TRY'));

-- Frost targets carry the country, so a governorate name is looked up in the right country.
drop function public.frost_targets();
create function public.frost_targets()
returns table (user_id uuid, token text, place text, latitude double precision, longitude double precision, governorate text, country text)
language sql security definer set search_path = public stable as $$
  select p.id, t.token, l.name, l.latitude, l.longitude, coalesce(l.governorate, p.governorate), p.country
    from public.profiles p
    join public.push_tokens t on t.user_id = p.id
    join public.lands l on l.owner_id = p.id and l.latitude is not null
   where p.notify_frost and not p.suspended
  union all
  select p.id, t.token, null, null, null, p.governorate, p.country
    from public.profiles p
    join public.push_tokens t on t.user_id = p.id
   where p.notify_frost and not p.suspended and p.governorate is not null
     and (p.farms or p.raises_livestock or p.keeps_poultry)
     and not exists (select 1 from public.lands l where l.owner_id = p.id and l.latitude is not null);
$$;
revoke all on function public.frost_targets() from public, anon, authenticated;
grant execute on function public.frost_targets() to service_role;
