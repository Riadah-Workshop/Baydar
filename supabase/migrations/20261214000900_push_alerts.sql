-- Phone alerts from the server (frost tonight). Reminders themselves are scheduled on the phone.

alter table public.profiles add column notify_frost boolean not null default true;

-- One row per phone. A phone that signs in to another account moves to it.
create table public.push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index push_tokens_user on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy push_select on public.push_tokens for select to authenticated using (user_id = auth.uid());
create policy push_delete on public.push_tokens for delete to authenticated using (user_id = auth.uid());
revoke all on public.push_tokens from anon, authenticated;
grant select, delete on public.push_tokens to authenticated;

create or replace function public.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not public.is_active_user() then raise exception 'account suspended' using errcode = '42501'; end if;
  insert into public.push_tokens (token, user_id, platform) values (p_token, auth.uid(), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen = now();
  -- keep the newest 5 phones per user
  delete from public.push_tokens where user_id = auth.uid() and token not in (
    select token from public.push_tokens where user_id = auth.uid() order by last_seen desc limit 5);
end;
$$;
revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- Places to check for frost, with the phones to warn (server only).
create or replace function public.frost_targets()
returns table (user_id uuid, token text, place text, latitude double precision, longitude double precision, governorate text)
language sql security definer set search_path = public stable as $$
  select p.id, t.token, l.name, l.latitude, l.longitude, coalesce(l.governorate, p.governorate)
    from public.profiles p
    join public.push_tokens t on t.user_id = p.id
    join public.lands l on l.owner_id = p.id and l.latitude is not null
   where p.notify_frost and not p.suspended
  union all
  select p.id, t.token, null, null, null, p.governorate
    from public.profiles p
    join public.push_tokens t on t.user_id = p.id
   where p.notify_frost and not p.suspended and p.governorate is not null
     and (p.farms or p.raises_livestock or p.keeps_poultry)
     and not exists (select 1 from public.lands l where l.owner_id = p.id and l.latitude is not null);
$$;
revoke all on function public.frost_targets() from public, anon, authenticated;
grant execute on function public.frost_targets() to service_role;
