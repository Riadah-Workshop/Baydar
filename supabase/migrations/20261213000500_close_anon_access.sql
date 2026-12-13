-- =====================================================================
-- Baydar · migration 5: close access for the anonymous (signed-out) key.
--
-- Supabase grants new tables, views and functions in "public" to the
-- anon role by default. Tables were still safe (their row rules are for
-- signed-in users only), but the "professionals" view skipped those rules,
-- so the public key could list verified pros' names and villages.
-- The app never used that view: drop it, and take anon's access back from
-- everything except published educational content. Run after 0004.
-- =====================================================================

drop view if exists public.professionals;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;

-- Published educational articles stay readable before signing in.
-- Visitors get their own rule (published only), so they never need the admin check.
drop policy if exists content_select on public.content_items;
create policy content_select on public.content_items for select to authenticated using (published or public.is_admin());
create policy content_public on public.content_items for select to anon using (published);
grant select on public.content_items to anon;

-- Future objects created by this role start closed to anon too.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon;
