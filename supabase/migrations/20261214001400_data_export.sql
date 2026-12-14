-- =====================================================================
-- Baydar · migration 14: "download my data" (right of access / data portability,
-- e.g. Saudi PDPL art. 4, GDPR art. 15 and 20).
--
-- export_my_data() returns everything the signed-in user's account holds, as one
-- JSON document: profile, lands and their points and plantings, animals and their
-- records, poultry, farm money, photo diagnoses, questions, service requests with
-- their messages, verification requests, seller products and registered phones.
-- It runs with the caller's own rights (security invoker), so row level security
-- still applies on top of the explicit "mine only" filters. Other people appear
-- only as ids, except the messages they wrote in the user's own requests.
-- Photos are listed by path; the app adds short-lived download links.
-- Run after 0013.
-- =====================================================================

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
    -- which phones get alerts; the push token itself is a device secret and stays out
    'push_devices', coalesce((select jsonb_agg(jsonb_build_object('platform', x.platform, 'created_at', x.created_at, 'last_seen', x.last_seen) order by x.created_at)
                              from public.push_tokens x where x.user_id = uid), '[]')
  );
end;
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
