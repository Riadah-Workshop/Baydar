-- =====================================================================
-- Baydar · migration 7: sign-in by email as well as by phone.
--
--  - profiles.email: copied from the account at sign-up, protected like phone.
--  - profiles.contact_phone: optional number a user types in for contact
--    (unverified). An email user can give one so the vet can call them.
--  - request_contact returns the verified phone, or else the contact phone.
-- Run after 0006.
-- =====================================================================

alter table public.profiles
  add column if not exists email text check (email is null or char_length(email) <= 254),
  add column if not exists contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9]{8,15}$');

-- Fill email for accounts that already exist.
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null and u.email is not null;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  req_role text := coalesce(meta ->> 'role', 'member');
  final_role public.app_role;
  v_farms boolean := coalesce((meta ->> 'farms')::boolean, false);
  v_live boolean := coalesce((meta ->> 'raises_livestock')::boolean, false);
  v_poultry boolean := coalesce((meta ->> 'keeps_poultry')::boolean, false);
  v_contact text := nullif(regexp_replace(coalesce(meta ->> 'contact_phone', ''), '[^0-9]', '', 'g'), '');
begin
  if req_role not in ('member', 'vet', 'agronomist', 'seller') then
    req_role := 'member';
  end if;
  final_role := req_role::public.app_role;
  if final_role = 'member' and not (v_farms or v_live or v_poultry) then
    v_farms := true;
  end if;
  if v_contact is not null and v_contact !~ '^[0-9]{8,15}$' then
    v_contact := null; -- ignore a malformed number rather than block sign-up
  end if;

  insert into public.profiles (id, full_name, phone, email, contact_phone, governorate, village, role, verification_status, farms, raises_livestock, keeps_poultry)
  values (
    new.id,
    left(coalesce(nullif(trim(meta ->> 'full_name'), ''), 'مستخدم'), 80),
    new.phone,
    lower(new.email),
    v_contact,
    nullif(trim(meta ->> 'governorate'), ''),
    nullif(trim(meta ->> 'village'), ''),
    final_role,
    (case when final_role = 'member' then 'none' else 'pending' end)::public.verification_status,
    v_farms, v_live, v_poultry
  );
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (new.id, 'signup', 'profile', new.id::text, jsonb_build_object('role', final_role, 'method', case when new.email is not null then 'email' else 'phone' end));
  return new;
end;
$$;

-- Email joins phone among the fields users cannot change themselves.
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
       or new.email is distinct from old.email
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

-- Still only after acceptance, and only to the two parties.
create or replace function public.request_contact(p_request_id uuid)
returns table (full_name text, phone text) language sql stable security definer set search_path = public as $$
  select p.full_name, coalesce(p.phone, p.contact_phone)
  from public.service_requests r
  join public.profiles p
    on p.id = case when r.requester_id = auth.uid() then r.assignee_id else r.requester_id end
  where r.id = p_request_id
    and r.status in ('accepted', 'closed')
    and (r.requester_id = auth.uid() or r.assignee_id = auth.uid())
$$;
revoke all on function public.request_contact(uuid) from public, anon;
grant execute on function public.request_contact(uuid) to authenticated;
