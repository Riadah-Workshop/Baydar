-- Editing records in an animal's file: only the person who wrote a record can change it
-- (a farmer cannot rewrite what a vet recorded), and a record cannot be moved to another animal.

create policy animal_events_update on public.animal_events for update to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid() and public.is_active_user());

create or replace function public.animal_event_keep_owner()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.animal_id is distinct from old.animal_id or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'a record stays with its animal and author' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.animal_event_keep_owner() from public, anon, authenticated;
create trigger animal_events_keep_owner before update on public.animal_events
  for each row execute function public.animal_event_keep_owner();
