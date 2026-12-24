-- Sign in first, prove the email or phone later.
-- With "Confirm email" and "Confirm phone" turned off in Supabase, Auth marks every new address as confirmed at once,
-- so Auth's own email_confirmed_at / phone_confirmed_at no longer mean "proven". Baydar keeps its own record:
-- profiles.email_verified_at and profiles.phone_verified_at, set only after the owner typed a code sent to that
-- address (the confirm-contact function, with the server key), and cleared when the address changes.

alter table public.profiles add column if not exists email_verified_at timestamptz;
alter table public.profiles add column if not exists phone_verified_at timestamptz;

-- Accounts made before this change typed a code at sign-up (confirmations were on), so their confirmation counts.
update public.profiles p
   set email_verified_at = coalesce(p.email_verified_at, case when p.email is not null then u.email_confirmed_at end),
       phone_verified_at = coalesce(p.phone_verified_at, case when p.phone is not null then u.phone_confirmed_at end)
  from auth.users u
 where u.id = p.id
   and (p.email_verified_at is null or p.phone_verified_at is null);

-- Users cannot mark themselves verified. Same rules as before, plus the two new columns.
create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null then
    return new; -- service role / migrations / Auth's own updates
  end if;
  if not public.is_admin() then
    if new.role is distinct from old.role
       or new.verification_status is distinct from old.verification_status
       or new.suspended is distinct from old.suspended
       or new.phone is distinct from old.phone
       or new.email is distinct from old.email
       or new.email_verified_at is distinct from old.email_verified_at
       or new.phone_verified_at is distinct from old.phone_verified_at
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

-- A new email or phone is not proven yet: copy it to the profile and clear its "verified" mark.
create or replace function public.sync_profile_login()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email or new.phone is distinct from old.phone then
    -- Runs inside Supabase Auth's own update, with no user token, so guard_profile_update lets it through.
    update public.profiles
       set email = lower(new.email), phone = new.phone,
           email_verified_at = case when lower(new.email) is distinct from lower(old.email) then null else email_verified_at end,
           phone_verified_at = case when new.phone is distinct from old.phone then null else phone_verified_at end
     where id = new.id;
    insert into public.audit_log (actor_id, action, entity, entity_id, details)
    values (new.id, 'login_changed', 'profile', new.id::text,
            jsonb_build_object('email', new.email is distinct from old.email, 'phone', new.phone is distinct from old.phone));
  end if;
  return new;
end;
$$;
revoke all on function public.sync_profile_login() from public, anon, authenticated;

-- While confirmations are still on, typing the sign-up code is proof: Auth fills in the confirmation time on an
-- address that did not change. (With confirmations off, Auth fills it in when the address is added, together with
-- the address itself, which is not proof, so that case is skipped.)
create or replace function public.profile_verified_from_auth()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null
     and new.email is not null and new.email is not distinct from old.email then
    update public.profiles set email_verified_at = coalesce(email_verified_at, new.email_confirmed_at) where id = new.id;
  end if;
  if old.phone_confirmed_at is null and new.phone_confirmed_at is not null
     and new.phone is not null and new.phone is not distinct from old.phone then
    update public.profiles set phone_verified_at = coalesce(phone_verified_at, new.phone_confirmed_at) where id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.profile_verified_from_auth() from public, anon, authenticated;

drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed
  after update of email_confirmed_at, phone_confirmed_at on auth.users
  for each row execute function public.profile_verified_from_auth();
