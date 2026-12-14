-- =====================================================================
-- Baydar · migration 13: the profile follows a changed login (email or phone).
--
-- profiles.email and profiles.phone are copied from the account at sign-up, and
-- users cannot edit them in the profile (guard_profile_update). The account
-- screen now lets an email user change their address through Supabase Auth:
-- a code goes to the old address and one to the new address, and only when
-- both are entered does Auth write the new email to auth.users. This trigger
-- then copies it to the profile (and the same for a confirmed phone change),
-- and records the change in the audit log.
-- Run after 0012.
-- =====================================================================

create or replace function public.sync_profile_login()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email or new.phone is distinct from old.phone then
    -- Runs inside Supabase Auth's own update, with no user token, so guard_profile_update lets it through.
    update public.profiles
       set email = lower(new.email), phone = new.phone
     where id = new.id;
    insert into public.audit_log (actor_id, action, entity, entity_id, details)
    values (new.id, 'login_changed', 'profile', new.id::text,
            jsonb_build_object('email', new.email is distinct from old.email, 'phone', new.phone is distinct from old.phone));
  end if;
  return new;
end;
$$;
revoke all on function public.sync_profile_login() from public, anon, authenticated;

drop trigger if exists on_auth_user_login_changed on auth.users;
create trigger on_auth_user_login_changed
  after update of email, phone on auth.users
  for each row execute function public.sync_profile_login();
