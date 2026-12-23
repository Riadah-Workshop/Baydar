-- Reporting abuse and blocking (App Store review guideline 1.2: apps where users write to each other must let
-- a user report abusive content and block the person behind it, and the operator must act on reports).
-- Where users meet in Baydar: the conversation inside a service request, and a seller's shop page.
--   * A report goes to the admins, who see it in the admin screen and can suspend the account.
--   * A block is private: the blocked person is not told. Between two people with a block in either direction
--     no new messages pass and no new request is taken; the blocker also stops seeing the other's messages and shop.

create table if not exists public.abuse_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  context text not null check (context in ('request', 'shop')),
  request_id uuid references public.service_requests (id) on delete set null,
  reason text not null check (reason in ('abuse', 'fraud', 'spam', 'wrong_info', 'other')),
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (reporter_id <> reported_id),
  check (context = 'request' or request_id is null)
);
-- one open report per person, place and request: tapping twice does not flood the admins
create unique index if not exists abuse_reports_one_open on public.abuse_reports
  (reporter_id, reported_id, context, coalesce(request_id, '00000000-0000-0000-0000-000000000000'::uuid)) where status = 'open';
create index if not exists abuse_reports_open on public.abuse_reports (status, created_at desc);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked on public.user_blocks (blocked_id);

-- did I block this person?
create or replace function public.i_blocked(p_other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_blocks b where b.blocker_id = auth.uid() and b.blocked_id = p_other);
$$;
-- is there a block between these two, in either direction? (definer: the blocked side must not be able to read the table)
create or replace function public.blocked_between(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_a is not null and p_b is not null and exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a));
$$;
-- may I report this person here? Only someone I really met: the other side of my request, or a listed shop.
create or replace function public.can_report(p_reported uuid, p_context text, p_request uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case p_context
    when 'request' then exists (
      select 1 from public.service_requests r
      where r.id = p_request
        and ((r.requester_id = auth.uid() and r.assignee_id = p_reported) or (r.assignee_id = auth.uid() and r.requester_id = p_reported)))
    when 'shop' then p_request is null and public.is_listed_seller(p_reported)
    else false end;
$$;
revoke execute on function public.i_blocked(uuid), public.blocked_between(uuid, uuid), public.can_report(uuid, text, uuid) from public, anon;
grant execute on function public.i_blocked(uuid), public.blocked_between(uuid, uuid), public.can_report(uuid, text, uuid) to authenticated, service_role;

alter table public.abuse_reports enable row level security;
drop policy if exists reports_select on public.abuse_reports;
create policy reports_select on public.abuse_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());
drop policy if exists reports_insert on public.abuse_reports;
create policy reports_insert on public.abuse_reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and resolved_by is null and resolved_at is null
              and public.is_active_user() and public.can_report(reported_id, context, request_id));
-- no update or delete policy: reports are closed only through admin_resolve_report

alter table public.user_blocks enable row level security;
drop policy if exists blocks_select on public.user_blocks;
create policy blocks_select on public.user_blocks for select to authenticated using (blocker_id = auth.uid());
drop policy if exists blocks_insert on public.user_blocks;
create policy blocks_insert on public.user_blocks for insert to authenticated with check (blocker_id = auth.uid());
drop policy if exists blocks_delete on public.user_blocks;
create policy blocks_delete on public.user_blocks for delete to authenticated using (blocker_id = auth.uid());

-- Since 2026 Supabase grants nothing on new tables by itself.
grant select, insert on public.abuse_reports to authenticated;
grant select, insert, delete on public.user_blocks to authenticated;
grant select, insert, update, delete on public.abuse_reports, public.user_blocks to service_role;
revoke all on public.abuse_reports, public.user_blocks from anon;

-- The admin closes a report after acting on it (suspending the account is the existing admin_set_suspended).
create or replace function public.admin_resolve_report(p_report uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update public.abuse_reports set status = 'resolved', resolved_by = auth.uid(), resolved_at = now()
   where id = p_report and status = 'open';
  if not found then raise exception 'report not found or already closed' using errcode = 'P0002'; end if;
  perform public.write_audit('resolve_report', 'abuse_report', p_report::text, '{}'::jsonb);
end;
$$;
revoke all on function public.admin_resolve_report(uuid) from public, anon;
grant execute on function public.admin_resolve_report(uuid) to authenticated;

-- The names the app shows next to my blocks (a blocked person may be someone whose profile I cannot read).
create or replace function public.my_blocks()
returns table (blocked_id uuid, full_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.blocked_id, p.full_name, b.created_at
    from public.user_blocks b join public.profiles p on p.id = b.blocked_id
   where b.blocker_id = auth.uid()
   order by b.created_at desc;
$$;
revoke all on function public.my_blocks() from public, anon;
grant execute on function public.my_blocks() to authenticated;

-- ---- what a block changes -------------------------------------------------------------------------------

-- Messages: none pass while there is a block in either direction, and I stop seeing those of someone I blocked.
drop policy if exists messages_select on public.request_messages;
create policy messages_select on public.request_messages for select to authenticated
  using (public.is_party_to_request(request_id) and (sender_id is null or not public.i_blocked(sender_id)));
drop policy if exists messages_insert on public.request_messages;
create policy messages_insert on public.request_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_active_user()
              and exists (select 1 from public.service_requests r where r.id = request_id
                          and r.status = 'accepted'
                          and (r.requester_id = auth.uid() or r.assignee_id = auth.uid())
                          and not public.blocked_between(r.requester_id, r.assignee_id)));

-- Open requests: a professional does not see, and cannot take, the request of someone on the other side of a block.
create or replace function public.can_see_request(r public.service_requests)
returns boolean language sql stable security definer set search_path = public as $$
  select
    r.requester_id = auth.uid()
    or r.assignee_id = auth.uid()
    or public.is_admin()
    or (r.status = 'open'
        and public.is_verified_pro(r.kind)
        and (r.country is null or r.country = public.my_country())
        and (r.governorate is null or r.governorate = public.my_governorate())
        and not public.blocked_between(r.requester_id, auth.uid()))
$$;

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
  -- the same answer as a request that is gone, so a block is never revealed
  if public.blocked_between(r.requester_id, auth.uid()) then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  update public.service_requests
     set status = 'accepted', assignee_id = auth.uid(), accepted_at = now()
   where id = p_request_id
   returning * into r;
  perform public.write_audit('accept_request', 'service_request', p_request_id::text, '{}'::jsonb);
  return r;
end;
$$;

-- Shops and prices of a seller I blocked disappear from my lists.
drop policy if exists shops_select on public.seller_shops;
create policy shops_select on public.seller_shops for select to authenticated
  using (seller_id = auth.uid() or public.is_admin()
         or (public.is_listed_seller(seller_id) and not public.i_blocked(seller_id)));
drop policy if exists products_select on public.seller_products;
create policy products_select on public.seller_products for select to authenticated
  using (seller_id = auth.uid() or public.is_admin()
         or (active and public.is_listed_seller(seller_id) and not public.i_blocked(seller_id)));

-- "Download my data" now includes my reports and blocks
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
    -- reports I sent and people I blocked (not reports others sent about me: those are the reporters' data)
    'abuse_reports', coalesce((select jsonb_agg(to_jsonb(x) - 'resolved_by' order by x.created_at) from public.abuse_reports x where x.reporter_id = uid), '[]'),
    'blocks', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.user_blocks x where x.blocker_id = uid), '[]'),
    -- which phones get alerts; the push token itself is a device secret and stays out
    'push_devices', coalesce((select jsonb_agg(jsonb_build_object('platform', x.platform, 'created_at', x.created_at, 'last_seen', x.last_seen) order by x.created_at)
                              from public.push_tokens x where x.user_id = uid), '[]')
  );
end;
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
